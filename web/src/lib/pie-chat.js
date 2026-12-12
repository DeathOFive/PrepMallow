// SPDX-License-Identifier: GPL-3.0-only
import {makeGuide} from "./pie-guide.js";

export function contextFor(tools,plan){
  const selected=tools.find(t=>t.slug===plan?.slug);
  return [
    "PrepMallow Android. Processes files locally. Save chooses a destination. Share sends a temporary copy. Bookmark a tool to find it under Saved. Up to 40 files, 80 MB each, 160 MB combined. Online Pie sends chat text only plus public tool information and suggested settings. Local Pie is offline.",
    ...tools.map(t=>t.title+" — "+t.description),
    ...(selected?[selected.description,...selected.steps,...selected.faq,JSON.stringify(plan.settings)]:[])
  ].join("\n");
}

export function mountChat(root,tools,open,bridge,language){
  let guide,last={},turns=[],active=false,online=false,timer,request;
  const el=(tag,text,parent=root)=>{
    const node=document.createElement(tag);
    node.textContent=text;parent.append(node);return node;
  };
  const bar=el("div","");bar.className="pie-bar";
  const options=el("details","",bar);
  el("summary","Options",options);
  const tray=el("div","",options);
  const mode=el("button","Enable Qwen",tray);mode.type="button";mode.hidden=!bridge?.supportsPieOnline?.();
  let packState=bridge?.piePackState?.()||"unsupported";
  let offline=packState==="ready";
  const pack=el("button","",bar),remove=el("button","Remove pack",tray);
  const clear=el("button","Clear chat",tray);clear.type="button";
  bar.prepend(pack);
  tray.onclick=e=>{if(e.target.tagName==="BUTTON")options.open=false};
  const outside=e=>{if(!options.contains(e.target))options.open=false};
  document.addEventListener("pointerdown",outside);
  options.onkeydown=e=>{if(e.key==="Escape"){options.open=false;options.firstChild.focus()}};
  const status=el("small","");status.setAttribute("role","status");
  function renderMode(note=""){
    pack.hidden=packState==="unsupported"||online;
    remove.hidden=packState!=="ready"||online||active;
    pack.textContent=active&&offline?"Stop response":packState==="busy"?"Cancel download":packState==="ready"?(offline?"Use quick answers":"Use offline AI"):"Download offline AI · 145 MB";
    clear.hidden=!last.text&&!active;options.hidden=mode.hidden&&clear.hidden&&remove.hidden;mode.disabled=active||packState==="busy";
    status.className=note?"pie-message":online?"pie-online":"";status.textContent=note||(online?"Qwen · Online":offline?"Offline AI · SmolLM2":"Quick answers");
  }
  renderMode();

  const log=el("div","");log.className="pie-log";log.setAttribute("role","log");log.setAttribute("aria-label","Pie conversation");
  const form=el("form","");
  const input=el("input","",form);input.id="pie-request";input.maxLength=360;input.autocomplete="off";
  input.placeholder="What do you want to do?";
  const send=el("button",({ur:"پوچھیں",es:"Preguntar"})[language]||"Ask Pie",form);send.type="submit";
  root.append(bar);
  send.setAttribute("aria-label",send.textContent);
  send.title=send.textContent;
  function bubble(question,answer,plan){
    renderMode();const item=el("div","",log);
    el("strong",question,item);el("p",answer,item);
    if(plan){
      const s=plan.settings,f=s.smartFormat||s.format,w=s.compressWidth||s.width||s.checkWidth,h=s.compressHeight||s.height||s.checkHeight,k=s.target||s.targetPdfKB||s.maxKB;
      const summary=[k&&k+" KB",w&&w+" × "+h+" px",f&&f.split("/")[1].toUpperCase()].filter(Boolean);
      if(summary.length)el("p",summary.join(" · "),item);
      const go=el("button","Open "+tools.find(t=>t.slug===plan.slug).title,item);
      go.type="button";go.onclick=()=>open(plan);
    }
    if(log.childElementCount>6)log.firstChild.remove();
    log.scrollTop=log.scrollHeight;
  }
  function reset(){
    if(active&&offline)bridge.stopPiePack();
    clearTimeout(timer);request=null;active=false;send.disabled=false;input.value="";
    last={};turns=[];log.replaceChildren();renderMode();
  }
  function setMode(value){
    reset();if(value&&offline)bridge.stopPiePack();online=value;offline=!online&&packState==="ready";renderMode();mode.textContent=value?"Qwen online · Turn off":"Enable Qwen";
    input.placeholder=value?"Chat with Qwen about PrepMallow":"What do you want to do?";
  }
  const enabled=()=>setMode(true);
  mode.onclick=()=>{if(online){bridge.disablePie();setMode(false)}else bridge.enablePie()};
  clear.onclick=reset;
  pack.onclick=()=>{
    if(active&&offline){bridge.stopPiePack();finish(null,"Stopped");return}
    if(packState==="missing"){bridge.installPiePack();return}
    if(packState==="busy"){bridge.stopPiePack();renderMode("Cancelling…");return}
    reset();offline=!offline;if(!offline)bridge.stopPiePack();renderMode();
  };
  remove.onclick=()=>bridge.removePiePack();
  function packEvent(e){
    const {id,type,text}=e.detail;
    if(type==="download"){packState="busy";renderMode(text);return}
    if(type==="state"){
      packState=bridge.piePackState();offline=!online&&packState==="ready";renderMode(text);return;
    }
    if(!request||!offline||id!==request.id)return;
    if(type==="partial"){log.lastChild.textContent=text;log.scrollTop=log.scrollHeight;return}
    finish(type==="done"?text:null,type==="error"?"Showing quick help":null);
  }
  window.addEventListener("pie-pack",packEvent);
  const background=()=>{if(document.hidden&&offline&&active){bridge.stopPiePack();finish(null,"Stopped")}};
  document.addEventListener("visibilitychange",background);
  function finish(reply,error){
    if(!active)return;
    clearTimeout(timer);active=false;send.disabled=false;
    const {question,local}=request;request=null;
    renderMode();
    const answer=reply||local.text;
    log.lastChild?.remove();
    bubble(question,(error?error+" · Offline answer\n":"")+answer,local.plan);
    if(offline&&reply&&local.text){
      const details=el("details","",log.lastChild);
      el("summary","Check app guide",details);el("p",local.text,details);
    }
    if(reply)turns=[...turns,{question,answer:reply.slice(0,650)}].slice(-2);
  }
  function result(e){if(request&&e.detail.id===request.id)finish(e.detail.reply,e.detail.error)}
  window.addEventListener("pie-enabled",enabled);
  window.addEventListener("pie-result",result);
  form.onsubmit=e=>{
    e.preventDefault();
    const question=input.value.trim();if(!question||active)return;
    guide??=makeGuide(tools);
    const local=guide(question,last);last=local;input.value="";
    if(!online&&!offline){bubble(question,local.text,local.plan);return}
    active=true;send.disabled=true;
    const id=String(Date.now());request={id,question,local};
    renderMode();
    if(offline){
      const t=tools.find(t=>t.slug===local.plan?.slug);
      const nearby=local.suggestions?.map(id=>tools.find(t=>t.slug===id)?.title).join(", ");
      const facts=t?t.title+". "+local.text+" "+t.description:nearby?
        "Ask which task they mean. Related tools: "+nearby+". "+local.text:local.text;
      const prev=turns.at(-1);
      const history=prev?"Earlier: "+prev.question.slice(0,80)+" / "+prev.answer.slice(0,115)+"\nNow: ":"";
      el("p","Thinking on this device…",log);log.scrollTop=log.scrollHeight;
      timer=setTimeout(()=>{bridge.stopPiePack();finish(null,"Timed out")},125000);
      try{bridge.askLocalPie(id,question,facts.slice(0,500),history)}
      catch{finish(null,"Pack unavailable")}
      return;
    }
    el("p","Asking Qwen…",log);log.scrollTop=log.scrollHeight;
    timer=setTimeout(()=>finish(null,"Timed out"),25000);
    try{bridge.askPie(id,JSON.stringify({question,turns,context:contextFor(tools,local.plan)}))}
    catch{finish(null,"Connection unavailable")}
  };
  return ()=>{document.removeEventListener("pointerdown",outside);reset();if(offline)bridge.stopPiePack();document.removeEventListener("visibilitychange",background);window.removeEventListener("pie-pack",packEvent);window.removeEventListener("pie-enabled",enabled);window.removeEventListener("pie-result",result);bridge?.disablePie?.();root.replaceChildren()};
}
