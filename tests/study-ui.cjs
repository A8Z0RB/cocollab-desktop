const {app,BrowserWindow,ipcMain}=require("electron");
const path=require("node:path"),fs=require("node:fs"),assert=require("node:assert/strict");
const tmp=fs.mkdtempSync(path.join(app.getPath("temp"),"study-ui-"));
app.setPath("userData",tmp);
app.disableHardwareAcceleration();
const base=path.resolve(process.argv.find(x=>x.endsWith(".asar"))||".");
const root=path.join(base,"electron");
for(const file of ["agent-profile.cjs","account-store.cjs","study.cjs","study.js","study.css","extract.js","main.cjs","shell.html","preload.cjs"]){
  assert.deepEqual(fs.readFileSync(path.join(root,file)),fs.readFileSync(path.resolve(__dirname,"../electron",file)));
}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const fixture={username:"Test",gatewayOrigin:"http://127.0.0.1:1",apiKey:"fixture",groupKeys:{"free-auto":"test"}};
const models={groups:[{id:"free-auto",label:"免费"}],llm:[{id:"free-auto",label:"免费自动",group:"free-auto"}],defaultLlm:"free-auto"};
const premium=process.argv.includes("--paid-fixture");
const review=process.argv.includes("--review-fixture");
const revised="# 实验报告\n记录三组数据。\n## 误差分析\n待补";
const checklist="- [x] 记录三组数据\n- [ ] 缺少误差分析";
let calls=0;
if(premium){
  models.groups.unshift({id:"default",label:"按量付费"});
  models.llm.unshift({id:"gpt-5.4-pro",label:"高级模型 · 约¥1/2/M",group:"default"},{id:"gemini-4-carbon",label:"高级模型 · 约¥1/2/M",group:"default"});
  models.defaultLlm="gpt-5.4-pro";
}
let child,chat,shell,saved;
function quit(code){child?.kill();app.exit(code);}
async function server(){
  const src=fs.readFileSync(path.join(root,"main.cjs"),"utf8");
  const write=new Function("fs","path","getCocollabHome","agentProfile","BRAND_UI_PLUGIN_ENTRY","IMAGE_PLUGIN_ENTRY",src.slice(src.indexOf("function yamlStr"),src.indexOf('  fs.writeFileSync(path.join(profileDir'))+'  fs.writeFileSync(path.join(profileDir,"cordis.patch.yml"),patchYaml); } return writeDshPatch;')(fs,path,()=>tmp,require(path.join(root,"agent-profile.cjs")).agentProfile,path.join(base,"plugins/brand-cocollab-ui/index.mjs"),path.join(base,"plugins/brand-image-gen/index.mjs"));
  write({brandName:"Cocollab",apiBaseUrl:fixture.gatewayOrigin+"/v1",models,account:fixture});
  const listener=require("node:net").createServer();
  await new Promise(r=>listener.listen(0,"127.0.0.1",r));
  const port=listener.address().port;await new Promise(r=>listener.close(r));
  child=require("node:child_process").spawn(process.execPath,[path.join(root,"dsh-runner.mjs"),"--profile","web","--port",String(port),"--host","127.0.0.1","--no-open"],{cwd:tmp,stdio:["ignore","pipe","pipe","ipc"],windowsHide:true,env:{...process.env,DSH_HOME:tmp,DSH_AGENTS_HOME:tmp+"/agents",COCOLLAB_HOME:tmp,ELECTRON_RUN_AS_NODE:"1",DSH_TELEMETRY_DISABLED:"1",YOURBRAND_API_KEY:"fixture",YOURBRAND_API_KEY_G1:"test"}});
  return new Promise((resolve,reject)=>{
    child.stdout.on("data",d=>{const url=String(d).match(/http:\/\/127\.0\.0\.1:\d+[^\s]*/);if(url)resolve(url[0]);});
    child.stderr.on("data",d=>console.log(String(d).slice(-300)));
    child.on("exit",()=>reject(Error("DSH stopped")));
  });
}
setTimeout(()=>quit(1),105000);
app.whenReady().then(async()=>{
  let request="";
  const gateway=require("node:http").createServer((req,res)=>{
    let body="";req.on("data",d=>body+=d);req.on("end",()=>{
      console.log("payload",body.length,body.includes("速度保持不变"),body.includes("test-course"));if(body.includes("test-course")&&body.length>request.length)request=body;
      res.writeHead(200,{"Content-Type":"text/event-stream"});
      if(review && body.includes("任务编号 ") && calls++===0){
        const ticket=body.match(/任务编号 ([a-f0-9-]{36})/)?.[1];
        const payload=JSON.parse(body);
        assert.ok(ticket && payload.tools.some(t=>t.function?.name==="save_review"));
        assert.ok(body.includes("应包含误差分析") && body.includes("记录三组数据"));
        const delta={role:"assistant",tool_calls:[{index:0,id:"call_review",type:"function",
          function:{name:"save_review",arguments:JSON.stringify({ticket,revised,checklist})}}]};
        res.end("data: "+JSON.stringify({choices:[{index:0,delta,finish_reason:"tool_calls"}]})+"\n\ndata: [DONE]\n\n");
        return;
      }
      res.end('data: {"choices":[{"index":0,"delta":{"role":"assistant","content":"根据讲义，「速度保持不变」。"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
    });
  });
  await new Promise(r=>gateway.listen(0,"127.0.0.1",r));
  fixture.gatewayOrigin="http://127.0.0.1:"+gateway.address().port;
  const url=await server();
  ipcMain.handle("brand:getState",()=>({brandName:"Cocollab",account:{username:"Test"},dshUrl:url}));
  ipcMain.handle("brand:getCuaState",()=>null);
  shell=new BrowserWindow({show:false,webPreferences:{preload:path.join(root,"preload.cjs")}});
  await shell.loadFile(path.join(root,"shell.html"));
  chat=new BrowserWindow({show:false,width:1280,height:810,webPreferences:{preload:path.join(root,"study.js"),backgroundThrottling:false}});
  const wc=chat.webContents;
  require(path.join(root,"study.cjs")).registerStudy({runtime:()=>child,directory:tmp,windowOf:()=>shell,chatOf:()=>wc,readAccount:()=>fixture,ipcMain:{
    on:ipcMain.on.bind(ipcMain),handle:(name,fn)=>ipcMain.handle(name,(e,action,args)=>{
      if(action==="save")saved=args.data;
      if(action==="generate")return {items:Array.from({length:args.count},(_,i)=>({
        question:"题目 "+i,options:["甲","乙","丙","丁"],answer:"A",source:"资料",quote:"速度保持不变",explanation:"解析内容"
      }))};
      return fn(e,action,args);
    })
  }});
  wc.on("console-message",e=>{if(e.level==="error"||e.level==="warning")console.log(e.message.slice(0,240));});
  wc.on("preload-error",(_,f,err)=>console.log(f,err));
  const run=s=>wc.executeJavaScript(s);
  const click=async(x,y)=>{
    for(const type of ["mouseMove","mouseDown","mouseUp"])wc.sendInputEvent({type,x:Math.round(x),y:Math.round(y),button:"left",clickCount:1});
    await delay(550);
  };
  await chat.loadURL(url);
  const seats=()=>run(`Array.from(document.querySelectorAll("[data-cocollab-seat]"),e=>{let {x,y,width,height}=e.getBoundingClientRect();return [e.dataset.cocollabSeat,x,y,width,height]})`);
  for(let i=0;i<90&&!(await seats()).some(s=>s[0]==='tools');i++)await delay(250);
  await delay(1200);
  const snap=async name=>fs.writeFileSync(path.resolve("release",name+".png"),(await wc.capturePage()).resize({width:1000}).toPNG());
  fs.mkdirSync("release",{recursive:true});
  await delay(1800);
  await snap(premium?"paid":"workspace");
  const trigger=await run("Array.from(document.querySelectorAll('[data-composer-card] [data-model-id]'),n=>[n.innerText,n.dataset.modelId])");
  console.log("model",trigger);
  if(premium){
    await run("document.querySelector('[data-composer-card] [data-model-id]').closest('button').click()");await delay(1000);
    console.log("menu",await run("document.querySelector('[data-model-menu]')?.innerText"));
    await run("document.querySelector('[data-model-menu] [role=menuitem]').click()");await delay(1100);
    console.log("select",await run("document.querySelector('[data-model-menu]')?.innerText"));
    assert.match(await run("document.querySelector('[data-model-menu]').innerText"),/约¥1\/2\/M/);
    wc.debugger.attach();
    const shot=await wc.debugger.sendCommand("Page.captureScreenshot",{format:"png"});
    fs.writeFileSync("release/picker.png",require("electron").nativeImage.createFromBuffer(Buffer.from(shot.data,"base64")).resize({width:1000}).toPNG());
    wc.debugger.detach();
    await run("document.querySelector('[data-model-menu] [data-model-id=gemini-4-carbon]').closest('[role=menuitemradio]').click()");
    await delay(1500);
    assert.equal(await run("document.querySelector('[data-composer-card] [data-model-id]')?.innerText"),"Gemini 4 Carbon");
    assert.match(trigger[0][0],/GPT-5.4 Pro/);
    quit(0);return;
  }
  assert.equal(trigger[0][0],"免费自动");
  console.log("seats",await seats(),await run("document.body.innerText.slice(0,260)"));
  const [,x,y]=(await seats()).find(s=>s[0]==="sidebar");
  wc.debugger.attach();
  const send=(name,params)=>wc.debugger.sendCommand(name,params);
  if(review){
    async function node(attr,value){
      const {root}=await send("DOM.getDocument",{depth:-1,pierce:true});
      function find(n){
        if(n.attributes?.some((x,i)=>i%2===0 && x===attr && n.attributes[i+1]===value))return n;
        for(const c of [...n.children||[],...n.shadowRoots||[]]){const r=find(c);if(r)return r;}
      }
      const match=find(root);
      assert.ok(match,attr+"="+value);
      return match.nodeId;
    }
    async function press(attr,value){
      const {object}=await send("DOM.resolveNode",{nodeId:await node(attr,value)});
      await send("Runtime.callFunctionOn",{objectId:object.objectId,functionDeclaration:"function(){this.click()}"});
      await delay(600);
    }
    await press("data-do","toolbox");
    await press("data-label","检查草稿");
    const inputs={requirements:"报告应包含误差分析",original:"# 实验报告\n记录三组数据。"};
    for(const [key,text] of Object.entries(inputs)){
      const file=path.join(tmp,key+".md");fs.writeFileSync(file,text);
      await send("DOM.setFileInputFiles",{files:[file],nodeId:await node("data-review",key)});
    }
    fs.writeFileSync("release/review.png",Buffer.from((await send("Page.captureScreenshot",{format:"png"})).data,"base64"));
    await press("data-do","review");
    assert.ok(await run("document.querySelector('[contenteditable=true]').innerText.includes('任务编号 ')"));
    for(const type of ["keyDown","keyUp"])wc.sendInputEvent({type,keyCode:"Enter"});
    const outputs=()=>fs.readdirSync(tmp).filter(n=>n.startsWith("草稿检查-"));
    for(let i=0;i<60&&!outputs().length;i++)await delay(250);
    console.log("review",calls,await run("document.body.innerText.slice(-380)"));
    assert.equal(outputs().length,1);
    await delay(500);
    assert.ok(await run("document.body.innerText.includes('打开所在文件夹')"));
    for(const [key,text] of Object.entries(inputs))assert.equal(fs.readFileSync(path.join(tmp,key+".md"),"utf8"),text);
    for(const [key,text] of Object.entries({"修改副本":revised,"缺项清单":checklist}))
      assert.equal(fs.readFileSync(path.join(tmp,outputs()[0],key+".md"),"utf8"),text);
    console.log("DSH review passed");
    return quit(0);
  }
  async function checkMenu(label){
    const {root}=await send("DOM.getDocument",{depth:-1,pierce:true});
    function find(node){
      return node.nodeValue===label || [...node.children||[],...node.shadowRoots||[]].some(find);
    }
    assert.ok(find(root),"Missing menu item "+label);
    await click(350,100);
  }
  const drag=async(x,name,content,type="drop",y=330)=>run(`(()=>{
    const dt=new DataTransfer();
    dt.items.add(new File([${JSON.stringify(content)}],${JSON.stringify(name)},{type:"text/plain"}));
    const el=document.elementFromPoint(${x},${y});
    el.dispatchEvent(new DragEvent("${type}",{dataTransfer:dt,bubbles:true,cancelable:true,composed:true,clientX:${x},clientY:${y}}));
    return document.querySelector("[data-file-drop]")?.innerText||"";
  })()`);
  await drag(100,"未分配.txt","待分配文件");
  assert.ok(await run("!!document.querySelector('dialog[aria-label=选择保存项目][open]')"));
  await run("document.querySelector('dialog[aria-label=选择保存项目]').close('cancel')");
  await delay(300);
  await click(x+16,y+18);
  await checkMenu("充值与兑换");
  const [,tx,ty]=(await seats()).find(s=>s[0]==="tools");
  await click(tx+16,ty+16);
  await checkMenu("模拟卷与闪卡");
  const [,hx,hy]=(await seats()).find(s=>s[0]==="hero");await click(hx+20,hy+16);await delay(3800);
  console.log("opened",await seats());
  await snap("learning");
  assert.ok(await run("!!document.querySelector('[data-project-surface]')"));

  let {root:doc}=await send("DOM.getDocument",{depth:-1,pierce:true});
  let library=true;function locate(node){
    if(node.attributes?.includes("studyPanel")&&node.attributes.includes(library?"documents":"results"))return node;
    for(const n of [...node.children||[],...node.shadowRoots||[]]){
      const match=locate(n);if(match)return match;
    }
  }
  const found=locate(doc);assert.ok(found);
  let {object}=await send("DOM.resolveNode",{nodeId:found.nodeId});
  async function panel(code){
    const res=await send("Runtime.callFunctionOn",{objectId:object.objectId,functionDeclaration:"async function(){"+code+"}",awaitPromise:true,returnByValue:true});
    if(res.exceptionDetails)throw Error(res.exceptionDetails.exception?.description||"panel failed");
    return res.result.value;
  }
  const action=async key=>{await panel("this.querySelector('[data-do="+key+"]').click()");await delay(180)};
  const lecture=new BrowserWindow({show:false});
  fs.writeFileSync(path.join(tmp,"lecture.html"),"<p>Sample lecture notes</p>");
  await lecture.loadFile(path.join(tmp,"lecture.html"));
  const pdf=await lecture.webContents.printToPDF({});
  lecture.destroy();
  const zip=require("fflate");
  const fixtures=[["讲义.docx",zip.zipSync({"word/document.xml":zip.strToU8("<doc><p>速度保持不变</p></doc>")})],["课件.pptx",zip.zipSync({"ppt/slides/slide1.xml":zip.strToU8("<doc><p>课堂笔记</p></doc>")})],["教材.pdf",pdf]];
  await panel("const dt=new DataTransfer();for(const [n,b] of "+JSON.stringify(fixtures.map(([n,b])=>[n,Buffer.from(b).toString('base64')]))+")dt.items.add(new File([Uint8Array.from(atob(b),x=>x.charCodeAt(0))],n));const input=this.querySelector('#files');input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));");
  for(let i=0;i<40&&saved?.courses[0].docs.length!==3;i++)await delay(200);
  console.log(await panel("return this.innerText.slice(0,200)"));
  assert.equal(saved?.courses[0].docs.length,3);

  await delay(1400);await snap("course");console.log("session",await run("document.documentElement.dataset.courseSession"));
  const overlay=await drag(120,"拖拽.txt","物理测试","dragover");
  assert.match(overlay,/保存到/);
  await delay(700);
  fs.writeFileSync("release/drag.png",Buffer.from((await send("Page.captureScreenshot",{format:"png"})).data,"base64"));
  await run("window.dispatchEvent(new Event('dragend'))");
  assert.ok(!await run("document.querySelector('[data-file-drop]')"));
  await drag(120,"拖拽.txt","物理测试");await delay(600);
  assert.equal(saved.courses[0].docs.length,4);
  await drag(1100,"重复.txt","物理测试");await delay(450);
  assert.equal(saved.courses[0].docs.length,4);
  assert.ok(!await run("document.querySelector('[data-file-drop]')"));
  assert.ok(!await run("document.body.innerText.includes('拖拽.txt')"));
  await action("studio");library=false;({root:doc}=await send("DOM.getDocument",{depth:-1,pierce:true}));
  ({object}=await send("DOM.resolveNode",{nodeId:locate(doc).nodeId}));
  await action("exam");
  await action("focus");await delay(1000);
  assert.ok(await run("!!document.querySelector('[data-project-surface].focus')"));
  await action("focus");await delay(1300);
  for(let i=0;i<5;i++){
    await panel("this.querySelectorAll('.answer')["+(i===2?1:0)+"].click()");
    if(i<4)await action("next");
  }
  await action("submit");
  assert.match(await panel("return this.innerText"),/答对 4 \/ 5/);
  await action("retry");assert.equal(saved.courses[0].sets[0].items.length,1);
  await action("practice");await action("cards");await action("flip");await action("know");
  assert.equal(saved.courses[0].sets[0].answers[0],true);
  await run("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");await delay(600);
  await snap("project");
  const input=await run("document.querySelector('[contenteditable=true]').focus();true");
  await wc.insertText("test-course");await delay(450);
  for(const type of ["keyDown","keyUp"])wc.sendInputEvent({type,keyCode:"Enter"});
  for(let i=0;i<50&&!request;i++)await delay(200);
  await delay(1800);console.log("request",request.length,request.includes("速度保持不变"),await run("document.body.innerText.slice(-140)"));
  assert.ok(request.includes("速度保持不变"),"missing course context");
  await delay(1200);
  const rect=await run(`(()=>{
    const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
    while(w.nextNode()){
      const i=w.currentNode.data.indexOf("「速度保持不变」");
      if(i<0||!w.currentNode.parentElement.closest('p'))continue;
      const r=new Range();r.setStart(w.currentNode,i);r.setEnd(w.currentNode,i+8);
      const b=r.getBoundingClientRect();if(b.width)return [b.x+12,b.y+6];
    }
  })()`);
  assert.ok(rect);if(rect){
    await click(...rect);await delay(800);
    ({root:doc}=await send("DOM.getDocument",{depth:-1,pierce:true}));
    ({object}=await send("DOM.resolveNode",{nodeId:locate(doc).nodeId}));
    assert.equal(await panel("return this.querySelector('mark')?.innerText"),"速度保持不变");
  }
  async function nav(key){
    const {root}=await send("DOM.getDocument",{depth:-1,pierce:true});
    function find(n){
      if(n.attributes?.includes("library")&&n.attributes.includes("studyPanel"))return n;
      for(const ch of [...n.children||[],...n.shadowRoots||[]]){const item=find(ch);if(item)return item;}
    }
    const {object:side}=await send("DOM.resolveNode",{nodeId:find(root).nodeId});
    const result=await send("Runtime.callFunctionOn",{objectId:side.objectId,functionDeclaration:"function(){this.querySelector('[data-do="+key+"]').click()}"});
    assert.ok(!result.exceptionDetails);
    await delay(1700);
  }
  const projectKey=await run("document.documentElement.dataset.courseSession");
  await nav("toolbox");await snap("toolbox");
  // Verify toolbox only lists standalone-UI tools (no pure chat prompt-fill cards)
  {
    const {root:tbRoot}=await send("DOM.getDocument",{depth:-1,pierce:true});
    let hasTodoTool=false, hasPlazaTool=false, hasSkillCard=false;
    function walkTb(n){
      const a=n.attributes||[];
      for(let i=0;i<a.length;i+=2){
        if(a[i]==="data-target"&&a[i+1]==="todos")hasTodoTool=true;
        if(a[i]==="data-target"&&a[i+1]==="plaza")hasPlazaTool=true;
        if(a[i]==="data-do"&&a[i+1]==="skill")hasSkillCard=true;
      }
      for(const ch of [...n.children||[],...n.shadowRoots||[]])walkTb(ch);
    }
    walkTb(tbRoot);
    assert.ok(hasTodoTool,"toolbox should include standalone mobile todos tool");
    assert.ok(hasPlazaTool,"toolbox should include standalone public plaza tool");
    assert.ok(!hasSkillCard,"toolbox should not include prompt-only skill cards");
  }
  await nav("leave");
  const homeKey=await run("document.documentElement.dataset.courseSession");
  console.log("home",homeKey,projectKey);
  assert.notEqual(homeKey,projectKey);
  const {root:tree}=await send("DOM.getDocument",{depth:-1,pierce:true});
  function findProject(n){
    if(n.attributes?.includes("enter")&&n.attributes.includes("data-do"))return n;
    for(const ch of [...n.children||[],...n.shadowRoots||[]]){const hit=findProject(ch);if(hit)return hit;}
  }
  const {model}=await send("DOM.getBoxModel",{nodeId:findProject(tree).nodeId});
  await drag(model.content[0]+18,"项目文件.txt","direct project drop","drop",model.content[1]+8);
  await delay(900);
  assert.equal(saved.courses[0].docs.length,5);
  await nav("search");await delay(300);
  await run("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");
  await nav("enter");
  assert.equal(await run("document.documentElement.dataset.courseSession"),projectKey);
  chat.setSize(960,660);await delay(3800);await snap("narrow");console.log("narrow",await seats());
  await drag(270,"chat-only.txt","test attachment");await delay(1200);
  assert.equal(saved.courses[0].docs.length,5);
  console.log("attachment",await run("document.body.innerText.slice(-220)"));
  assert.ok(await run("document.body.innerText.includes('chat-only.txt')"));
  wc.debugger.detach();
  console.log("native workspace passed");
  quit(0);
}).catch(e=>{console.error(e);quit(1)});
