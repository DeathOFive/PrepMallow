// SPDX-License-Identifier: GPL-3.0-only
import { useLayoutEffect, useRef } from "react";

const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const running = new Set<Animation>();
const surfaces = new WeakMap<Element, Animation>();
let routeTransition: ViewTransition | undefined;
let routeVersion = 0;

export function stopRouteMotion() {
  routeTransition?.skipTransition();
}

reduce.addEventListener("change", () => {
  if (!reduce.matches) return;
  stopRouteMotion();
  for (const animation of running) animation.cancel();
});

function play(node: Element, id: string, frames: Keyframe[]) {
  if (reduce.matches || !node.isConnected || !node.animate) return;
  surfaces.get(node)?.cancel();
  const style = getComputedStyle(document.documentElement);
  const animation = node.animate(frames, {
    id,
    duration: Number(style.getPropertyValue("--pm-ms")) || 300,
    easing: style.getPropertyValue("--pm-ease").trim() || "ease-in-out"
  });
  surfaces.set(node, animation);
  running.add(animation);
  const clear = () => {
    running.delete(animation);
    if (surfaces.get(node) === animation) surfaces.delete(node);
  };
  animation.finished.then(clear, clear);
  return animation;
}

// For panes, animate only the changing content. Headers, controls and drafts stay live.
export function slide(node: Element | null, back: boolean, kind: string) {
  if (!node) return;
  const distance = kind === "route" ? "20%" : "48px";
  play(node, "pm-" + kind + (back ? "-back" : "-forward"), [
    { transform: "translate3d(" + (back ? "-" : "") + distance + ",0,0)", opacity: .12 },
    { transform: "translate3d(0,0,0)", opacity: 1 }
  ]);
}

// The browser snapshots only the viewport. Never clone forms or mount a second workspace.
export function changeRoute(back: boolean, commit: () => void) {
  const revision = ++routeVersion;
  const html = document.documentElement;
  stopRouteMotion();
  const update = () => { if (revision === routeVersion) commit(); };
  const fallback = () => {
    update();
    if (revision === routeVersion) slide(document.getElementById("main"), back, "route");
  };
  if (reduce.matches || document.hidden) { update(); return; }
  if (!document.startViewTransition || document.querySelector("dialog[open],#mallow-launch")) {
    fallback();
    return;
  }
  html.dataset.routeMotion = back ? "back" : "forward";
  let transition: ViewTransition;
  try {
    transition = document.startViewTransition(update);
  } catch {
    delete html.dataset.routeMotion;
    fallback();
    return;
  }
  routeTransition = transition;
  transition.ready.catch(() => {
    if (revision === routeVersion && !document.querySelector("dialog[open]"))
      slide(document.getElementById("main"), back, "route");
  });
  const clear = () => {
    if (routeTransition !== transition) return;
    routeTransition = undefined;
    delete html.dataset.routeMotion;
  };
  transition.finished.then(clear, clear);
}

// Native dialogs must remain in the top layer until the last frame of their exit.
export function closeWithMotion(dialog: HTMLDialogElement, close: () => void) {
  if (reduce.matches || document.hidden) { close(); return; }
  const start = getComputedStyle(dialog).transform;
  dialog.style.setProperty("--pm-exit-from", start);
  dialog.dataset.closing = "true";
  const exit = dialog.getAnimations?.().find(animation =>
    "animationName" in animation && typeof animation.animationName === "string" && ["pm-drawer-out","pm-preview-out"].includes(animation.animationName));
  let active = true;
  function clear() {
    delete dialog.dataset.closing;
    dialog.style.removeProperty("--pm-exit-from");
  }
  function finish() {
    if (!active) return;
    active = false;
    if (dialog.open && dialog.isConnected) close();
    clear();
  }
  if (exit) exit.finished.then(finish, finish);
  else finish();
  return () => {
    if (!active) return;
    active = false;
    clear();
  };
}

// Keep keyed items connected while their visual positions settle.
export function useReorder<T extends HTMLElement>(order: string) {
  const container = useRef<T>(null);
  const last = useRef(new Map<Element, number[]>());
  useLayoutEffect(() => {
    const current = new Map<Element, number[]>();
    const node = container.current;
    if (node && !reduce.matches) {
      const items = Array.from(node.children) as HTMLElement[];
      for (const child of items) current.set(child, [child.offsetLeft, child.offsetTop]);
      for (const [child, [left, top]] of current) {
        const prior = last.current.get(child);
        if (!prior) continue;
        const x = prior[0] - left, y = prior[1] - top;
        if (x || y) play(child, "pm-reorder", [
          { transform: "translate3d(" + x + "px," + y + "px,0)" },
          { transform: "translate3d(0,0,0)" }
        ]);
      }
    }
    last.current = current;
  }, [order]);
  return container;
}

export function tapFeedback(event: MouseEvent) {
  if (reduce.matches || !(event.target instanceof Element)) return;
  const button = event.target.closest("button:enabled,summary,input[type=checkbox]:enabled,input[type=radio]:enabled");
  if (!button || button.closest("[data-closing]")) return;
  play(button, "pm-press", [
    { scale:"1" }, { scale:button.clientWidth > 180 ? ".982" : ".94", offset:.32 }, { scale:"1" }
  ]);
}
