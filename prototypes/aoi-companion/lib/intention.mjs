import {InputError} from './attention.mjs';
export const HELP_MODES=['auto','overview','concept','compare','steps','troubleshoot','reference','unknown'];
export const MODE_LABELS={auto:'自动',overview:'页面导览',concept:'理解概念',compare:'比较选择',steps:'下一步',troubleshoot:'排查问题',reference:'查找依据',unknown:'待明确'};
const patterns=[
 ['reference',/reference|文档.*(哪里|位置|哪一|哪段)|在哪.*(说明|文档|讲)|出处|参考位置|查找依据|对应章节|定位.*文档/i],
 ['compare',/比较|对比|区别|compare|versus|\bvs\b/i],
 ['troubleshoot',/报错|出错|错误|失败|无法|不工作|error|troubleshoot|failed/i],
 ['concept',/只想理解|只.*解释|什么意思|解释一下|原理|含义|what does|explain/i],
 ['steps',/下一步|怎么(做|用|申请)|如何(做|用|申请)|填写|填入|帮我.*(申请|找|打开)|show.*steps|fill|apply|open/i],
 ['overview',/第一次|初次|有哪些|从哪.*开始|导览|入口|介绍.*页面|overview|first time/i],
];
export function createIntention(){
 let selected='auto',mode='unknown',origin='default',revision=0,reason='等待目标或问题';
 let decision={mode,depth:'brief',presentation:'clarify',reason,executionAuthorized:false};
 return {
  state:()=>({selected,mode,modeLabel:MODE_LABELS[mode],origin,manualModeLocked:selected!=='auto',revision,decision:{...decision}}),
  select(value){if(!HELP_MODES.includes(value))throw new InputError('未知的帮助模式。');selected=value;mode=value==='auto'?'unknown':value;origin=value==='auto'?'default':'user';reason=value==='auto'?'恢复自动选择':'用户选择的帮助方式';revision++;decision={mode,depth:'brief',presentation:mode==='unknown'?'clarify':'answer',reason,executionAuthorized:false};return this.state();},
  decide({question='',goal='',automatic=false,pageTitle='',continuation=false}={}){
   const explicit=!automatic?patterns.find(([,re])=>re.test(question)):undefined;
   const inferred=patterns.find(([,re])=>re.test(goal));
   const continuing=continuation&&!automatic&&mode!=='unknown';
   const next=explicit?.[0]||(selected!=='auto'?selected:continuing?mode:inferred?.[0]||(/文档|documentation|API Docs/i.test(pageTitle)&&question?'reference':'unknown'));
   const nextOrigin=explicit?'request':selected!=='auto'?'user':continuing?'dialogue':inferred?'goal':'default';
   if(next!==mode||nextOrigin!==origin)revision++;
   mode=next;origin=nextOrigin;reason=explicit?'当前问题明确要求这种帮助':selected!=='auto'?'沿用用户选择的帮助方式':continuing?'沿用当前对话的帮助方式':inferred?'依据已说明的目标':'尚缺少能确定帮助方向的信息';
   // An explicit new request may change a manual mode; passive observation cannot.
   if(explicit&&selected!=='auto')selected=next;
   decision={mode,depth:'brief',presentation:mode==='unknown'?'clarify':'answer',reason,executionAuthorized:false,
    minimumInformation:'Only ask for a fact that changes which target or next action is correct. Unknown form values stay blank/default; they do not block a fill-only test.'};
   return {...decision,revision};
  },
  reset(){selected='auto';mode='unknown';origin='default';reason='等待目标或问题';revision++;decision={mode,depth:'brief',presentation:'clarify',reason,executionAuthorized:false};},
 };
}
