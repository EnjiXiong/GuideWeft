import {randomUUID} from 'node:crypto';
import {InputError} from './attention.mjs';
import {gazeQualityReady,boundedGazeQuality} from './gaze-quality.mjs';

const STAGES=new Set(['model-loading','model-ready','camera-starting','camera-active','camera-unavailable','camera-denied','error','stopped','calibrated-lab']);
const NOTES={available:'WebEyeTrack 已安装；当前使用鼠标模拟关注。',unavailable:'视觉资源尚未安装；鼠标模拟关注可继续使用。',
 'model-loading':'正在加载 WebEyeTrack；鼠标模拟关注继续可用。','model-ready':'WebEyeTrack 已就绪，摄像头未启动；当前使用鼠标模拟关注。',
 'camera-starting':'等待摄像头授权；当前使用鼠标模拟关注。','camera-active':'摄像头已开启，等待目标页面校准；当前使用鼠标模拟关注。',
 'camera-unavailable':'未检测到摄像头；继续使用鼠标模拟关注。','camera-denied':'摄像头未获授权；继续使用鼠标模拟关注。',
 error:'视觉输入暂不可用；继续使用鼠标模拟关注。',stopped:'视觉输入已停止；当前使用鼠标模拟关注。',
 'calibrated-lab':'测试页校准已完成；尚未绑定工作页面，继续使用鼠标模拟关注。',
 disconnected:'视觉页面已断开；继续使用鼠标模拟关注。'};

