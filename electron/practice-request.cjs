// The free gateway's first-output deadline applies to the entire response in
// non-streaming mode. Read SSE as it arrives, but only grade a complete answer.
async function practiceRequest(url, options, signal, progress, request = fetch) {
  const body=JSON.parse(options.body);
  if(body.model!=="free-auto")throw Error("练习只允许使用免费自动");
  const combined=AbortSignal.any([signal,options.signal].filter(Boolean));
  combined.throwIfAborted();
  progress("正在连接免费模型");
  const response=await request(url,{...options,signal:combined,body:JSON.stringify({...body,stream:true})});
  if(!response.ok || !response.headers.get("content-type")?.includes("text/event-stream"))return response;
  const decoder=new TextDecoder();
  let pending="",content="",reason="",ended=false,bytes=0;
  const reader=response.body.getReader();
  function frame(block){
    const data=block.split(/\r?\n/).filter(l=>l.startsWith("data:")).map(l=>l.slice(5).trimStart()).join("\n").trim();
    if(!data)return;
    if(data==="[DONE]"){ended=true;return;}
    const event=JSON.parse(data);
    const choice=event.choices?.[0];
    if(event.error||choice?.finish_reason==="error")throw Error("上游中断");
    if(!choice)return;
    const delta=choice.delta||choice.message||{};
    if(!content&&delta.reasoning_content)progress("模型正在思考");
    const part=Array.isArray(delta.content)?delta.content.map(x=>x?.text||"").join(""):delta.content;
    if(typeof part==="string"&&part){
      if(!content)progress("正在接收题目");
      content+=part;
    }
    if(choice.finish_reason){reason=choice.finish_reason;ended=true;}
  }
  try{
    while(!ended){
      const {done,value}=await reader.read();
      combined.throwIfAborted();
      bytes+=value?.length||0;
      if(bytes>4*1024*1024)throw Error("响应过大");
      pending+=decoder.decode(value,{stream:!done});
      const frames=pending.split(/\r?\n\r?\n/);
      pending=done?"":frames.pop();
      for(const block of frames){frame(block);if(ended)break;}
      if(done)break;
    }
    if(!ended&&!reason)throw Error("响应中断");
  }finally{reader.cancel().catch(()=>{});}
  progress("正在核对答案和出处");
  return Response.json({choices:[{message:{content},finish_reason:reason||"stop"}]});
}

function practiceJobs(generate, timeoutMs=100000){
  const jobs=new Map();
  return async function run(sender,id,account,action,payload){
    const existing=jobs.get(sender);
    if(action==="cancelPractice"){
      if(existing?.id===id && existing.key===payload.jobId){
        jobs.delete(sender);
        existing.ctrl.abort();
        return true;
      }
      return false;
    }
    if(existing)return {error:"已有练习正在生成，请先停止或等待完成。"};
    const ctrl=new AbortController(),job={id,key:payload.jobId,ctrl};
    jobs.set(sender,job);
    const stop=()=>ctrl.abort(),timer=setTimeout(()=>ctrl.abort(new DOMException("生成超时","TimeoutError")),timeoutMs);
    sender.once("destroyed",stop);
    let phase="";
    function progress(text){
      if(phase===text||ctrl.signal.aborted||jobs.get(sender)!==job)return;
      phase=text;sender.send("study:practice",job.key,text);
    }
    try{
      let calls=0;
      const result=await generate(account,payload,(url,opts)=>{
        const refill=++calls>1;
        return practiceRequest(url,opts,ctrl.signal,text=>progress(refill?"补齐题目 · "+text:text));
      });
      if(ctrl.signal.reason?.name==="TimeoutError"&&result.items?.length)
        return {...result,warning:"补齐超时，已保留 "+result.items.length+" 道校验通过的题目。"};
      if(ctrl.signal.aborted)return {error:ctrl.signal.reason?.name==="TimeoutError"?"免费模型生成超时，已停止。可减少题量或稍后再试。":"已停止生成。"};
      return result;
    }finally{
      clearTimeout(timer);
      sender.off("destroyed",stop);
      if(jobs.get(sender)===job)jobs.delete(sender);
    }
  };
}
module.exports={practiceJobs,practiceRequest};
