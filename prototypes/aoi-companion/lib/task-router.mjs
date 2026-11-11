import {validateGoal} from './attention.mjs';
// Conservative local routes for explicit syntax. No page/guide text, fuzzy fact
// matching, inferred completion, confidence score, or execution permission.
const output=(action,reason,extra={})=>({raw:JSON.stringify({action,goalQuote:null,question:null,...extra}),model:'',route:reason});
export function matchingFacts(quote,facts=[]) {
  return facts.filter(f=>f.text===quote || f.text.split(' → ').at(-1)===quote);
}
export function localTaskIntent({text,pendingQuestion=null,pendingChange=null,facts=[]}) {
  const value=text.trim(),plain=value.replace(/[。.!！]$/u,'');
  let match=/^(?:请)?(?:把)?(?:我的)?(?:任务)?目标(?:改为|改成|换成|设为|修改为)[：:\s]*(.+)$/u.exec(value);
  if(match&&!/[?？\n]|^(?:如果|假如|不要)/u.test(match[1]))
    return output('replace_goal','literal_goal',{goalQuote:validateGoal(match[1])});
  if(pendingChange)return null;
  match=/^(?:请)?(?:把|将)?[“"](.+?)[”"](?:这条信息)?(?:改为|改成)[“"](.+)[”"]$/u.exec(plain);
  if(match&&match[2].length<=400) {
    const found=matchingFacts(match[1],facts);
    if(found.length===1)return output('edit_fact','literal_fact_edit',{factId:found[0].id,factQuote:match[2]});
  }
  match=/^(?:请)?(?:删除|忘掉|忘记)[“"](.+)[”"](?:这条信息)?$/u.exec(plain);
  if(match) {
    const found=matchingFacts(match[1],facts);
    if(found.length===1)return output('delete_fact','literal_fact_delete',{factId:found[0].id,factQuote:null});
  }
  if(pendingQuestion) {
    if((pendingQuestion.options||[]).some(o=>o.label===plain))return output('follow_up','exact_choice');
    if(/^(?:不知道|不清楚|暂不回答|不确定|skip|i don.?t know)$/i.test(plain))return output('follow_up','defer_choice');
  }
  if(/^(?:换一个|换个目标|改一下目标)$/u.test(plain))
    return output('clarify','ambiguous_change',{question:'现在希望完成什么任务？请直接说明新的目标。'});
  if((/^(?:请)?(?:只需|只要|只)?(?:解释|说明)(?:一下)?.+/u.test(plain)&&!/(?:然后|接着|顺便|并且|并).*(?:改|换|填|开|提交)/u.test(plain))
      || /^.{1,100}(?:是什么意思|是什么含义)[?？]?$/u.test(plain))
    return output('answer_only','explicit_explanation');
  if(/^(?:继续|下一步|帮我看看|重新查看|刷新当前页面|continue|next step)$/i.test(plain)&&!pendingQuestion)
    return output('follow_up','explicit_continue');
  const completion=plain.replace(/(?:[，,。]\s*|\s+)(?:(?:请)?(?:继续|下一步)(?:吧)?|(?:please )?(?:continue|next step))$/i,'');
  if(/^(?:(?:我)?(?:已经|已)?(?:完成|填完|填好|上传完|上传好|选好)(?:了)?(?:这(?:一)?(?:项|步)(?:任务)?)?|(?:我)?这(?:一)?(?:项|步)(?:任务)?(?:已经|已)?(?:完成|填完|填好|上传完|上传好|选好)(?:了)?|好了|done|finished|i(?: have|'ve)? (?:finished|completed)(?: (?:it|this step))?)$/i.test(completion)&&!pendingQuestion)
    return {...output('follow_up','completion_report'),acknowledge:true};
  return null;
}
