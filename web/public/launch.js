// SPDX-License-Identifier: GPL-3.0-only
// One launch per fresh activity. Restores, shares and navigation go straight to work.
(()=>{
  const native=window.PrepMallowAndroid;
  if(location.hash || document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches ||
     (native ? !native.takeIntro?.() : performance.getEntriesByType("navigation")[0]?.type!=="navigate"))return;
  const scene=document.createElement("div");
  scene.id="mallow-launch";
  scene.setAttribute("aria-hidden","true");
  scene.innerHTML=`<div class="ml-sky"></div><div class="ml-stage">
    <div class="ml-paper ml-left"><svg viewBox="0 0 48 48"><circle cx="15" cy="14" r="4"/><path d="M5 37l12-12 7 6 10-13 10 15"/></svg></div>
    <div class="ml-paper ml-right"><svg viewBox="0 0 48 48"><path d="M8 13h32M8 24h32M8 35h19"/></svg></div>
    <svg class="ml-tile" viewBox="0 0 300 300">
      <rect width="300" height="300" rx="78" fill="#292139"/>
      <g class="ml-mallow">
        <path fill="#d8f696" d="M72 170v-25C72 95 128 68 167 102C200 76 251 102 251 146v24c0 32-22 52-53 52h-73c-31 0-53-20-53-52Z"/>
        <g class="ml-face" fill="none" stroke="#292139" stroke-width="10" stroke-linecap="round">
          <g class="ml-eyes"><path d="M112 163q12-17 26 0M183 163q12-17 25 0"/></g>
          <path d="M154 185q9 7 17-1"/>
        </g>
      </g>
      <path class="ml-plus" d="M203 55v27m-14-14h28" fill="none" stroke="#e3d5fa" stroke-width="10" stroke-linecap="round"/>
    </svg>
    <div class="ml-type"><span>Prep</span><span>Mallow</span></div>
    <i></i><i></i><i></i>
  </div>`;
  document.body.append(scene);
  document.documentElement.classList.add("ml-starting");
  let watcher;
  const remove=()=>{
    watcher?.disconnect();
    document.documentElement.classList.remove("ml-starting");
    scene.remove();scene.removeEventListener("click",remove);
    document.removeEventListener("keydown",remove,true);document.removeEventListener("visibilitychange",remove);
    window.removeEventListener("hashchange",remove);
  };
  scene.addEventListener("click",remove);
  document.addEventListener("keydown",remove,true);
  document.addEventListener("visibilitychange",remove);
  window.addEventListener("hashchange",remove);
  setTimeout(remove,3400);
  try{
    const run=(selector,frames,duration,delay=0,easing="cubic-bezier(.22,.72,.26,1)")=>
      scene.querySelector(selector).animate(frames,{duration,delay,easing,fill:"both"});
    const move=(transform,opacity=1)=>({transform,opacity});
    run(".ml-mallow",[move("scale(.83,1.15) translateY(-23px)"),move("scale(1.13,.84) translateY(9px)"),move("scale(.95,1.06)"),move("scale(1)")],610,0,"ease-in-out");
    run(".ml-face",[move("translate(0,0)"),move("translate(-8px,-2px)"),move("translate(-7px,1px)"),move("translate(9px,-3px)"),move("translate(8px,-4px)"),move("translate(0,0)")],1450,185,"ease-in-out");
    run(".ml-plus",[move("rotate(0)"),move("rotate(65deg) scale(1.25)"),move("rotate(90deg)")],520,1310,"ease-in-out").effect.updateTiming({fill:"forwards"});
    run(".ml-eyes",[move("scaleY(1)"),move("scaleY(.14)"),move("scaleY(1)")],155,1610,"ease-in-out").effect.updateTiming({fill:"forwards"});
    run(".ml-eyes",[move("scaleY(1)"),move("scaleY(.12)"),move("scaleY(1)")],175,780,"ease-in-out");
    run(".ml-plus",[move("scale(0) rotate(-150deg)",0),move("scale(1.3) rotate(12deg)"),move("scale(1)")],620,330);
    for(const [side,k] of [[".ml-left",-1],[".ml-right",1]]){
      run(side,[move("scale(.6)",0),move("translate("+k*80+"px,-23px) rotate("+k*24+"deg)"),move("translate("+k*72+"px,-16px) rotate("+k*19+"deg)"),move("translate("+k*70+"px,-15px) rotate("+k*17+"deg)"),move("scale(.68)",0)],1930,100,"cubic-bezier(.37,.05,.65,1)");
    }
    for(let i=1;i<=3;i++)run("i:nth-of-type("+i+")",[move("scale(0) rotate(-45deg)",0),move("scale(1.2)"),move("scale(.85)"),move("scale(0) rotate(95deg)",0)],1080,280+i*145,"ease");
    for(const [i,sel] of [".ml-type span:first-child",".ml-type span:last-child"].entries())
      run(sel,[move("translateY(22px)",0),move("translateY(0)")],480,410+110*i);
    run(".ml-type",[move("scale(1)"),move("scale(.95) translateY(10px)",0)],320,1860);
    run(".ml-sky",[{opacity:1},{opacity:0}],525,2060,"ease-in-out");
    const tile=scene.querySelector(".ml-tile");
    const rect=tile.getBoundingClientRect();
    const path=()=>{
      const target=document.querySelector(".app-wordmark img")?.getBoundingClientRect();
      const dx=(target?target.left+target.width/2:40)-rect.left-rect.width/2;
      const dy=(target?target.top+target.height/2:38)-rect.top-rect.height/2;
      return [move("translate(0,0)"),move("translate("+dx+"px,"+dy+"px) scale("+(32/rect.width)+")")];
    };
    const end=run(".ml-tile",path(),580,2020,"cubic-bezier(.62,.01,.18,1)");
    watcher=new MutationObserver(()=>{
      if(document.querySelector(".app-wordmark img")){
        watcher.disconnect();requestAnimationFrame(()=>end.effect?.setKeyframes(path()));
      }
    });
    watcher.observe(document.getElementById("prepmallow-app"),{childList:true,subtree:true});
    end.onfinish=remove;
  }catch{remove()}
})();
