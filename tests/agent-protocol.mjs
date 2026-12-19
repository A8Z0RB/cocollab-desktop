import {stream,convertMessages} from "../node_modules/@earendil-works/pi-ai/dist/api/openai-completions.js";
import profiles from "../electron/agent-profile.cjs";
import assert from "node:assert/strict";
const catalog=["deepseek-flash", "gemini-3.5-flash-lite", "gemini-4-carbon", "gemini-4-hydrogen", "gemini-4-neon", "glm-5.2", "glm-5.3", "glm-5.3-flash", "kimi-k3", "kimi-k3.1-pro", "minimax-m3", "minimax-m3.1-flash", "minimax-m4", "qwen3.7-max", "qwen3.8-max", "free-auto"].map(id=>({id}));
let checks=0, signature=0, missing=0;
for (const m of catalog){
const profile=profiles.agentProfile(m.id);
const model={...profile,provider:m.id==="free-auto"?"yourbrand-free-auto":"yourbrand",api:"openai-completions",id:m.id,baseUrl:"https://mock.invalid/v1",input:["text"],reasoning:!!profile.reasoningEfforts,thinkingLevelMap:{off:null,...profile.reasoningEfforts},cost:{input:0,output:0,cacheRead:0,cacheWrite:0}};
const user={role:"user",content:"test",timestamp:1};
const tools=[{name:"lookup",description:"test",parameters:{type:"object",properties:{x:{type:"number"}}}}];
const tc=(index,id,args)=>({index,...id?{id,type:"function",extra_content:{google:{thought_signature:"fixture-signature"}}}:{},function:{...id?{name:"lookup"}:{},arguments:args}});
for(const kind of ["reasoning_content","reasoning","reasoning_details","none"]){
 const deltas=[{role:"assistant"},kind==="none"?{}:{[kind]:kind==="reasoning_details"?[{type:"reasoning.text",text:"fixture",index:0}]:"fixture"},{tool_calls:[tc(0,"a",'{"x":'),tc(1,"b",'{"x":')]},{tool_calls:[tc(1,null,"2}"),tc(0,null,"1}")]},{}];
 const sse=deltas.map((delta,i)=>"data: "+JSON.stringify({id:"test",object:"chat.completion.chunk",created:1,model:"vendor",choices:[{delta,index:0,finish_reason:i===4?"tool_calls":null}]})+"\n\n").join("")+"data: [DONE]\n\n";
 const reply=await stream(model,{messages:[user],tools},{apiKey:"fake",fetch:async()=>new Response(sse,{headers:{"content-type":"text/event-stream"}})}).result();
 const results=["a","b"].map(toolCallId=>({role:"toolResult",toolCallId,toolName:"lookup",content:[{type:"text",text:"ok"}],isError:false,timestamp:3}));
 let payload;
 await stream(model,{messages:[user,reply,...results],tools},{apiKey:"fake",onPayload:p=>{payload=p},fetch:async()=>new Response(sse,{headers:{"content-type":"text/event-stream"}})}).result();
 const next=payload.messages;
 assert.equal(reply.stopReason,"toolUse");
 assert.deepEqual(next[1].tool_calls.map(t=>[t.id,JSON.parse(t.function.arguments).x]),[["a",1],["b",2]]);
 assert.deepEqual(next.slice(2).map(t=>t.tool_call_id),["a","b"]);
 if(kind!=="none")assert.ok(next[1][kind==="reasoning" && /^(deepseek|glm)/.test(m.id) ? "reasoning_content":kind]);
 if(m.id==="deepseek-flash" && kind==="none") assert.equal(next[1].reasoning_content,"");
 assert.equal(payload.store,undefined);
 assert.equal(next[1].tool_calls[1].extra_content.google.thought_signature,"fixture-signature");
 if(next[1].tool_calls[0].extra_content?.google?.thought_signature)signature++;
 if(kind==="none" && !("reasoning_content" in next[1]))missing++;
 checks++;
}
}
console.log({models:catalog.length,checks,signature,missing});

assert.equal(signature,checks);
