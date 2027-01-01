// SPDX-License-Identifier: GPL-3.0-only
import { waitCaption } from "./pie-wait.js";

export function startWithPie(root, bridge, openWorkspace) {
  // Interactive Web Preview parity: when running outside the native Android wrapper,
  // open the local workspace immediately with client-side tools and grounded PIE rules.
  if (!bridge) {
    root.replaceChildren();
    openWorkspace();
    return;
  }

  const page = document.createElement("main");
  page.className = "pie-setup";
  page.innerHTML = `<section aria-labelledby="setup-title"><img src="pie.png" alt="" width="106" height="106">
    <h1 id="setup-title">Set up PIE</h1>
    <p class="setup-copy">Download once to prepare files and chat offline.</p>
    <progress aria-label="Model installation" max="145"></progress>
    <p role="status" aria-live="polite"></p>
    <button class="button button-dark setup-download" type="button">Download PIE · 145 MB</button>
    <button class="link-button setup-skip" type="button" hidden>Continue with local tools</button></section>`;
  const button = page.querySelector(".setup-download");
  const skipButton = page.querySelector(".setup-skip");
  const progress = page.querySelector("progress");
  const status = page.querySelector('[role="status"]');
  const intro = page.querySelector(".setup-copy");
  const heading = page.querySelector("h1");
  let timer, step = 0, entered = false;

  function launchWorkspace() {
    if (entered) return;
    entered = true;
    clearInterval(timer);
    window.removeEventListener("pie-pack", changed);
    document.removeEventListener("visibilitychange", refresh);
    root.replaceChildren();
    openWorkspace();
  }

  function render(detail) {
    if (entered) return;
    const state = bridge?.piePackState?.() || "unsupported";
    if (state === "ready") {
      launchWorkspace();
      return;
    }
    if (!page.isConnected) root.replaceChildren(page);
    progress.hidden = state !== "busy" && state !== "checking";
    const loading = !progress.hidden;
    page.dataset.loading = String(loading);
    heading.textContent = loading ? (state === "checking" ? "Opening PIE" : "Getting PIE ready") : "Set up PIE";
    if (loading && !timer) {
      intro.textContent = waitCaption("setup", step);
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
        timer = setInterval(() => { intro.textContent = waitCaption("setup", ++step); }, 3600);
      }
    }
    if (!loading) {
      clearInterval(timer);
      timer = undefined;
      intro.textContent = "Download once to prepare files and chat offline.";
    }
    const note = detail || bridge?.piePackMessage?.() || "";
    const mb = /^(\d+) \/ 145 MB$/.exec(note);
    if (mb) progress.value = Number(mb[1]);
    else progress.removeAttribute("value");
    button.hidden = state !== "missing" && state !== "error";
    button.textContent = state === "error" ? "Try again" : "Download PIE · 145 MB";
    skipButton.hidden = state === "checking" || state === "busy";
    status.textContent = {
      unsupported: "This device uses local rule-grounded PIE without the ARM64 chat pack.",
      missing: "You’ll need 180 MB of free space for the optional chat model.",
      checking: "",
      busy: mb ? note : "",
      error: note || "Setup was interrupted. You can try again."
    }[state] || "";
    status.hidden = !status.textContent;
  }

  function changed(event) {
    if (["state", "download"].includes(event.detail?.type)) render(event.detail.text);
  }
  const refresh = () => { if (!document.hidden) render(); };
  button.onclick = () => {
    bridge.installPiePack();
    render();
  };
  skipButton.onclick = () => launchWorkspace();
  window.addEventListener("pie-pack", changed);
  document.addEventListener("visibilitychange", refresh);

  Promise.resolve(bridge.init?.()).then(() => render(), () => render());
}
