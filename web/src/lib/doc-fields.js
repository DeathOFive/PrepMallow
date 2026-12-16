// SPDX-License-Identifier: GPL-3.0-only
import {fieldDefinitions,documentDefaults} from "./doc-catalog.js";

export function mountFields(root,tool,file,initial,update){
  const settings={...documentDefaults,...initial};
  const lifetime=new AbortController();
  const {signal}=lifetime;
  let preview,timer,box;
  root.classList.add("doc-control");
  const el=(tag,parent,label)=>{
    const node=document.createElement(tag);
    if(label!=null)node.textContent=label;
    parent.append(node);return node;
  };
  const change=(key,value)=>{settings[key]=value;update({[key]:value});};
  const btn=(parent,text,fn)=>{const b=el("button",parent,text);b.type="button";b.onclick=fn;return b;};
  const groupFor=label=>{const g=el("fieldset",root);el("legend",g,label);return g;};
  const coords=(canvas,event)=>{
    const b=canvas.getBoundingClientRect(),clamp=n=>Math.max(0,Math.min(1,n));
    return [clamp((event.clientX-b.left)/b.width),clamp((event.clientY-b.top)/b.height)];
  };
  function sign(){
    const group=groupFor("Draw your signature");
    const canvas=el("canvas",group);canvas.width=900;canvas.height=300;
    canvas.setAttribute("aria-label","Signature pad");
    const ctx=canvas.getContext("2d");
    ctx.lineCap="round";ctx.lineJoin="round";ctx.lineWidth=5;ctx.strokeStyle="#142340";
    let pointer,ink=false;
    if(settings.signature){
      const img=new Image();img.onload=()=>{if(!ink&&!signal.aborted&&settings.signature)ctx.drawImage(img,0,0);};img.src=settings.signature;
    }
    canvas.onpointerdown=e=>{
      if(pointer!=null)return;
      pointer=e.pointerId;canvas.setPointerCapture(pointer);
      const [x,y]=coords(canvas,e);ctx.beginPath();ctx.moveTo(x*900,y*300);
    };
    canvas.onpointermove=e=>{
      if(pointer!==e.pointerId)return;
      const [x,y]=coords(canvas,e);ctx.lineTo(x*900,y*300);ctx.stroke();ink=true;
    };
    canvas.onpointerup=canvas.onpointercancel=e=>{
      if(pointer!==e.pointerId)return;
      pointer=undefined;
      if(ink)change("signature",canvas.toDataURL());
    };
    btn(group,"Clear signature",()=>{ctx.clearRect(0,0,900,300);ink=false;change("signature","");});
  }
  async function renderArea(){
    preview?.abort();
    if(!box || !file)return;
    preview=new AbortController();
    const active=preview.signal;
    box.replaceChildren();
    const status=el("p",box,"Loading page…");
    try{
      const {withPdf,rasterPage}=await import("./pdfs");
      active.throwIfAborted();
      const pageNo=Number(settings.signPage);
      const source=await withPdf(file,active,async pdf=>{
        if(!Number.isInteger(pageNo)||pageNo<1||pageNo>pdf.numPages)throw Error("Choose page 1 to "+pdf.numPages+".");
        const page=await pdf.getPage(pageNo);
        return (await rasterPage(page,126,1200,active)).canvas;
      });
      active.throwIfAborted();
      status.textContent="Drag across the page to mark one area.";
      const canvas=el("canvas",box);
      canvas.width=source.width;canvas.height=source.height;
      const ctx=canvas.getContext("2d");
      const draw=area=>{
        ctx.drawImage(source,0,0);
        if(!area)return;
        ctx.fillStyle=tool.slug==="pdf-redact"?"#000":"rgba(255,211,0,.45)";
        ctx.fillRect(area.x*canvas.width,area.y*canvas.height,area.w*canvas.width,area.h*canvas.height);
      };
      draw(settings.area);
      let start,pointer;
      canvas.onpointerdown=e=>{
        if(start)return;pointer=e.pointerId;canvas.setPointerCapture(pointer);start=coords(canvas,e);
      };
      const move=(e,commit)=>{
        if(!start||pointer!==e.pointerId)return;
        const [x,y]=coords(canvas,e);
        const area={page:pageNo,x:Math.min(x,start[0]),y:Math.min(y,start[1]),w:Math.abs(x-start[0]),h:Math.abs(y-start[1])};
        draw(area);if(commit){change("area",area);start=undefined;}
      };
      canvas.onpointermove=e=>move(e,false);
      canvas.onpointerup=e=>move(e,true);
      canvas.onpointercancel=()=>{start=undefined;draw(settings.area);};
      btn(box,"Clear selection",()=>{draw();change("area",null);});
    }catch(e){if(!active.aborted)status.textContent=e.message;}
  }
  async function fill(){
    const group=groupFor("Document fields");
    const status=el("p",group,file?"Reading this form…":"Attach a PDF to view its fields.");
    if(!file)return;
    try{
      const {loadPdf}=await import("./pdfs");
      const {formFields}=await import("./document-tools.js");
      const fields=formFields(await loadPdf(file));
      if(signal.aborted)return;
      status.textContent="Review "+fields.length+" editable fields.";
      for(const {name,value,options} of fields){
        const label=el("label",group,name);
        const input=el(options?"select":"input",label);
        const current=Object.hasOwn(settings.formValues||{},name)?settings.formValues[name]:value;
        if(typeof value==="boolean"){input.type="checkbox";input.checked=current;}
        else{
          if(options)for(const v of ["",...options])el("option",input,v).value=v;
          input.value=current;
        }
        input.oninput=()=>change("formValues",{...settings.formValues,[name]:input.type==="checkbox"?input.checked:input.value});
      }
    }catch(e){if(!signal.aborted)status.textContent=e.message;}
  }
  for(const key of tool.fields){
    if(key==="signature"){sign();continue;}
    if(key==="area"){box=groupFor("Select area");void renderArea();continue;}
    if(key==="formValues"){void fill();continue;}
    const [title,options]=fieldDefinitions[key],group=groupFor(title);
    if(Array.isArray(options)){
      const choices=el("div",group);choices.className="pie-choices";
      for(const [v,label] of options){
        const choice=btn(choices,label,()=>{
          for(const b of choices.children)b.setAttribute("aria-pressed",String(b===choice));
          change(key,v);
        });
        choice.setAttribute("aria-pressed",String(settings[key]===v));
      }
    }else{
      const input=el("input",group);input.type=key==="password"?"password":"text";
      input.autocomplete="off";input.maxLength=512;input.setAttribute("aria-label",title);
      if(["trim","signPage","fontSize"].includes(key))input.inputMode="numeric";
      input.placeholder=options;input.value=settings[key]||"";
      input.oninput=()=>{
        change(key,input.value);
        if(key==="signPage"&&box){
          preview?.abort();box.replaceChildren();change("area",null);
          clearTimeout(timer);timer=setTimeout(renderArea,300);
        }
      };
    }
  }
  return ()=>{clearTimeout(timer);lifetime.abort();preview?.abort();root.replaceChildren();};
}
