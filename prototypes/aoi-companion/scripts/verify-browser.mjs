import { spawn, spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mkdir, mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { createController } from "../lib/controller.mjs";
import { startServer } from "../lib/server.mjs";
if (process.platform !== "win32") throw new Error("Run with Windows Node.");
const root=dirname(dirname(fileURLToPath(import.meta.url)));
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE || process.argv[2]).href);
const framework=join(process.env.WINDIR,"Microsoft.NET","Framework64","v4.0.30319");
const output=join(root,"verification"); await mkdir(output,{recursive:true});
const exe=join(output,"BrowserProbe.exe");
const refs=["System.dll","System.Core.dll","System.Web.Extensions.dll","WPF/WindowsBase.dll","WPF/UIAutomationClient.dll","WPF/UIAutomationTypes.dll"];
const build=spawnSync(join(framework,"csc.exe"),["/nologo","/utf8output","/target:exe","/codepage:65001",`/out:${exe}`,...refs.map(p=>`/reference:${join(framework,p)}`),join(root,"native","BrowserReader.cs"),join(root,"test","BrowserProbe.cs")],{encoding:"utf8"});
if(build.status) throw new Error(build.stdout+build.stderr);
const profile=await mkdtemp(join(tmpdir(),"sage-uia-"));
const context=await chromium.launchPersistentContext(profile,{
  executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:false,
  viewport:{width:850,height:650},args:["--window-position=40,40","--window-size=900,800","--no-first-run"],
});
const page=await context.newPage();
const line="This model accepts English text and returns a positive or negative sentiment label. It does not accept images.";
const title=`SAGE UIA Fixture ${Date.now()}`;
try {
  await page.setContent(`<html><head><title>${title}</title></head><body style="font:22px Arial;margin:70px"><h1>Model card</h1><p>${line}</p><button>Run an example</button><p><label>Private note <input aria-label="Private note" value="PRIVATE_INPUT_MUST_NOT_LEAVE"></label></p><label>Password <input type="password" aria-label="Password" value="PASSWORD_MUST_NOT_LEAVE"></label><p>Second independent paragraph.</p></body></html>`);
  await page.bringToFront();
  const report=[];
  for(const [name,expected] of [[line,"ok"],["Run an example","ok"],["Private note","input"],["Password","input"]]) {
    const path=join(output,"browser-probe.json");
    await new Promise((resolve,reject)=>{
      const child=spawn(exe,[name,path,"0",title],{stdio:"ignore",windowsHide:true});
      const timer=setTimeout(()=>{child.kill();reject(new Error("UIA probe timed out"))},18000);
      child.once("exit",code=>{clearTimeout(timer);code===0?resolve():reject(new Error("UIA probe failed"))});
      child.once("error",reject);
    });
    const data=JSON.parse((await readFile(path,"utf8")).replace(/^\uFEFF/,""));
    report.push({name,status:data.status,text:data.text});
    console.log(JSON.stringify(report.at(-1)));
    assert.equal(data.status,expected);
    if(name===line) assert.equal(data.text,line);
    assert.ok(!JSON.stringify(data).includes("MUST_NOT_LEAVE"));
  }
  // Exercise the real native observation loop, HTTP bridge and automatic trigger together.
  let calls=0;
  const controller=createController({mode:"demo",guide:async a=>{calls++;return {text:`【离线验证】${a.region.excerpt}`,model:"offline-browser-check"}}});
  const bridge=await startServer({controller,root});
  const pet=spawn(join(root,"native","SageCompanion.exe"),[],{stdio:"ignore",windowsHide:true,
    env:{...process.env,SAGE_AOI_ORIGIN:bridge.origin,SAGE_AOI_TOKEN:bridge.token,SAGE_AOI_ROOT:root}});
  try {
    const file=join(output,"browser-probe.json");
    const probe=spawn(exe,[line,file,"7500",title],{stdio:"ignore",windowsHide:true});
    await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{probe.kill();reject(new Error("Dwell probe timed out"))},15000);probe.once("exit",code=>{clearTimeout(timer);code===0?resolve():reject(new Error("Dwell probe failed"))});probe.once("error",reject)});
    if(calls!==1) console.log(JSON.stringify({diagnostic:"native automatic trigger",petExit:pet.exitCode,state:controller.state()}));
    assert.equal(calls,1,"native dwell must produce exactly one automatic reply");
    report.push({name:"native mouse dwell → UIA → bridge → automatic guidance",calls,passed:true});
    console.log(JSON.stringify(report.at(-1)));
    // A second normal companion must immediately exit without creating a second visible role.
    await new Promise((resolve,reject)=>{const other=spawn(join(root,"native","SageCompanion.exe"),[],{stdio:"ignore",windowsHide:true,
      env:{...process.env,SAGE_AOI_ORIGIN:bridge.origin,SAGE_AOI_TOKEN:bridge.token,SAGE_AOI_ROOT:root}});
      const timer=setTimeout(()=>{other.kill();reject(new Error("Duplicate companion was not rejected"))},2500);
      other.once("exit",code=>{clearTimeout(timer);code===0?resolve():reject(new Error("Duplicate exit failure"))});other.once("error",reject)});
    report.push({name:"single production instance",passed:true});
  }finally{pet.kill();await bridge.close();}
  await writeFile(join(output,"browser-reader.json"),JSON.stringify({checkedAt:new Date().toISOString(),browser:await context.browser().version(),cases:report,passed:true},null,2));
} finally { await context.close(); await rm(profile,{recursive:true,force:true}); }
