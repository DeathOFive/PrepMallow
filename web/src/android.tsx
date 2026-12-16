/* Copyright (C) 2026 Saaim Sohail
 * SPDX-License-Identifier: GPL-3.0-only
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { changeRoute, slide, tapFeedback } from "./lib/motion";
import { createRoot } from "react-dom/client";
import { Archive, ArrowLeftRight, Maximize, Minimize2, ScanText, Eraser, Crop, LayoutGrid, Layers, Files, Scissors, FileOutput, BadgeCheck, SlidersHorizontal, ArrowLeft, Bookmark, ChevronRight, FileCheck, FileImage, FilePlus, FileText, FolderOpen, ImageIcon, Search, ShieldCheck, X } from "lucide-react";
import { PiePanel } from "./components/pie-panel";
import type { Settings } from "./lib/settings";
import "./app/pie.css";
import { Workbench } from "./components/workbench";
import { RoutingContext } from "./router";
import { android, chooseFiles, watchSharedFiles, type Selection } from "./android-bridge";
import { relatedTools, toolBySlug, tools, type Group, type Tool } from "./lib/catalog";
import { startWithPie } from "./lib/pie-setup";
import { localGet, localSet } from "./lib/file-utils";
import "./fonts.css";
import "./app/globals.css";
import "./app/workspace.css";
import "./app/android.css";
import "./app/glass.css";
import "./app/interface.css";
import "./app/android-motion.css";

const filters = ["All tools", "Images", "PDF", "Documents", "File utilities", "Saved"] as const;
type Filter = typeof filters[number];
const groupIcons = { Documents: FilePlus, Images: ImageIcon, PDF: FileText, "File utilities": Archive };
const rowIcons: Record<string, typeof ImageIcon> = {
  "compress-image": Minimize2, "resize-image": Maximize, "convert-image": ArrowLeftRight,
  "remove-image-metadata": Eraser, "crop-image": Crop, "image-ocr": ScanText, "image-collage": LayoutGrid,
  "smart-prep": SlidersHorizontal, "photo-workflow": Layers, "images-to-pdf": FileImage,
  "merge-pdf": Files, "split-pdf": Scissors, "extract-pdf-text": ScanText, "pdf-to-images": FileOutput,
  "compress-pdf": Minimize2, "verify-download": BadgeCheck, "organize-pdf": LayoutGrid
};
const quickTools = ["smart-prep", "photo-workflow", "images-to-pdf", "verify-download"];
const quickIcons = { "smart-prep": SlidersHorizontal, "photo-workflow": Layers, "images-to-pdf": FileImage, "verify-download": ShieldCheck };

function navigate(href: string) {
  const next = "#" + (href.replace(/\/+$/, "") || "/");
  if (location.hash !== next) location.hash = next;
}

function initialRoute() {
  return location.hash.slice(1) || "/";
}

function storedFavorites(): string[] {
  try {
    const saved = JSON.parse(localGet("favorite-tools") || "[]");
    return Array.isArray(saved) ? saved.filter(slug => typeof slug === "string" && toolBySlug(slug)) : [];
  } catch { return []; }
}

function ToolRow({ tool, saved }: { tool: Tool; saved: boolean }) {
  const Icon = rowIcons[tool.slug] || groupIcons[tool.group];
  return <button className="app-tool-row" type="button" onClick={() => navigate("/tools/" + tool.slug)}>
    <span className={"app-tool-icon " + (tool.group === "Images" ? "image" : tool.group === "PDF" ? "pdf" : tool.group === "Documents" ? "doc" : "file")}><Icon size={19} strokeWidth={1.8} /></span>
    <span className="app-tool-copy"><strong>{tool.title}</strong><small>{tool.short}</small></span>
    {saved && <Bookmark className="app-row-bookmark" size={15} fill="currentColor" aria-label="Saved" />}
    <ChevronRight className="app-row-chevron" size={19} />
  </button>;
}

function Home({ favorites, importFiles }: { favorites: string[]; importFiles: (selection: Selection) => void }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("All tools");
  const [picking, setPicking] = useState(false);
  const search = query.trim().toLowerCase();
  const matches = tools.filter(tool => (filter === "All tools" || filter === tool.group ||
    (filter === "Saved" && favorites.includes(tool.slug))) &&
    (!search || search.split(/\s+/).every(word => [tool.title, tool.short, tool.group, tool.description].join(" ").toLowerCase().includes(word))));
  const groups = ["Images", "PDF", "Documents", "File utilities"] as Group[];

  const results = useRef<HTMLDivElement>(null);
  const previousFilter = useRef(filter);
  useLayoutEffect(() => {
    if (filter !== previousFilter.current)
      slide(results.current, filters.indexOf(filter) < filters.indexOf(previousFilter.current), "filter");
    previousFilter.current = filter;
  }, [filter]);

  const homePicker = useRef<HTMLInputElement>(null);
  async function openFiles() {
    if (!android) { homePicker.current?.click(); return; }
    setPicking(true);
    try { importFiles(await chooseFiles("any", true)); }
    finally { setPicking(false); }
  }

  return <div className="app-wrap app-home">
    <section className="app-intro" aria-label="Open files">
      <div>
        <h1>Your files,<br /> ready to go.</h1>
        <input type="file" multiple hidden ref={homePicker} onChange={e => { importFiles({ files: Array.from(e.target.files || []), warnings: [] }); e.target.value = ""; }} />
        <button className="app-open" type="button" disabled={picking} onClick={openFiles}>
          <FolderOpen size={17} /> {picking ? "Opening files…" : "Choose files"}
        </button>
      </div>
      <div className="app-intro-art" aria-hidden="true">
        <span className="app-art-sheet photo"><ImageIcon size={25} /></span>
        <span className="app-art-sheet document"><FileText size={30} /></span>
        <span className="app-art-sheet archive"><img src="icon.png" alt="" /></span>
      </div>
    </section>
    {!search && filter === "All tools" && <section className="app-quick" aria-labelledby="quick-title">
      <h2 id="quick-title">Quick tools</h2>
      <div className="app-quick-grid">{quickTools.map(slug => {
        const tool = toolBySlug(slug)!;
        const Icon = quickIcons[slug as keyof typeof quickIcons];
        return <button type="button" key={slug} className="app-quick-card" aria-label={tool.title} onClick={() => navigate("/tools/" + slug)}>
          <Icon size={22} /><strong>{["SmartPrep","Workflow","To PDF","Verify"][quickTools.indexOf(slug)]}</strong>
        </button>;
      })}</div>
    </section>}
    <div className="app-directory">
      <div className="app-search">
        <Search size={18} aria-hidden="true" />
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search tools" aria-label="Search tools" />
        {query && <button className="app-icon-button" type="button" onClick={() => setQuery("")} aria-label="Clear search"><X size={18} /></button>}
      </div>
      <button type="button" className="app-saved" aria-label="Saved tools" title="Saved tools"
        aria-pressed={filter === "Saved"} onClick={() => setFilter(filter === "Saved" ? "All tools" : "Saved")}>
        <Bookmark size={19} fill={filter === "Saved" ? "currentColor" : "none"} />
      </button>
    </div>
    <div className="app-filters" role="group" aria-label="Filter tools">
      {filters.filter(item => item !== "Saved").map(item => <button key={item} type="button"
        aria-label={item} aria-pressed={filter === item} onClick={() => setFilter(item)}>
        {item === "File utilities" ? "Files" : item === "All tools" ? "All" :
          item === "Documents" ? <><span className="full-label">Documents</span><span className="short-label">Docs</span></> : item}
      </button>)}
    </div>
    <div className="app-directory-results" ref={results}>
      {filter === "Saved" && <div className="saved-title"><Bookmark size={15} /> Saved tools</div>}
      {groups.map(group => {
        const list = matches.filter(tool => tool.group === group);
        return list.length > 0 && <section className="app-tool-group" key={group} aria-label={group}>
          <h2>{group}</h2>
          <div className="app-tool-list">{list.map(tool => <ToolRow key={tool.slug} tool={tool} saved={favorites.includes(tool.slug)} />)}</div>
        </section>;
      })}
      {matches.length === 0 && <p className="app-empty">{!search && filter === "Saved" ? "Tap the bookmark in any tool to save it here." : "No tools match your search."}</p>}
    </div>
  </div>;
}

function Privacy() {
  return <section className="app-wrap app-privacy">
    <span className="app-tool-icon image"><ShieldCheck size={24} /></span>
    <h1>File privacy</h1>
    <p>PIE works on your phone. Your files stay here unless you share them.</p>
    <h2>Choosing files</h2>
    <p>You choose what to open. Your originals stay unchanged.</p>
    <h2>Saving and sharing</h2>
    <p>Pick a folder to save a copy. Share sends a temporary copy to the app you choose.</p>
    <h2>On-device settings</h2>
    <p>Saved tools and preferences stay on this phone. Clear chat in PIE’s menu to start fresh.</p>
  </section>;
}

function WorkspaceApp() {
  const [expanded, setExpanded] = useState(false);
  const [activity, setActivity] = useState("idle");
  const [handoff, setHandoff] = useState(0);
  const [intent, setIntent] = useState<{ slug: string; settings: Partial<Settings> }>();
  const returnToPie = useRef<string | null>(null);
  const goBack = useCallback(() => {
    if (returnToPie.current === initialRoute()) {
      returnToPie.current = null;
      setExpanded(true);
    }
    navigate("/");
  }, []);
  const [route, setRoute] = useState(initialRoute);
  const [favorites, setFavorites] = useState(storedFavorites);
  const [warnings, setWarnings] = useState<string[]>([]);
  const tool = route.startsWith("/tools/") ? toolBySlug(route.slice(7)) : undefined;
  const privacy = route === "/privacy";

  const [incoming, setIncoming] = useState<File[] | null>(null);
  const consumed = useCallback(() => setIncoming(null), []);
  const importFiles = useCallback((selection: Selection) => {
    setIntent(undefined);
    setWarnings(selection.warnings);
    if (!selection.files.length) return;
    setIncoming(selection.files);
    setExpanded(true);
  }, []);

  useEffect(() => {
    // Tag history entries so Android Back between two tools also reverses the slide.
    let depth = history.state?.pmDepth ?? 0;
    history.replaceState({ ...history.state, pmDepth: depth }, "");
    const change = () => {
      const next = initialRoute();
      const index = history.state?.pmDepth ?? depth + 1;
      const back = next === "/" || index < depth;
      depth = index;
      history.replaceState({ ...history.state, pmDepth: index }, "");
      changeRoute(back, () => flushSync(() => {
        if (next !== returnToPie.current) returnToPie.current = null;
        setRoute(next);
        setIntent(current => next === "/tools/" + current?.slug ? current : undefined);
      }));
    };
    addEventListener("hashchange", change);
    document.addEventListener("click", tapFeedback, true);
    const unwatch = watchSharedFiles(importFiles);
    window.prepmallowHandleBack = () => {
      const dialog = document.querySelector("#pie-drawer[open]") || document.querySelector("dialog[open]");
      if (dialog) dialog.dispatchEvent(new Event("cancel", { bubbles: true, cancelable: true }));
      else if (initialRoute() === "/") return false;
      else if (returnToPie.current === initialRoute()) goBack();
      else if (history.length > 1) history.back();
      else navigate("/");
      return true;
    };
    android?.ready();
    return () => {
      removeEventListener("hashchange", change);
      document.removeEventListener("click", tapFeedback, true);
      unwatch();
    };
  }, [importFiles, goBack]);

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    document.title = tool ? tool.title + " · PrepMallow" : "PrepMallow";
  }, [route, tool]);

  function toggleFavorite(slug: string) {
    const next = favorites.includes(slug) ? favorites.filter(item => item !== slug) : [...favorites, slug];
    setFavorites(next);
    localSet("favorite-tools", JSON.stringify(next));
  }

  return <RoutingContext.Provider value={{ basePath: "", portfolioUrl: "", navigate }}>
    <div className="app-header-shelf"><header className="app-header">
      <div className="app-wrap app-header-inner">
        <div className="app-header-leading">
          {(tool || privacy) && <button className="app-icon-button" type="button" aria-label={returnToPie.current === route ? "Back to PIE" : "Back to tools"} onClick={goBack}><ArrowLeft size={23} /></button>}
          <button className="app-wordmark" type="button" onClick={() => navigate("/")} aria-label="PrepMallow home">
            <img src="icon.png" alt="" width="32" height="32" /><span>Prep<span>Mallow</span></span>
          </button>
        </div>
        <div className="app-access">
        {tool ? <button className={"app-icon-button app-bookmark" + (favorites.includes(tool.slug) ? " is-saved" : "")}
          aria-label={favorites.includes(tool.slug) ? "Remove from saved tools" : "Save tool"} aria-pressed={favorites.includes(tool.slug)}
          type="button" onClick={() => toggleFavorite(tool.slug)}><Bookmark size={21} fill={favorites.includes(tool.slug) ? "currentColor" : "none"} /></button>
          : !privacy && <button className="app-icon-button app-privacy-link" aria-label="File privacy" title="File privacy" type="button" onClick={() => navigate("/privacy")}><ShieldCheck size={20} /></button>}
        <button type="button" id="pie-opener" aria-label="Open PIE chat" className="pie-opener"
          aria-expanded={expanded} aria-controls="pie-drawer" aria-haspopup="dialog" data-activity={activity}
          onClick={() => setExpanded(true)}>
          <img src="pie.png" width="30" height="30" alt="" />
          <span>PIE</span>
          {activity !== "idle" && <i aria-hidden="true" />}
        </button>
        </div>
      </div>
    </header></div>
    <main id="main">
      {!!warnings.length && <div className="app-wrap app-import-warning notice notice-error" role="alert">
        <ul>{warnings.map((message, index) => <li key={index}>{message}</li>)}</ul>
        <button className="app-icon-button" type="button" aria-label="Dismiss file messages" onClick={() => setWarnings([])}><X size={17} /></button>
      </div>}
      {tool ? <div className="app-wrap app-tool-screen" key={tool.slug}>
        <div className="app-tool-intro">
          <h1>{tool.title}</h1>
          <p>{tool.short}</p>
        </div>
        <Workbench key={tool.slug + handoff} tool={tool} intent={intent?.slug === tool.slug ? intent.settings : undefined} />
        <section className="app-tool-group app-related" aria-label="Related tools">
          <h2>Related tools</h2>
          <div className="app-tool-list">{relatedTools(tool, tools).map(item => <ToolRow key={item.slug} tool={item} saved={favorites.includes(item.slug)} />)}</div>
        </section>
      </div> : privacy ? <Privacy /> : <Home favorites={favorites} importFiles={importFiles} />}
    </main>
    <PiePanel expanded={expanded} minimize={() => setExpanded(false)} onActivity={setActivity}
      incoming={incoming} consumed={consumed} open={plan => {
        setExpanded(false);
        returnToPie.current = "/tools/" + plan.slug;
        setIntent(plan);
        if (plan.slug === tool?.slug) { setHandoff(n => n + 1); window.scrollTo(0, 0); }
        navigate("/tools/" + plan.slug);
      }} />
  </RoutingContext.Provider>;
}

const element = document.getElementById("prepmallow-app")!;
element.dataset.assetRoot = new URL("./", document.baseURI).href;
startWithPie(element, android, () => createRoot(element).render(<WorkspaceApp />));
