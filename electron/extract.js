async function extract(file) {
    if(file.size>32*1024*1024) throw Error("单个文件请控制在 32 MB 内。");
    if (/\.pdf$/i.test(file.name)) {
      const pdf=await import("../node_modules/pdfjs-dist/build/pdf.mjs");
      pdf.GlobalWorkerOptions.workerSrc=new URL("../node_modules/pdfjs-dist/build/pdf.worker.mjs",location.href).href;
      const doc=await pdf.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,
        cMapUrl:new URL("../node_modules/pdfjs-dist/cmaps/",location.href).href,cMapPacked:true}).promise;
      try {
        const chunks=[];
        for(let n=1;n<=doc.numPages;n++){
          const page=await doc.getPage(n);
          const line=(await page.getTextContent()).items.map(x=>(x.str||"")+(x.hasEOL?"\n":"")).join("").trim();
          if(line) chunks.push("[第"+n+"页] "+line);
          if(chunks.join("").length>300000) break;
        }
        return chunks.join("\n");
      } finally {await doc.destroy();}
    }
    if (/\.(pptx|docx)$/i.test(file.name)) {
      let size=0;
      const files=fflate.unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:f=>{
        if(!/^(word\/document|ppt\/slides\/slide\d+)\.xml$/.test(f.name)) return false;
        if((size+=f.originalSize)>16000000) throw Error("文档解压后过大，请拆分导入。");
        return true;
      }});
      return Object.keys(files).sort((a,b)=>a.localeCompare(b,"en",{numeric:true})).map(key=>{
        const xml=new DOMParser().parseFromString(fflate.strFromU8(files[key]),"application/xml");
        const lines=[...xml.getElementsByTagNameNS("*","p")].map(p=>p.textContent.trim()).filter(Boolean);
        return lines.length ? (key.startsWith("ppt")?"[幻灯片 "+key.match(/\d+/)[0]+"] ":"")+lines.join("\n"):"";
      }).join("\n");
    }
    if(!/\.(txt|md|csv)$/i.test(file.name)) throw Error("不支持此文件格式。");
    return file.text();
  }
window.brandApi.onExtract(extract);
