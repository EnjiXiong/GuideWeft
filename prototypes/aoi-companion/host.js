import {createGuidanceTrace} from './lib/guidance-diagnostics.mjs';
import {createModelMetrics} from './lib/model-metrics.mjs';
import {checkClarification,currentFactMatches} from './lib/fact-check.mjs';
import {factCheckModel} from './lib/fact-check-model.mjs';
import { randomUUID } from "node:crypto";
import {isDeepStrictEqual} from 'node:util';
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { mkdir, readFile, writeFile, rm, access } from "node:fs/promises";
import {spawn} from 'node:child_process';
import { SYSTEM_PROMPT, buildInput, InputError } from "./lib/attention.mjs";
import { message, collectStream } from "./lib/harness-messages.mjs";
import { createController } from "./lib/controller.mjs";
import { startServer } from "./lib/server.mjs";
import { desktopLauncher } from "./lib/desktop.mjs";
import { characterControls } from "./lib/character.mjs";
import { registerCharacterRoute } from "./lib/character-route.mjs";
import * as McpClient from "@deepseek-ai/dsh-mcp-client";
import {createScope} from "@deepseek-ai/dsh-scope";
import { NativeToolExecutor } from "@deepseek-ai/dsh-tool-executor-native";
import { createChromeCarrier } from "./lib/chrome-carrier.mjs";
import { createLinuxExecutor } from "./lib/linux-executor.mjs";
import {STRUCTURED_GUIDANCE_PROMPT, validateGuidance, taskFormContext, completePreparedReview} from "./lib/guidance.mjs";
import {FORM_GUIDANCE_PROMPT,formGap} from './lib/form-guidance.mjs';
import {requestValidatedGuidance} from './lib/guidance-repair.mjs';
import {createTaskFlow} from './lib/task-flow.mjs';
import {taskIntentModel} from './lib/task-intent-model.mjs';
import {createVision} from './lib/vision.mjs';
import {createSpeech} from './lib/speech.mjs';

export const name = "sage-aoi-companion";
export const inject = ["llm", "agentDefaultModel", "sessions", "connection", "agents", "tools", "systemPrompt"];
const root = dirname(fileURLToPath(import.meta.url));