export function createVision({controller,browser,assetsAvailable=true,now=Date.now}) {
  let session=null,stage=assetsAvailable?'available':'unavailable',modelReady=false,camera='off',preference='pointer';
  let calibration=null,lastAccepted=0,dwell=null,revision=0,sequence=0,pointBusy=false;
  const contexts=new Map();
  function clearGaze(){lastAccepted=0;dwell=null;controller.clear({adapter:'webeyetrack'});}
  function expire(){
    if(session && now()-session.updated>5000){session=null;stage='disconnected';modelReady=false;camera='off';calibration=null;contexts.clear();revision++;clearGaze();}
    if(lastAccepted && now()-lastAccepted>1500)clearGaze();
  }
  const timer=setInterval(expire,500);timer.unref?.();
  function state(){
    expire();const s=controller.state();
    const activeSource=preference==='gaze'&&lastAccepted&&now()-lastAccepted<=1500&&!s.paused&&!s.executionActive?'gaze':'pointer';
    return {provider:'webeyetrack',assetsAvailable,stage,modelReady,camera,preference,activeSource,
      calibratedForWorkPage:!!calibration,manualFallback:true,
      note:activeSource==='gaze'?'使用已校准的注视候选；需要时可切回鼠标。':calibration?'工作页校准已完成；鼠标模式继续可用，可在视觉页启用注视候选。':NOTES[stage]||NOTES.available};
  }
  function owned(value){
    expire();if(!session||value?.sessionId!==session.id)throw new InputError('视觉会话已结束，请重新加载模型。','VISION_SESSION',409);
    return session;
  }
  function context(value,maxAge=2000){
    const item=contexts.get(value.contextId);
    if(!item||now()-item.created>maxAge)throw new InputError('页面坐标已过期，请重新获取当前页面。','VISION_CONTEXT',409);
    return item;
  }
  function invalid(reason){clearGaze();return {accepted:false,reason,vision:state()};}
  const api={
    state,
    start(){
      if(!assetsAvailable)throw new InputError('请先安装视觉模型资源。','VISION_ASSETS',409);
      clearGaze();contexts.clear();calibration=null;camera='off';modelReady=false;preference='pointer';stage='model-loading';revision++;sequence=0;
      session={id:randomUUID(),updated:now(),lastReport:-1};return {sessionId:session.id,vision:state()};
    },
    report(value){
      const s=owned(value);
      if(!Number.isInteger(value.sequence)||value.sequence<=s.lastReport||!STAGES.has(value.stage))throw new InputError('视觉状态更新无效。','VISION_STATUS',409);
      s.lastReport=value.sequence;s.updated=now();stage=value.stage;
      modelReady=['model-ready','camera-starting','camera-active','calibrated-lab'].includes(stage);
      camera=['camera-active','calibrated-lab'].includes(stage)?'active':stage==='camera-unavailable'?'unavailable':stage==='camera-denied'?'denied':'off';
      if(camera!=='active'){calibration=null;revision++;clearGaze();}
      if(stage==='stopped'){session=null;contexts.clear();revision++;}
      return state();
    },
    heartbeat(value){owned(value).updated=now();return state();},
    select(source){
      if(!['pointer','gaze'].includes(source))throw new InputError('未知的关注输入模式。');
      preference=source;revision++;clearGaze();return state();
    },
    async context(value){
      const s=owned(value),ticket=revision;
      if(!browser?.gazeContext)throw new InputError('请先打开工作浏览器。','BROWSER_UNAVAILABLE',409);
      const target=await browser.gazeContext();
      if(session!==s||ticket!==revision)throw new InputError('视觉会话已改变。','VISION_SESSION',409);
      const contextId=randomUUID();contexts.set(contextId,{created:now(),target});
      while(contexts.size>16)contexts.delete(contexts.keys().next().value);
      return {contextId,frameKey:target.frameKey,layoutKey:target.layoutKey,width:target.width,height:target.height,expiresInMs:2000};
    },
    async calibrate(value){
      const s=owned(value),item=context(value,600000),ticket=revision;
      if(camera!=='active'||!modelReady||value.frameKey!==item.target.frameKey)throw new InputError('需要摄像头及目标页面的独立校准。','VISION_CALIBRATION',409);
      const q=boundedGazeQuality({...value.quality,width:item.target.width,height:item.target.height});
      if(!gazeQualityReady(q))throw new InputError('校准验证未达到粗区域要求。','VISION_QUALITY',409);
      const fresh=await browser.gazeContext();
      if(session!==s||ticket!==revision||fresh.frameKey!==item.target.frameKey)throw new InputError('目标页面或窗口已改变，请重新校准。','VISION_CONTEXT',409);
      calibration={frameKey:fresh.frameKey,quality:q};revision++;clearGaze();return state();
    },
    async target(value){
      owned(value);const item=context(value,15000);
      if(camera!=='active'||!browser?.gazeTarget)throw new InputError('请先启动摄像头并打开工作页面。','VISION_CALIBRATION',409);
      const point=value.point;
      if(point!==null&&(!Array.isArray(point)||point.length!==2||!point.every(v=>Number.isFinite(v)&&v>=.05&&v<=.95)))throw new InputError('校准目标无效。');
      return {shown:await browser.gazeTarget(item.target,point,value.contextId)};
    },
    async sample(value){
      const s=owned(value);s.updated=now();
      if(pointBusy)return {accepted:false,reason:'provider-busy',vision:state()};
      const ticket=revision,order=++sequence;
      if(preference!=='gaze'||!modelReady||camera!=='active'||!calibration)return invalid('not-calibrated');
      const cs=controller.state();
      if(cs.paused||cs.executionActive)return invalid('guidance-unavailable');
      if(cs.attention?.source==='manual'&&now()-cs.attention.timestamp<6000)return invalid('explicit-selection');
      if(value.valid!==true)return invalid('unusable-frame');
      if(!Number.isFinite(value.capturedAt)||now()-value.capturedAt>1000||value.capturedAt>now()+100)return invalid('stale-frame');
      const item=context(value);
      if(item.target.frameKey!==calibration.frameKey)return invalid('geometry-changed');
      const point=value.pointCss;
      if(!Array.isArray(point)||point.length!==2||point.some(x=>!Number.isFinite(x))||point[0]<0||point[1]<0||point[0]>=item.target.width||point[1]>=item.target.height)return invalid('invalid-point');
      const quality=calibration.quality;
      let attention;
      pointBusy=true;
      try{attention=await browser.gazePoint(item.target,point,quality.p90CssPx);}
      catch{return session!==s||ticket!==revision ? {accepted:false,reason:'superseded',vision:state()}:invalid('page-unavailable');}
      finally{pointBusy=false;}
      if(session!==s||ticket!==revision||order!==sequence)return {accepted:false,reason:'superseded',vision:state()};
      const current=controller.state();
      if(current.paused||current.executionActive||(current.attention?.source==='manual'&&now()-current.attention.timestamp<6000))return invalid('guidance-unavailable');
      if(!attention)return invalid('ambiguous-region');
      if(!dwell||dwell.id!==attention.region.id||now()-dwell.last>1500)dwell={id:attention.region.id,since:now(),last:now()};
      dwell.last=now();
      if(now()-dwell.since<750)return {accepted:false,reason:'settling',vision:state()};
      controller.attention({...attention,source:'gaze',adapter:'webeyetrack',timestamp:now(),confidence:null,quality,dwellMs:now()-dwell.since});
      lastAccepted=now();return {accepted:true,vision:state()};
    },
    stop(){session=null;stage='stopped';modelReady=false;camera='off';preference='pointer';calibration=null;contexts.clear();revision++;clearGaze();return state();},
    close(){clearInterval(timer);api.stop();},
  };
  return api;
}
