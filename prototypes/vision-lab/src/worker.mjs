import * as tf from '@tensorflow/tfjs';
import WebEyeTrack from '../vendor/WebEyeTrack/js/src/WebEyeTrack.ts';
let tracker;
let busy=false;
self.onmessage=async({data})=>{
  if(busy) return;
  busy=true;
  try {
    if(data.type==='init') {
      await tf.ready();
      tracker=new WebEyeTrack();
      await tracker.initialize(new URL('.',self.location.href).href);
      self.postMessage({type:'ready',backend:tf.getBackend()});
    } else if(data.type==='frame' && tracker) {
      const r=await tracker.step(data.frame,data.capturedAt);
      // Face images and landmarks stay in this worker. Only a detection flag,
      // normalized gaze, and timing reach the lab UI. No upstream click/adapt API.
      self.postMessage({type:'result',capturedAt:data.capturedAt,frameStamp:data.frameStamp,result:{
        normPog:r.normPog,rawNormPog:r.rawNormPog??null,filteredNormPog:r.filteredNormPog??null,
        gazeState:r.gazeState,facialLandmarks:r.facialLandmarks.length?[true]:[],
        durationMs:r.durations.total}});
    }
  } catch(error) { self.postMessage({type:'error',message:error.message||String(error)}); }
  finally {busy=false;}
};
