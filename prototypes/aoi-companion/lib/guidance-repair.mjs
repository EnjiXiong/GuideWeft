import {InputError} from './attention.mjs';
// One bounded schema-only repair; provider failures and cancellation never trigger retries.
export async function requestValidatedGuidance({request,validate,repair,signal}) {
 for(let attempt=0;attempt<2;attempt++){
  signal?.throwIfAborted();
  const result=await request(attempt);
  signal?.throwIfAborted();
  try{
   const guidance=validate(result.text);
   guidance.formatRepairs=attempt;
   return {result,guidance};
  }catch(error){
   if(attempt||!(error instanceof InputError)||!error.code.startsWith('GUIDANCE_'))throw error;
   signal?.throwIfAborted();await repair(error);
  }
 }
}
