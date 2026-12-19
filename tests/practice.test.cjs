const test=require("node:test");
const assert=require("node:assert/strict");
const {EventEmitter}=require("node:events");
const {practiceRequest,practiceJobs}=require("../electron/practice-request.cjs");
const opts={body:JSON.stringify({model:"free-auto",stream:false})};
const signal=new AbortController().signal;
const noop=()=>{};
const frame=choice=>"data: "+JSON.stringify({choices:[choice]})+"\r\n\r\n";
const sse=body=>new Response(body,{headers:{"content-type":"text/event-stream; charset=utf-8"}});

test("split UTF-8, reasoning, text blocks and finish without DONE",async()=>{
  const data=": ping\r\n\r\n"+frame({delta:{reasoning_content:"隐藏"}})+
    frame({delta:{content:[{text:"闪卡"}]}})+frame({delta:{content:"题"},finish_reason:"stop"});
  const stream=new ReadableStream({start(controller){
    for(const byte of Buffer.from(data))controller.enqueue(Uint8Array.of(byte));
  }});
  const response=await practiceRequest("/",opts,signal,noop,async(_,options)=>{
    assert.equal(JSON.parse(options.body).stream,true);
    return sse(stream);
  });
  assert.equal((await response.json()).choices[0].message.content,"闪卡题");
});

test("keep non-stream JSON and HTTP failures, reject unfinished output and paid requests",async()=>{
  for(const res of [Response.json({choices:[]}),new Response(null,{status:429})])
    assert.equal(await practiceRequest("/",opts,signal,noop,async()=>res),res);
  await assert.rejects(practiceRequest("/",opts,signal,noop,async()=>sse(frame({delta:{content:"半"}}))),/中断/);
  await assert.rejects(practiceRequest("/",{body:'{"model":"paid"}'},signal,noop,noop),/免费/);
});

test("job timeout, explicit cancellation, stale cancellation and window cleanup",async t=>{
  t.mock.method(globalThis,"fetch",(_,options)=>new Promise((resolve,reject)=>{
    options.signal.addEventListener("abort",()=>reject(options.signal.reason),{once:true});
  }));
  const sender=Object.assign(new EventEmitter(),{send:noop});
  const run=practiceJobs(async(_,args,request)=>{
    try{await request("/",opts);}
    catch{return {error:"network"};}
  },35);
  const start=jobId=>run(sender,"user",{},"generate",{jobId});
  const stop=jobId=>run(sender,"user",{},"cancelPractice",{jobId});
  const first=start("one");
  assert.match((await start("two")).error,/已有/);
  assert.equal(await stop("one"),true);
  const second=start("two");
  assert.equal(await stop("one"),false);
  assert.match((await first).error,/已停止/);
  sender.emit("destroyed");
  assert.match((await second).error,/已停止/);
  assert.match((await start("three")).error,/超时/);
  assert.equal(sender.listenerCount("destroyed"),0);
});
