// SPDX-License-Identifier: GPL-3.0-only
import {mountFields} from "./doc-fields.js";
import {actionChoices} from "./pie-documents.js";
import {makeAdvisor,toolSuggestions} from "./pie-advisor.js";
import {checkedReply,modelFallback,supportedNumbers} from "./pie-replies.js";
import {describeFiles, mentionedType} from "./pie-files.js";
import {parseAction,parsePoll} from "./pie-action.js";
import {pollFields} from "./pie-polls.js";
import {chatFacts,visibleReply} from "./pie-wait.js";
import {mountPiePet} from "./pie-pet.js";

export function contextFor(tools, plan) {
  const selected = tools.find(tool => tool.slug === plan?.slug);
  return ["PrepMallow processes files on the device. The user chooses and runs a tool.",
    ...tools.map(tool => tool.title + " — " + tool.description),
    ...(selected ? [...selected.steps, ...selected.faq, JSON.stringify(plan.settings)] : [])].join("\n");
}

const labels = {
  en: ["Ask PIE", "Attach files", "Prepare file", "Just chat", "Ask a follow-up…"],
  es: ["Preguntar a Pie", "Adjuntar archivos", "Preparar archivo", "Solo conversar", "Haz otra pregunta…"],
  ur: ["پوچھیں", "فائل شامل کریں", "فائل تیار کریں", "صرف بات کریں", "مزید پوچھیں…"]
};

