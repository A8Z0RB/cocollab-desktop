import fs from "node:fs";
import path from "node:path";
import { defineTool } from "@deepseek-ai/dsh-tools";

// Only the desktop process can arm a task. The model never supplies paths.
export function reviewTool(root, now = Date.now, notify = () => {}) {
  const jobs = new Map();
  const turns = new WeakMap();
  function begin({agent,turn,messages}) {
    const marker=JSON.stringify(messages).match(/检查草稿，任务编号 ([a-f0-9-]{36})/);
    if(marker) turns.set(agent,{turn,ticket:marker[1]});
    else if(turns.get(agent)?.turn!==turn) turns.delete(agent);
  }
  function guard({agent,name}) {
    if(turns.has(agent) && name!=="save_review")return "检查草稿只允许保存修改副本和清单。";
  }
  function arm({type, sessionId, ticket, original}) {
    if (type !== "review" || !sessionId || !ticket || !original) return;
    for (const [key,job] of jobs) {
      if (job.expires <= now() || job.sessionId === sessionId) jobs.delete(key);
    }
    const job={sessionId,original,expires:now()+30*60*1000};
    jobs.set(ticket,job);
    setTimeout(()=>jobs.delete(ticket),30*60*1000).unref();
  }
  const tool = defineTool({
    name:"save_review",
    description:"仅用于带任务编号的检查草稿请求。一次保存修改副本与缺项清单，禁止用其他工具代替。",
    parameters:{
      ticket:{type:"string",required:true,description:"用户提供的任务编号"},
      revised:{type:"string",required:true,description:"完整修改稿，Markdown 格式"},
      checklist:{type:"string",required:true,description:"逐条核对要求，列出缺项和依据"}
    },
    output:{
      schema:{type:"object",additionalProperties:false,properties:{
        folder:{type:"string",required:true}
      }},
      render:(_,v)=>[{type:"text",text:"已保存修改副本.md 和缺项清单.md，位置："+v.folder}]
    },
    async execute({ticket,revised,checklist},exec) {
      const job=jobs.get(ticket);
      if (!job || turns.get(exec.agent)?.ticket!==ticket || job.expires<=now() || job.sessionId!==exec.agent?.session?.id)
        throw Error("任务已失效，请从工具箱重新选择文件。");
      exec.signal.throwIfAborted();
      if (![revised,checklist].every(x=>typeof x==="string" && x.trim() && x.length<=32000 && !x.includes("\0")) ||
          revised.trim()===job.original.trim() || revised.trim()===checklist.trim())
        throw Error("请提交实际修改后的完整副本和单独的缺项清单。");
      const folder=fs.mkdtempSync(path.join(root,"草稿检查-"));
      const written=[];
      try {
        for(const [name,text] of [["修改副本.md",revised],["缺项清单.md",checklist]]){
          const file=path.join(folder,name);
          const fd=fs.openSync(file,"wx");
          written.push(file);
          try { fs.writeFileSync(fd,text); } finally { fs.closeSync(fd); }
          if(fs.readFileSync(file,"utf8")!==text)throw Error("保存后校验失败");
        }
      } catch(error) {
        for(const file of written)try{fs.unlinkSync(file);}catch{}
        try{fs.rmdirSync(folder);}catch{}
        throw error;
      }
      jobs.delete(ticket);
      notify({type:"reviewSaved",ticket,folder:path.basename(folder)});
      return {folder};
    }
  });
  return {arm,tool,begin,guard};
}
