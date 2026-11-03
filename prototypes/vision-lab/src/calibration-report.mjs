import {fitCalibration,validateSession,mappingDiagnostics} from './gaze-contract.mjs';

export function pairedCalibrationReports(rows,checks,geometry,width,height) {
  const variants=[
    {id:'legacy-filtered-650ms-4',select:s=>s.baseline},
    {id:'settled-filtered-v2',select:s=>s},
    {id:'settled-unfiltered-v2',select:s=>s.unfiltered?{raw:s.unfiltered,samples:s.rawSamples,target:s.target}:null},
  ];
  return variants.map(({id,select})=>{
    try{
      const train=rows.map(select),test=checks.map(select);
      if(train.some(s=>!s)||test.some(s=>!s))throw new Error('Paired stage unavailable.');
      const fitted=fitCalibration(train,geometry),v=validateSession(test,fitted,width,height);
      const d=mappingDiagnostics(train,fitted,width,height);
      return {id,available:true,medianErrorCssPx:v.medianPx,p90ErrorCssPx:v.radiusPx,
        targetMedianMaxErrorCssPx:v.targetMedianRadiusPx,perTargetFrameP90MaxCssPx:v.frameRadiusPx,
        validationTargets:v.n,...d,passedProvisionalGate:v.passed&&d.samplingPassed};
    }catch(error){return {id,available:false,reason:error.message};}
  });
}
