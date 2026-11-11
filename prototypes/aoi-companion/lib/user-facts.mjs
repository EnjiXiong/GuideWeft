// A generated question is context, never a user-authored value source.
// Legacy mixed question/answer text cannot safely be split on a delimiter that
// the user's answer itself may contain; require the independently stored answer.
export function userFactSources(facts=[]) {
 return facts.flatMap(fact=>{
  const text=fact.origin==='clarification-answer'?fact.answer:fact.text;
  if(typeof text!=='string'||!text.trim())return [];
  const contextQuestion=fact.origin==='clarification-answer'?fact.question:fact.contextQuestion;
  return [{id:fact.id,text,...(typeof contextQuestion==='string'?{contextQuestion}:{})}];
 });
}