export function mountChat(root, tools, open, bridge, language, chooseFiles, kindOf, execute, exportFile, defaults = {}, ui = {}) {
  let words = labels[language] || labels.en;
  const advise = makeAdvisor(tools);
  let cleanupFields, last = {}, turns = [], request, context, files = [], selection = 0, importId = 0, pending = false;
  let previousMenu, previousPlan, detectedPlan;
  // Only this chat holds the cache. File identity separates same-named attachments.
  let excerpts = new WeakMap();
  let disposed = false, picking = false, timer, processing, outputUrls = [], activePlan, awaitingPlan;
  const elem = (tag, parent, text = "") => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    parent.append(node);
    return node;
  };
  function button(parent, text, handler) {
    const node = elem("button", parent, text);
    node.type = "button";
    node.onclick = handler;
    return node;
  }
  const pet = mountPiePet(ui.mood || (() => {}));
  let savedScroll = 0, scrollToEnd = false, frame = 0;
  const scroller = elem("div",root);
  scroller.className = "pie-scroll";
  const log = elem("div",scroller);
  log.className = "pie-log";
  log.setAttribute("role","log");
  log.setAttribute("aria-label","Pie conversation");
  const fileCard = elem("div",scroller);
  scroller.prepend(fileCard);
  fileCard.className = "pie-file-card";
  fileCard.setAttribute("aria-live","polite");
  const status = elem("div", root);
  status.setAttribute("role","status");
  status.className = "pie-message";
  const form = elem("form",root);
  const attach = button(form,"",() => {
    if (activePlan && (!context?.attached || activePlan.slug === "merge-pdf")) awaitingPlan = activePlan;
    else if (!context?.attached && last.choices?.length===1) awaitingPlan=last.choices[0].plan;
    void pick();
  });
  attach.className = "pie-attach";
  attach.setAttribute("aria-label",words[1]);
  attach.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.2-9.19a4 4 0 0 1 5.65 5.66l-9.19 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>';
  const input = elem("input",form);
  input.id = "pie-request";
  input.maxLength = 360;
  input.autocomplete = "off";
  input.dir = "auto";
  input.enterKeyHint = "send";
  input.placeholder = "Message PIE…";
  input.setAttribute("aria-label",words[0]);
  const send = elem("button",form);
  send.type = "submit";
  send.className = "pie-send";
  send.setAttribute("aria-label",words[0]);
  send.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5m-7 7 7-7 7 7"/></svg>';
  const picker = elem("input",root);
  picker.type = "file";
  picker.hidden = true;
  picker.multiple = true;
  const stop = button(form,"",() => cancel("Response stopped."));
  stop.className = "pie-stop";
  function setLanguage(value) {
    words = labels[value] || labels.en;
    attach.setAttribute("aria-label", words[1]);
    input.setAttribute("aria-label", words[0]);
    send.setAttribute("aria-label", words[0]);
    if (context) {renderFile();highlightAction();}
  }

  // One scrolling region for messages, file controls, tool choices and outputs.
  function position(target) {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const sheet = root.closest("dialog");
      if (!sheet?.open || sheet.dataset.closing) { scrollToEnd = true; return; }
      if (!target) scroller.scrollTop = scroller.scrollHeight;
      else if (target.isConnected)
        scroller.scrollTop += target.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 16;
    });
  }
  // Only one action gets the lime treatment. A draft takes priority over existing results.
  function highlightAction() {
    root.querySelector("[data-primary]")?.removeAttribute("data-primary");
    if (request || processing) return;
    const save = log.querySelector(".pie-result:last-child .pie-output button");
    const primary = input.value.trim() ? send
      : pending ? fileCard.querySelector(".pie-file-actions button")
      : save || log.querySelector(".pie-process");
    primary?.setAttribute("data-primary", "true");
  }
  input.oninput = highlightAction;
  function update(note) {
    highlightAction();
    status.textContent = note || "";
    status.hidden = !note;
    const busy = Boolean(request || processing);
    send.hidden = busy;
    send.disabled = picking || busy;
    attach.disabled = picking || busy;
    stop.hidden = !busy;
    stop.setAttribute("aria-label", processing ? "Stop processing" : "Stop response");
    ui.change?.(Boolean(context || log.childElementCount), busy);
    ui.waiting?.(processing ? "file" : request && !request.streaming ? "chat" : null);
    pet.state(processing ? "working" : request ? "thinking" : "idle");
  }
  function newBubble(question, answer) {
    log.querySelectorAll(".pie-advice").forEach(node=>node.remove());
    const item = elem("div",log);
    item.className = "pie-turn";
    elem("strong",item,question);
    const reply = elem("p",item,answer);
    while (log.childElementCount > 8) {
      const old = [...log.children].find(n=>!n.matches(".pie-poll")&&!n.querySelector(".pie-poll")&&n!==item);
      if(!old)break;
      for(const img of old.querySelectorAll(".pie-output img")) {
        URL.revokeObjectURL(img.src); outputUrls=outputUrls.filter(url=>url!==img.src);
      }
      old.remove();
    }
    position();
    return {item,reply};
  }
  function invalidateRequest() {
    request?.reading?.abort();
    if (request) bridge?.stopPiePack?.();
    clearTimeout(timer);
    request = undefined;
  }
  function reset() {
    invalidateRequest();
    bridge?.clearPieContext?.();
    processing?.abort(); processing = undefined;
    outputUrls.forEach(URL.revokeObjectURL); outputUrls = [];
    selection++; picking = false; activePlan = undefined; awaitingPlan = undefined;
    files = []; context = undefined; pending = false; last = {}; turns = [];
    input.value = ""; input.placeholder = "Message PIE…";
    cleanupFields?.(); cleanupFields=undefined; activePlan=undefined;
    excerpts = new WeakMap();
    previousMenu = previousPlan = detectedPlan = undefined;
    log.replaceChildren();
    renderFile();
    update();
    ui.step?.(true);
  }
  function cancel(note) {
    if (processing) { processing.abort(); return; }
    if (!request) return;
    const {reply, question} = request;
    invalidateRequest();
    reply.textContent = note;
    if (!input.value) input.value = question;
    update();
  }
  function allowed(plan) {
    const tool = tools.find(t => t.slug === plan?.slug);
    if (!tool || !context) return Boolean(tool);
    if (context.conflict) return tool.slug === "check-file";
    const min=tool.minimum||(["merge-pdf","image-collage"].includes(tool.slug)?2:1);
    const canAddPdf = tool.slug === "merge-pdf" && context.kind === "pdf" && context.count === 1;
    if(context.attached && ((!canAddPdf && context.count<min)||context.count>(tool.single?1:tool.maximum||40)))return false;
    if(tool.accepts)return context.formats.every(f=>tool.accepts.includes(f));
    if(tool.slug==="privacy-review")return ["text","image","pdf"].includes(context.kind);
    return tool.intake === "any" || tool.intake === context.kind ||
      (tool.intake === "visual" && ["pdf","image"].includes(context.kind));
  }
  function settingsLabel(plan) {
    const s = plan?.settings || {};
    const limit = s.target || s.targetPdfKB || s.maxKB;
    const width = s.compressWidth || s.width || s.checkWidth;
    const height = s.compressHeight || s.height || s.checkHeight;
    const format = s.smartFormat || s.format;
    return [limit && limit + " KB", width && height && width + " × " + height + " px",
      format?.split("/")[1]?.toUpperCase()].filter(Boolean).join(" · ");
  }
  function back() {
    // Never drop a draft, attachments, results or an in-flight job on Back.
    if (request || processing || picking) return false;
    const poll = log.querySelector(".pie-poll");
    if (!poll) {
      if (!context || pending) return false;
      pending = true;
      renderFile();
      position(fileCard);
      update();
      ui.step?.(true);
      return true;
    }
    cleanupFields?.(); cleanupFields = undefined;
    activePlan = awaitingPlan = undefined; last={};
    const menu = previousMenu;
    previousMenu = undefined;
    poll.remove();
    if (menu && menu.parent.isConnected) {
      menu.parent.append(menu.node);
      requestAnimationFrame(() => {
        scroller.scrollTop = menu.scroll;
        menu.row.focus({preventScroll:true});
      });
    } else if (previousPlan) {
      const plan = previousPlan;
      previousPlan = undefined;
      showTool(log, plan);
    } else {
      if (context) { pending = true; renderFile(); position(fileCard); }
      else if (!log.childElementCount) last = {};
      else position();
    }
    update();
    ui.step?.(true);
    return true;
  }
  function browse() {
    if (processing || request || picking) return;
    const menu = log.querySelector(".pie-menu");
    if (menu) { pending = false; renderFile(); position(menu); update(); return; }
    pending = false;
    renderFile();
    offerTools(log, tools.filter(allowed), false, activePlan);
    update();
  }
  function showTool(parent, plan, menu) {
    const tool = tools.find(t => t.slug === plan.slug);
    if (!tool) return;
    cleanupFields?.();cleanupFields=undefined;
    log.querySelectorAll(".pie-poll").forEach(n=>n.remove());
    const version = selection;
    previousMenu = menu;
    if (!menu) previousPlan = undefined;
    const draft = {...plan, settings:{...plan.settings}};
    activePlan=draft;
    last={plan:draft,topic:"tool"};
    log.querySelectorAll(".pie-advice").forEach(n=>n.remove());
    const valid = () => !disposed && version === selection && !picking && !request && !processing;
    const poll = elem("section",parent); poll.className = "pie-poll";
    elem("strong",poll,tool.title);
    const merging = tool.slug === "merge-pdf";
    const needsMore = merging && files.length === 1;
    const hint = !files.length ? "Choose two or more PDFs. You can add them one at a time."
      : needsMore ? "Add one more PDF to continue." : "Files will merge in this order.";
    const requirements=settingsLabel(plan);
    const note=tool.slug==="compress-pdf"?"Pages become images. Selectable text, links and form fields are flattened."
      :tool.slug==="compress-image"?"PNG keeps full dimensions. JPEG and WebP may reduce them to fit."
      :tool.slug==="convert-image"?"PNG uses lossless encoding. Quality applies to JPEG and WebP."
      :tool.slug==="smart-prep"?"Set the size per image. Exact dimensions are optional.":"";
    elem("p",poll,merging ? hint : files.length ? note || tool.short :
      [requirements,"Attach a compatible file to continue."].filter(Boolean).join(" · "));
    if (merging && files.length > 1) {
      const order = elem("ol",poll);
      order.className = "pie-merge-order";
      for (const file of files) elem("li",order,file.name);
    }
    if(tool.fields?.length && files.length)cleanupFields=mountFields(elem("div",poll),tool,files[0],draft.settings,patch=>Object.assign(draft.settings,patch));
    const fields = pollFields(plan.slug, draft.settings);
    const required = [];
    for (const field of fields) {
      if (!(field.key in draft.settings) && field.key in defaults) draft.settings[field.key]=defaults[field.key];
      const group = elem("fieldset",poll); elem("legend",group,field.label);
      const choices = elem("div",group); choices.className="pie-choices";
      const sync = value => { draft.settings[field.key] = value; for (const child of choices.children) child.setAttribute("aria-pressed",String(child.dataset.value === String(value))); };
      if (field.options) for (const option of field.options) {
        const choice = button(choices,option.label,() => { if(valid()) { sync(option.value); if(custom) custom.value = String(option.value); } });
        choice.dataset.value=String(option.value); choice.setAttribute("aria-pressed",String(draft.settings[field.key] === option.value));
      }
      let custom;
      if (field.custom) {
        custom = elem("input",group); custom.type="text"; custom.maxLength=256; custom.placeholder=field.placeholder || "Custom value";
        custom.setAttribute("aria-label",field.label); custom.value=String(draft.settings[field.key] ?? "");
        custom.oninput=()=>sync(custom.value);
      }
      if (field.key==="quality" && tool.slug==="convert-image") {
        const hideQuality=()=>{ group.hidden=draft.settings.format==="image/png"; };
        poll.addEventListener("click",hideQuality);
        hideQuality();
      }
      if(field.required) required.push(field.key);
    }
    const actions=elem("div",poll); actions.className="pie-choices";
    const action = !files.length ? (merging ? "Choose PDFs" : "Attach files")
      : needsMore ? "Add another PDF" : merging ? "Merge PDFs" : "Process on device";
    const run = button(actions,action, async () => {
      if (!valid()) return;
      if(!files.length || needsMore){ awaitingPlan=draft; await pick(); return; }
      if (!allowed(draft)) { update("This tool needs a different file type."); return; }
      if(required.some(key=>!String(draft.settings[key]??"").trim())) { update("Fill in the missing details first."); return; }
      if(!execute){ update("I can’t open that tool right now."); return; }
      activePlan=draft;
      const controller=new AbortController(); processing=controller;
      const resultCard=elem("div",log); resultCard.className="pie-result";
      const progress=elem("p",resultCard); progress.setAttribute("role","status");
      run.disabled=true; update();position();
      try {
        const result=await execute({...draft,settings:{...draft.settings}},files,()=>{},controller.signal);
        if(controller.signal.aborted || disposed || version!==selection)return;
        const missed=draft.slug==="compress-pdf" && draft.settings.targetPdfKB && result.items.some(i=>i.blob?.size>Number(draft.settings.targetPdfKB)*1000);
        progress.textContent=missed ? "Above the requested size. Review before saving." : result.items.length ? `${result.items.length} result${result.items.length===1?"":"s"} ready` : "No files were created.";
        for (const item of result.items) {
          const card=elem("div",resultCard); card.className="pie-output";
          elem("strong",card,item.name); if(item.detail)elem("p",card,item.detail);
          if(item.warning)elem("p",card,item.warning);
          for(const [label,value] of item.facts || [])elem("p",card,label+": "+value);
          if(!item.blob)continue;
          const kb=bytes=>(bytes/1000).toFixed(1)+" KB";
          elem("small",card,item.originalBytes ? kb(item.originalBytes)+" → "+kb(item.blob.size) : kb(item.blob.size));
          if(item.blob.type.startsWith("image/") && item.blob.size<8000000){const url=URL.createObjectURL(item.blob); outputUrls.push(url); const img=elem("img",card); img.src=url; img.alt="Processed image preview"; }
          const buttons=elem("div",card); buttons.className="pie-choices";
          for(const action of ["save","share"]) if(action!=="share" || bridge?.beginExport) button(buttons,action==="save"?"Save file":"Share",async()=>{try{await exportFile(item.blob,item.name,action);}catch(e){update(e.message||"Export failed.");}});
          button(buttons,"Use in next task",()=>{if(!processing&&!request)void accept([new File([item.blob],item.name,{type:item.blob.type})]);});
        }
        if(result.items.length && draft.slug==="pdf-unlock"){draft.settings.password="";poll.querySelector('input[type=password]').value="";}
        for(const error of result.errors)elem("p",resultCard,error);
        pet.react(result.items.length ? "happy" : "sad");
      } catch(e){ if(!disposed&&version===selection){progress.textContent=controller.signal.aborted?"Processing stopped.":e.message||"Could not process the files.";pet.react("sad");} }
      finally{if(processing===controller){processing=undefined;run.disabled=false;update();position();}}
    }); run.className="pie-process";
    if (merging && files.length > 1 && files.length < 40)
      button(actions,"Add PDFs",()=>{if(valid()){awaitingPlan=draft;void pick();}});
    if(!tool.accepts)button(actions,merging && files.length > 1 ? "Change order" : "Advanced settings",()=>{if(valid())open(draft,files);});
    highlightAction();
    position(poll);
    ui.step?.();
  }
  function offerTools(parent, plans, ranked=false, returnPlan) {
    if(!plans.length)return;
    previousMenu = activePlan = awaitingPlan = undefined;
    last={};log.querySelectorAll(".pie-advice").forEach(n=>n.remove());
    previousPlan = returnPlan;
    cleanupFields?.(); cleanupFields=undefined;
    log.querySelectorAll(".pie-poll").forEach(n=>n.remove());
    const poll=elem("div",parent);poll.className="pie-poll pie-menu";
    const ordered=ranked?plans:actionChoices(plans,context);
    elem("strong",poll,ranked?"Pick a task":context?"Tools for your files":"All tools");
    const search=elem("input",poll);
    search.placeholder="Search "+plans.length+" matching tools";
    search.type="search";search.hidden=plans.length<5;search.setAttribute("aria-label","Search matching tools");
    const choices=elem("div",poll);choices.className="pie-tool-list";
    const version=selection;
    const more=button(poll,"",()=>draw(true));more.className="pie-more";
    const draw=(all=false)=>{
      choices.toggleAttribute("data-expanded", all);
      choices.replaceChildren();
      const query=search.value.toLowerCase().split(/\s+/);
      const matches=ordered.filter(t=>query.every(w=>(t.title+" "+t.short+" "+t.slug).toLowerCase().includes(w)));
      for(const tool of matches.slice(0,all?matches.length:4)){
        const row=button(choices,"",()=>{
          if(version!==selection||processing||request)return;
          showTool(parent,{slug:tool.slug,settings:{}},{node:poll, parent, row, scroll:scroller.scrollTop});
        });
        row.setAttribute("aria-label",tool.title);
        elem("b",row,tool.title);elem("span",row,tool.short);
        elem("i",row,"›").setAttribute("aria-hidden","true");
      }
      if(!matches.length)elem("p",choices,"No matching actions. Try a shorter search.");
      more.hidden=all||matches.length<=4;
      more.textContent="See all "+matches.length+" options";
    };
    search.oninput=()=>draw();draw();
    position(poll);
    ui.step?.();
  }
  function renderFile() {
    fileCard.replaceChildren();
    fileCard.hidden = !context;
    fileCard.dataset.compact = String(!pending);
    if (!context) return;
    const header = elem("div",fileCard);
    header.className = "pie-file-header";
    const name = context.attached && files.length === 1 ? files[0].name : context.label;
    const label = elem("strong",header,name);
    label.title = name;
    button(header,"Remove",() => {
      reset();
      input.focus();
    }).setAttribute("aria-label","Remove file context");
    if (context.detected) {
      const type=context.detected, name=type==="webp"?"WebP":type.toUpperCase();
      elem("p",fileCard,"This image’s header says "+name+". You can use a correctly labelled copy here. The original stays unchanged.");
      const actions=elem("div",fileCard);actions.className="pie-file-actions";
      const at=selection;
      button(actions,"Use detected "+name,async()=>{
        if(processing||request||picking||at!==selection)return;
        const file=files[0];
        const copy=new File([file],file.name.replace(/\.[^.]*$/,"")+"."+type,{type:"image/"+type});
        awaitingPlan=detectedPlan;
        await accept([copy]);
      });
      button(actions,"Check file",()=>{if(!processing&&!request&&!picking&&at===selection){pending=false;showTool(log,{slug:"check-file",settings:{}});update();}});
    } else if (pending) {
      elem("p",fileCard,context.conflict ? "The file type doesn’t match its name. Check it first." :
        (context.attached?"I’ll leave your original alone.":"Want to prepare a file or ask about this format?"));
      const actions = elem("div",fileCard);
      actions.className = "pie-file-actions";
      button(actions,words[2],prepare);
      button(actions,words[3],chatOnly);
      if(context.attached&&!context.conflict)button(actions,"Suggest tools",()=>{
        if(request||processing||picking)return;
        input.value="Which tools fit these files?";form.requestSubmit();
      });

    }
  }
  function prepare() {
    if (context) browse();
  }
  function chatOnly() {
    if (processing || request || picking) return;
    pending = false;
    renderFile();
    highlightAction();
    ui.step?.();
    input.placeholder = words[4];
    if (!log.childElementCount) { const line = elem("p", log, "What would you like to know about this file?"); line.className = "pie-hint"; }
    input.focus();
  }
  function useContext(next, actual) {
    bridge?.clearPieContext?.();
    files = actual; context = next; pending = true;
    last = {}; turns = [];
    // Earlier tool buttons refer to the previous selection.
    cleanupFields?.(); cleanupFields=undefined; activePlan=undefined;
    excerpts = new WeakMap();
    previousMenu = previousPlan = detectedPlan = undefined;
    log.replaceChildren();
    outputUrls.forEach(URL.revokeObjectURL); outputUrls=[];
    renderFile();
    update();
    ui.step?.();
  }
  async function accept(list) {
    if (!list.length || disposed) return;
    if (processing) { update("Finish or stop the current task, then attach the new files."); return; }
    let issue;
    const followMode=!context?.attached&&last.topic==="compression"&&last.question;
    const pendingType=!context?.attached && last.pending ? last : undefined;
    const resume=awaitingPlan; awaitingPlan=undefined;
    const adding = resume?.slug === "merge-pdf" && files.length > 0 && context?.kind === "pdf";
    if (adding) list = [...files, ...list];
    invalidateRequest();
    const attempt = ++importId;
    let version = selection;
    picking = true;
    update();
    try {
      if (list.length > 40 || list.some(f => f.size > 80000000) || list.reduce((sum,f) => sum + f.size,0) > 160000000)
        throw new Error("Choose up to 40 files, 80 MB each and 160 MB total.");
      const next = await describeFiles(list,kindOf);
      if (attempt === importId && version === selection && !disposed) {
        if (adding && (next.kind !== "pdf" || next.conflict))
          throw new Error("Choose PDFs. Your earlier files are still here.");
        version = ++selection;
        if (adding) {
          bridge?.clearPieContext?.();
          turns = []; last = {}; files = list; context = next;
        } else useContext(next,list);
        if (next.detected && resume) {detectedPlan=resume;position(fileCard);}
        else if(resume&&allowed(resume)){pending=false;renderFile();showTool(log,resume);}
        else if(!resume && pendingType && ["image","pdf"].includes(next.kind) && !next.conflict) {
          pending=false;renderFile();
          const picked=advise(next.kind,context,pendingType);
          if(picked.plan && allowed(picked.plan))showTool(log,picked.plan);
          else { pending=true;renderFile();position(fileCard); }
        } else if(!resume && followMode && !next.conflict) {
          pending=false;renderFile();
          present(followMode,advise(followMode,context));
        }
        else {
          if (resume) issue = "These files don’t fit that task. Choose a compatible tool.";
          position(fileCard);
        }
      }
    } catch (error) {
      if (attempt === importId && version === selection && !disposed) issue = error.message || "Could not read these files.";
    } finally {
      if (!disposed && attempt === importId && version === selection) {
        picking = false; update(issue);
      }
    }
  }
  async function pick() {
    if (request || processing || picking) return;
    const merging = awaitingPlan?.slug === "merge-pdf";
    if (!bridge?.pick) { picker.accept = merging ? "application/pdf,.pdf" : ""; picker.click(); return; }
    picking = true; update();
    try {
      const chosen = await chooseFiles(merging ? "pdf" : "any",true);
      if (disposed) return;
      if (chosen.files.length) await accept(chosen.files); else { awaitingPlan=undefined; update(); }
      if (chosen.warnings.length) update(chosen.warnings.join(" "));
    } catch { awaitingPlan=undefined; if (!disposed) update("Could not open the file picker."); }
    finally {
      picking = false;
      if (!disposed) { send.disabled = attach.disabled = Boolean(request || processing); }
    }
  }
  picker.oncancel=()=>{awaitingPlan=undefined;};
  picker.onchange = () => { const list = Array.from(picker.files); picker.value = ""; void accept(list); };
  function remember(question,answer) {
    turns=[...turns,{question,answer:answer.slice(0,650)}].slice(-3);
  }
  function closeDraft() {
    cleanupFields?.(); cleanupFields=undefined;
    previousMenu=previousPlan=activePlan=awaitingPlan=undefined;
    log.querySelectorAll(".pie-poll").forEach(n=>n.remove());
  }
  function present(question,local) {
    if(local.dismiss)closeDraft();
    const {item,reply}=newBubble(question,local.text);
    const options=local.choices?.filter(o=>allowed(o.plan)).slice(0,4);
    last={...local,choices:options};
    if(local.draft && allowed(local.plan)) {
      showTool(item,local.plan);
      position(item);
    } else if(options?.length){
      const choices=elem("div",item);
      choices.className="pie-choices pie-advice";
      const version=selection;
      for(const option of options)button(choices,option.label,()=>{
        if(disposed||version!==selection||processing||request||picking||!allowed(option.plan))return;
        showTool(item,option.plan);update();
      });
    } else if (local.draft && !allowed(local.plan) || (local.choices?.length && !options?.length && !local.topic)) {
      closeDraft();last={};
      reply.textContent="That task doesn’t fit the selected files. Choose a compatible task or attach a different file.";
      offerTools(item,actionChoices(tools.filter(allowed),context,question).slice(0,3),true);
      position(item);
    }
    remember(question,reply.textContent);
    pet.react("happy");
    update();
  }
  function finish(replyText, error) {
    if (!request) return;
    clearTimeout(timer);
    const {item,reply,question,local} = request;
    request = undefined;
    if(local.poll){
      const ids=local.poll.map(t=>t.slug);
      const picks=replyText && parsePoll(replyText,ids);
      const best=replyText && parseAction(replyText,ids);
      const ordered=picks||[...new Set([best?.slug,...ids].filter(Boolean))].slice(0,3);
      reply.textContent="Choose a task to review its settings.";
      offerTools(item,ordered.map(id=>local.poll.find(t=>t.slug===id)),true);
      position(item);
      update();return;
    }
    // Only file recommendations can open a tool. Generated prose and file
    // contents never authorize an edit or enter history as an unchecked reply.
    let answer = checkedReply(replyText,question,turns);
    if(local.reading && answer && !supportedNumbers(answer,local.passage)) answer="";
    if(error && !local.passage) {
      reply.textContent=error;
      if(!input.value)input.value=question;
      pet.react("sad");
    } else {
      answer ||= modelFallback(local,context);
      reply.textContent=answer;
      remember(question,answer);
      last={model:true,reading:local.reading};
      pet.react("happy");
    }
    position(item);update();
  }
  async function submit(event) {
    event.preventDefault();
    const question = input.value.trim();
    if (!question || request || processing || picking) return;
    input.blur();
    input.value = "";
    const type = mentionedType(question);
    if (type && !context?.attached && !last.pending && !last.choices?.length && !activePlan) {
      selection++; useContext(type,[]);return;
    }
    if (pending && /^(?:no|just chat|chat|something else)[.!]?$/i.test(question)) { chatOnly(); return; }
    pending = false;
    renderFile();
    const poll=toolSuggestions(tools.filter(allowed),context,question);
    const local=poll?.length ? {poll,model:true} : advise(question,context,last,activePlan);
    if (!local.model) {present(question,local);return;}
    const content=local.reading;
    const id = crypto.randomUUID();
    const bubble = newBubble(question,"");
    const reading=new AbortController();
    request = {...bubble,id,question,local,reading};
    update();
    try {
      const candidates=actionChoices(tools.filter(t=>allowed(t)),context,question).map(t=>t.slug);
      let facts = chatFacts(question,local,context,candidates,settingsLabel(local.plan));
      if(content){
        const {evidence}=await import("./document-tools.js");
        const parts=[];
        for(const [i,file] of files.slice(0,2).entries()){
          reading.signal.throwIfAborted();
          const excerpt=await evidence(file,question,reading.signal,files.length>1?176:370,excerpts);
          parts.push((files.length>1?"File "+(i+1)+" · ":"")+excerpt);
        }
        if(request?.id!==id)return;
        local.passage=parts.map(p=>p.split("\n")[0]).join("\n");
        facts="FILE_EXCERPT "+parts.join("\n");
        const source=elem("details",bubble.item);source.className="pie-source";
        elem("summary",source,files.length>2?"Source text · first two files":"Source text");
        elem("p",source,parts.join("\n\n"));

      }
      timer = setTimeout(() => cancel("That took too long. Try a shorter question."),125000);
      bridge.askLocalPie(id,question,facts,JSON.stringify(turns));
    } catch(e) { if(request?.id===id)finish(null,e.message||"Pie couldn’t start this answer. Try again."); }
  }
  function localEvent(event) {
    const {id,type,text} = event.detail;
    if (!request || id !== request.id) return;
    if (type === "partial") {
      if (request.local.reading || request.local.poll) return;
      const copy = checkedReply(visibleReply(text),request.question,turns,true);
      if (!copy || request.local.poll) return;
      if (!request.streaming) { request.streaming=true; ui.waiting?.(null); }
      request.reply.textContent = copy;
      position();
    }
    if (type === "done") finish(text);
    if (type === "error") finish(null,text || "Pie couldn’t finish this answer.");
  }
  const background = () => { if (document.hidden && request) cancel("Response stopped."); };
  window.addEventListener("pie-pack",localEvent);
  document.addEventListener("visibilitychange",background);
  form.onsubmit = submit;
  renderFile(); update();
  function dispose() {
    disposed = true;
    invalidateRequest();
    bridge?.clearPieContext?.();
    processing?.abort();
    outputUrls.forEach(URL.revokeObjectURL);
    cleanupFields?.(); pet.dispose();
    document.removeEventListener("visibilitychange",background);
    cancelAnimationFrame(frame);
    window.removeEventListener("pie-pack",localEvent);
    root.replaceChildren();
  }
  return {
    accept, dispose, reset, setLanguage, back, browse,
    pet() { pet.react("pet"); },
    suggest(slug) {
      if (picking || request || processing || !allowed({slug})) return;
      const plan = {slug, settings:{}};
      last = {plan};
      showTool(log,plan);
      update();
    },
    suspendView() { savedScroll = scroller.scrollTop; },
    reveal() {
      scroller.scrollTop = savedScroll;
      if (scrollToEnd) { scrollToEnd = false; position(); }
    }
  };
}