export async function apply(ctx) {
  let desktop, bridge, control, browser, executor, vision, taskFlow, speech;
  const modelMetrics=createModelMetrics(),checkFacts=factCheckModel(ctx,modelMetrics);
  const controller = createController({
    async guide(attention, question, signal, context) {
      const trace=createGuidanceTrace(modelMetrics,signal);
      try{
      const taskContext=taskFlow?.context()||{evidence:[],taskProgress:null};
      context={...context,extraEvidence:taskContext.evidence,taskProgress:taskContext.taskProgress};
      const formContext=taskFormContext(taskContext.taskProgress,context);
      const matches=formContext?currentFactMatches(taskContext.taskProgress?.replan?.validation,formContext.userFacts):[];
      if(matches.length)context={...context,taskProgress:{...context.taskProgress,providedFactMatches:matches}};
      signal.throwIfAborted();
      const completed=trace.sync('local_review','local_review',()=>completePreparedReview({selection:attention,decision:context.decision,
        extraEvidence:taskContext.evidence,taskTurn:taskContext.taskProgress?.userTurn,formContext}));
      if(completed)return {text:completed.summary,guidance:completed,model:'',usage:null};
      const prior = await trace.run('prepare','prompt',()=>readFile(join(root, "prompts", "guidance.txt"), "utf8").catch(error => {
        if (error.code === "ENOENT") return SYSTEM_PROMPT;
        throw error;
      }));
      const route = trace.sync('prepare','provider_prepare',()=>ctx.agentDefaultModel.currentSelection());
      if (!/deepseek/i.test(route.provider))
        throw new InputError("请先在 Harness 中选择 DeepSeek 作为默认模型。", "MODEL_SELECTION", 409);
      const call = await trace.run('prepare','provider_prepare',()=>ctx.llm.prepareCall({ ...route, maxTokens: 8192 }, signal));
      // Only the selected region for this guidance call enters the session, never raw pointer samples.
      const session = await trace.run('record','session_init',async()=>{
      const session = ctx.sessions.create(`sage-aoi-${randomUUID()}`, { meta: { cwd: root } });
      session.append("system/message", {
        message: message("system", [{ type: "text", text: prior + "\n" + STRUCTURED_GUIDANCE_PROMPT + (formContext ? "\n" + FORM_GUIDANCE_PROMPT : "") }], { kind: "system-prompt" }),
      }, { surfaceOp: "append" });
      session.append("user/message",
        message("user", [{ type: "text", text: buildInput(attention, question, context) }], { kind: "user" }),
        { surfaceOp: "append" });
      session.append("request/header", { header: { config: call.config }, reason: "initial" });
      await ctx.sessions.flush(session);return session;
      });
      let {result,guidance}=await requestValidatedGuidance({
        signal,
        async request(attempt){
          // Harness prepared handles are one-shot. Reprepare only the existing
          // schema repair, with the original route and resolved controls.
          const prepared=attempt
            ?await trace.run('prepare','provider_prepare',()=>ctx.llm.prepareCall({...call.config},signal),{attempt,dispatched:false})
            :call;
          signal.throwIfAborted();
          if(attempt)trace.sync('prepare','provider_prepare',()=>{
            if(!isDeepStrictEqual(prepared.config,call.config))
              throw new InputError('模型调用参数已变化，请重新指导。','MODEL_ERROR',502);
          },{attempt,dispatched:false});
          const messages=trace.sync('record','session_derive',()=>session.deriveMessages(),{attempt,dispatched:false});
          const stream=trace.sync('dispatch','provider_stream',()=>prepared.stream({
            ...prepared.config,messages,sessionId:session.id,signal,
          }));
          modelMetrics.begin(attempt?'repair':'guidance');
          trace.enter('dispatch','provider_stream',{attempt,dispatched:true});
          const result=await trace.run('stream_end','provider_stream',()=>collectStream(stream),
            {},value=>({finishKind:value.finish.kind}));
          await trace.run('record','session_response',async()=>{
          session.append("assistant/message",{
            turn:attempt,step:0,
            message:message("assistant",result.content,{kind:"model",provider:route.provider,model:route.model}),
            stream:result.records,
          },{surfaceOp:"append"});
          await ctx.sessions.flush(session);
          });
          if(result.finish.kind==="error"||result.finish.kind==="aborted"){
            const error=new InputError("DeepSeek 未完成请求，请检查模型设置。","MODEL_ERROR",502);
            trace.failure(error,{stage:'stream_end',operation:'provider_stream',finishKind:result.finish.kind});
            throw error;
          }
          return result;
        },
        validate:text=>trace.sync('validate','schema',()=>validateGuidance(text,{selection:attention,decision:context.decision,extraEvidence:taskContext.evidence,taskTurn:taskContext.taskProgress?.userTurn,formContext})),
        async repair(error){
          return trace.run('repair','schema_repair',async()=>{
          const repair={task:"Repair only the JSON schema of the previous response using the same supplied evidence. Return the complete corrected JSON, not prose. Do not add actions or invent sources.",
            validationCode:error.code,...(error.code==='GUIDANCE_WORKFLOW'?{workflowIssue:['requirements_array','requirement_shape','instance_quote','immutable_identity','current_target','dependency_graph','current_key'].includes(error.workflowIssue)?error.workflowIssue:'requirement_shape'}:{}),workflowRules:{allowedSourceIds:['region','task',...(attention.page.evidence||[]).map(e=>e.id),...taskContext.evidence.map(e=>e.id)],schema:'workflow is {requirements:[{key,label,kind,sourceIds,dependsOn}],currentKey}; kind is field/material/check/confirmation/navigation. All dependencies and currentKey must name existing or newly supplied keys. Reuse existing kind/instance. Omit a targetId until that control is observed; otherwise cite it in sourceIds. No model-defined status.'},allowedEvidenceIds:["region",...(formContext?.userFacts?.some(f=>f.id==='task'&&f.text)?["task"]:[]),...(attention.page.evidence||[]).map(e=>e.id),...taskContext.evidence.map(e=>e.id)],
            rules:"sourceIds must be an array of at most 4 existing IDs everywhere, including each material. nextStep needs instruction, preconditions array, expectedObservation, sourceIds array, targetId (p-prefixed ID or null), materials array of {label,sourceIds}. clarification is null unless asking a necessary question. missing is [] or {field,blocking,handling:'leave_unchanged'} objects. If unsupported, use insufficient_evidence and nextStep:null. Keep the supplied help mode."};
          session.append("user/message",message("user",[{type:"text",text:JSON.stringify(repair)}],{kind:"user"}),{surfaceOp:"append"});
          // A same-series retry inherits the existing request/header envelope.
          await ctx.sessions.flush(session);
          });
        },
      });
      guidance=await trace.run('fact_check','fact_check',()=>checkClarification(guidance,{formContext,selection:attention,check:checkFacts,signal}));
      if (guidance.nextStep?.pageControl) {
        const step=guidance.nextStep;
        try {
          await trace.run('target_revalidation','target',()=>browser.taskTarget({pageId:guidance.pageId,targetId:step.targetId,pageControl:step.pageControl},{inspect:true},signal));
        } catch (error) {
          signal.throwIfAborted();
          if (!(error instanceof InputError) || error.code !== 'STALE_TARGET') throw error;
          guidance=formGap(guidance,'changed');
        }
      }
      return {text:guidance.summary,guidance,model:route.model,usage:result.usage};
      }catch(error){trace.failure(error);throw error;}
    },
  });
  if (process.platform === "linux") {
    browser = createChromeCarrier(ctx, root, controller, { NativeToolExecutor, McpClient, createScope });
    executor = createLinuxExecutor(ctx, root, browser, controller, { NativeToolExecutor });
  }
  if(browser)taskFlow=createTaskFlow({controller,browser,executor,interpret:taskIntentModel(ctx,root,modelMetrics),modelStats:()=>modelMetrics.state(),modelDiagnostics:()=>modelMetrics.factCheckDiagnostics(),guidanceDiagnostics:()=>modelMetrics.guidanceDiagnostics(),speechState:()=>speech?.state()||{}});
  speech=createSpeech({root,getStep:()=>{
    const task=taskFlow?.state(), state=controller.state();
    return task?.active&&!task.stopped&&!task.busy&&!state.paused&&state.phase!=='thinking'&&!state.userState.pending&&!executor?.state().busy?(task.review?.notice||task.current):null;
  }});
  // Optional official capabilities: text guidance remains usable with voice disabled.
  ctx.inject(['speechController'], child=>{child.effect(()=>speech.attach(child.speechController));});
  ctx.inject(['pluginManager'], child=>{child.effect(()=>speech.setEnable(()=>
    child.pluginManager.setBundleEnabled('@deepseek-ai/dsh-experimental-voice-input-bundle',true)));});
  const speechTimer=setInterval(()=>speech.reconcile(),250);speechTimer.unref?.();
  const assetsAvailable=await access(join(root,'vision-assets','asset-manifest.json')).then(()=>true,()=>false);
  vision=createVision({controller,browser,assetsAvailable,reviewObserver:taskFlow?{
    coverage:(...args)=>taskFlow.observeCoverage(...args),resetCoverage:()=>taskFlow.clearCoverage(),
    active:()=>taskFlow.reviewActive(),sample:(...args)=>taskFlow.observeGaze(...args),lost:()=>taskFlow.reviewSignalLost(),
  }:null});
  browser?.setAttentionSource(()=>vision.state().activeSource);
  async function openVision(){
    if(!assetsAvailable)throw new InputError('请先构建并安装视觉资源。','VISION_ASSETS',409);
    if(process.platform!=='linux')throw new InputError('当前视觉集成面向 Ubuntu。');
    if(executor?.state().busy)throw new InputError('请先停止网页任务。');
    await new Promise((resolve,reject)=>{
      const child=spawn('xdg-open',[`${bridge.origin}/vision/#${bridge.token}`],{stdio:'ignore',detached:true});
      child.once('error',reject);child.once('spawn',()=>{child.unref();resolve();});
    });
  }
  ctx.effect(() => async () => {
    clearInterval(speechTimer);speech?.close();
    taskFlow?.close();vision?.close();desktop?.close();
    await executor?.close();
    await browser?.dispose();
    if (bridge) await bridge.close();
    await rm(join(root, ".runtime", "bridge.json"), { force: true });
  });
  bridge = await startServer({ controller, executor, browser, vision, taskFlow, speech, root, onOpenDesktop: async () => control("open"), onCloseDesktop: async () => control("close"),onOpenVision:openVision });
  desktop = desktopLauncher(root, bridge, () => {
    speech?.stop();taskFlow?.stop();executor?.stop();vision?.stop(); controller.pause(true);
    void executor?.close().then(() => browser?.close()).catch(() => {});
  });
  const characterControl=characterControls(controller, desktop, executor, browser, vision,openVision);
  control=async action=>{if(['stop','close'].includes(action))speech.stop();return characterControl(action);};
  // Authenticated Harness RPC; no loopback token or model credential is sent to the client.
  registerCharacterRoute(ctx.connection, control);
  await mkdir(join(root, ".runtime"), { recursive: true });
  await writeFile(join(root, ".runtime", "bridge.json"),
    JSON.stringify({ origin: bridge.origin, token: bridge.token, pid: process.pid }), { mode: 0o600 });
  if (process.platform === "win32" || (process.platform === "linux" && process.env.DISPLAY)) {
    try { await desktop.open(); }
    catch (error) { ctx.logger.warn("SAGE character could not open: " + error.message); }
  }
  ctx.logger.info("SAGE companion ready. Open the character from the Harness composer.");
}
