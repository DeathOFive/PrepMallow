/* Copyright (C) 2026 Saaim Sohail
 * SPDX-License-Identifier: GPL-3.0-only
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { changeRoute, slide, tapFeedback } from "./lib/motion";
import { createRoot } from "react-dom/client";
import {
  Archive,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BadgeCheck,
  Bookmark,
  Camera,
  ChevronRight,
  CreditCard,
  Crop,
  Eraser,
  FileImage,
  FileOutput,
  FilePlus,
  Files,
  FileText,
  FolderOpen,
  ImageIcon,
  Layers,
  LayoutGrid,
  Lock,
  Maximize,
  Minimize2,
  PenTool,
  ScanText,
  Scissors,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { LiquidGlassSearchBar } from "./components/liquid-search";
import { WorkflowHub } from "./components/workflow-hub";
import type { Settings } from "./lib/settings";
import { Workbench } from "./components/workbench";
import { RoutingContext } from "./router";
import { android, chooseFiles, triggerHaptic, watchSharedFiles, type Selection } from "./android-bridge";
import { relatedTools, searchKeywords, toolBySlug, tools, type Group, type Tool } from "./lib/catalog";
import { searchCatalogWithIntents, type IntentMatch } from "./lib/intent-aliases";
import { startWithPie } from "./lib/pie-setup";
import { localGet, localSet } from "./lib/file-utils";
import "./fonts.css";
import "./app/globals.css";
import "./app/workspace.css";
import "./app/android.css";
import "./app/glass.css";
import "./app/interface.css";
import "./app/android-motion.css";
import "./app/ergonomics.css";

const filters = ["All tools", "Images", "PDF", "Documents", "File utilities", "Saved"] as const;
type Filter = typeof filters[number];
const groupIcons = { Documents: FilePlus, Images: ImageIcon, PDF: FileText, "File utilities": Archive };
const rowIcons: Record<string, typeof ImageIcon> = {
  "document-scanner": Camera,
  "id-card-scanner": CreditCard,
  "searchable-pdf": ScanText,
  "sign-stamp-pdf": PenTool,
  "pdf-lock": Lock,
  "compress-image": Minimize2,
  "resize-image": Maximize,
  "convert-image": ArrowLeftRight,
  "remove-image-metadata": Eraser,
  "crop-image": Crop,
  "image-ocr": ScanText,
  "image-collage": LayoutGrid,
  "smart-prep": SlidersHorizontal,
  "photo-workflow": Layers,
  "images-to-pdf": FileImage,
  "merge-pdf": Files,
  "split-pdf": Scissors,
  "extract-pdf-text": ScanText,
  "pdf-to-images": FileOutput,
  "compress-pdf": Minimize2,
  "verify-download": BadgeCheck,
  "organize-pdf": LayoutGrid,
};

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

function ToolRow({ tool, saved, onSelect }: { tool: Tool; saved: boolean; onSelect?: (slug: string) => void }) {
  const Icon = rowIcons[tool.slug] || groupIcons[tool.group];
  return (
    <button
      className="app-tool-row"
      type="button"
      onClick={() => (onSelect ? onSelect(tool.slug) : navigate("/tools/" + tool.slug))}
    >
      <span className={"app-tool-icon " + (tool.group === "Images" ? "image" : tool.group === "PDF" ? "pdf" : tool.group === "Documents" ? "doc" : "file")}>
        <Icon size={19} strokeWidth={1.8} />
      </span>
      <span className="app-tool-copy"><strong>{tool.title}</strong><small>{tool.short}</small></span>
      {saved && <Bookmark className="app-row-bookmark" size={15} fill="currentColor" aria-label="Saved" />}
      <ChevronRight className="app-row-chevron" size={19} />
    </button>
  );
}

function Home({
  favorites,
  importFiles,
}: {
  favorites: string[];
  importFiles: (selection: Selection) => void;
}) {
  const [filter, setFilter] = useState<Filter>("All tools");
  const [picking, setPicking] = useState(false);

  const matches = tools.filter(tool =>
    filter === "All tools" ||
    filter === tool.group ||
    (filter === "Saved" && favorites.includes(tool.slug))
  );
  const groups = ["Documents", "PDF", "Images", "File utilities"] as Group[];

  const results = useRef<HTMLDivElement>(null);
  const previousFilter = useRef(filter);
  useLayoutEffect(() => {
    if (filter !== previousFilter.current) {
      slide(results.current, filters.indexOf(filter) < filters.indexOf(previousFilter.current), "filter");
    }
    previousFilter.current = filter;
  }, [filter]);

  const homePicker = useRef<HTMLInputElement>(null);
  async function openFiles() {
    if (!android) { homePicker.current?.click(); return; }
    setPicking(true);
    try { importFiles(await chooseFiles("any", true)); }
    finally { setPicking(false); }
  }

  return (
    <div className="app-wrap app-home">
      <section className="app-intro" aria-label="Open files">
        <div>
          <h1>Your files,<br /> ready to go.</h1>
          <input
            type="file"
            multiple
            hidden
            ref={homePicker}
            onChange={e => {
              importFiles({ files: Array.from(e.target.files || []), warnings: [] });
              e.target.value = "";
            }}
          />
          <div className="pm-hero-buttons">
            <button className="app-open" type="button" disabled={picking} onClick={openFiles}>
              <FolderOpen size={17} /> {picking ? "Opening…" : "Choose files"}
            </button>
            <button className="pm-scan-hero-btn" type="button" onClick={() => navigate("/tools/document-scanner")}>
              <Camera size={17} /> Scan doc
            </button>
          </div>
        </div>
        <div className="app-intro-art" aria-hidden="true">
          <span className="app-art-sheet photo"><ImageIcon size={25} /></span>
          <span className="app-art-sheet document"><FileText size={30} /></span>
          <span className="app-art-sheet archive"><img src="icon.png" alt="" /></span>
        </div>
      </section>

      {filter === "All tools" && (
        <section className="app-quick" aria-labelledby="quick-title">
          <h2 id="quick-title">Quick tools</h2>
          <div className="app-quick-grid">
            <button type="button" className="app-quick-card" aria-label="Smart document scanner" onClick={() => navigate("/tools/document-scanner")}>
              <Camera size={22} /><strong>Scan Doc</strong>
            </button>
            <button type="button" className="app-quick-card" aria-label="ID card & passport scanner" onClick={() => navigate("/tools/id-card-scanner")}>
              <CreditCard size={22} /><strong>ID / CNIC</strong>
            </button>
            <button type="button" className="app-quick-card" aria-label="SmartPrep" onClick={() => navigate("/tools/smart-prep")}>
              <SlidersHorizontal size={22} /><strong>SmartPrep</strong>
            </button>
            <button type="button" className="app-quick-card" aria-label="Unified Workflow Hub" onClick={() => navigate("/workflows")}>
              <Layers size={22} /><strong>Workflows</strong>
            </button>
          </div>
        </section>
      )}

      <div className="app-filters" role="group" aria-label="Filter tools">
        {filters.map(item => (
          <button
            key={item}
            type="button"
            aria-label={item}
            aria-pressed={filter === item}
            onClick={() => setFilter(item)}
          >
            {item === "File utilities" ? "Files" : item === "All tools" ? "All" :
              item === "Documents" ? <><span className="full-label">Documents</span><span className="short-label">Docs</span></> : item}
          </button>
        ))}
      </div>

      <div className="app-directory-results" ref={results}>
        {filter === "Saved" && <div className="saved-title"><Bookmark size={15} /> Saved tools</div>}
        {groups.map(group => {
          const list = matches.filter(tool => tool.group === group);
          return list.length > 0 && (
            <section className="app-tool-group" key={group} aria-label={group}>
              <h2>{group}</h2>
              <div className="app-tool-list">
                {list.map(tool => <ToolRow key={tool.slug} tool={tool} saved={favorites.includes(tool.slug)} />)}
              </div>
            </section>
          );
        })}
        {matches.length === 0 && (
          <p className="app-empty">
            {filter === "Saved"
              ? "Tap the bookmark in any tool to save it here."
              : "No tools in this category."}
          </p>
        )}
      </div>
    </div>
  );
}

function Privacy() {
  return (
    <section className="app-wrap app-privacy">
      <span className="app-tool-icon image"><ShieldCheck size={24} /></span>
      <h1>File privacy</h1>
      <p>PIE and all 65+ document, scan, PDF, and image tools run 100% on your device. Your files never touch external servers.</p>
      <h2>Choosing &amp; scanning files</h2>
      <p>You choose what to open or scan. On Android, document scanning uses Play Services ML Kit without granting PrepMallow direct camera access. Your originals stay unchanged.</p>
      <h2>Saving and sharing</h2>
      <p>Saved files are persisted to Scoped Storage (Downloads/PrepMallow or Pictures/PrepMallow) so they stay safe even if you uninstall the app. Share sends a copy only to the app you pick.</p>
      <h2>On-device settings &amp; workflows</h2>
      <p>Saved tools, remembered presets, and multi-step workflow recipes stay in local device storage.</p>
    </section>
  );
}

function WorkspaceApp() {
  const goBack = useCallback(() => navigate("/"), []);

  const [route, setRoute] = useState(initialRoute);
  const [favorites, setFavorites] = useState(storedFavorites);
  const [warnings, setWarnings] = useState<string[]>([]);
  const tool = route.startsWith("/tools/") ? toolBySlug(route.slice(7)) : undefined;
  const privacy = route === "/privacy";
  const workflows = route === "/workflows";

  const [handoff, setHandoff] = useState(0);
  const [intent, setIntent] = useState<{ slug: string; settings: Partial<Settings> }>();
  const [sharedFiles, setSharedFiles] = useState<File[] | null>(null);

  const importFiles = useCallback((selection: Selection) => {
    setIntent(undefined);
    setWarnings(selection.warnings);
    if (!selection.files.length) return;
    setSharedFiles(selection.files);
    const allPdf = selection.files.every(f => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
    const targetSlug = allPdf ? (selection.files.length > 1 ? "merge-pdf" : "compress-pdf") : "smart-prep";
    navigate("/tools/" + targetSlug);
  }, []);

  const openWithPreset = useCallback((slug: string, settings: Partial<Settings> = {}) => {
    setIntent({ slug, settings });
    if (slug === tool?.slug) {
      setHandoff(n => n + 1);
      window.scrollTo(0, 0);
    }
    navigate("/tools/" + slug);
  }, [tool?.slug]);

  function focusCommandBar() {
    triggerHaptic("tick");
    window.dispatchEvent(new CustomEvent("pm-open-floating-search"));
  }

  useEffect(() => {
    let depth = history.state?.pmDepth ?? 0;
    history.replaceState({ ...history.state, pmDepth: depth }, "");
    const change = () => {
      const next = initialRoute();
      const index = history.state?.pmDepth ?? depth + 1;
      const back = next === "/" || index < depth;
      depth = index;
      history.replaceState({ ...history.state, pmDepth: index }, "");
      changeRoute(back, () => flushSync(() => {
        setRoute(next);
        setIntent(current => (next === "/tools/" + current?.slug ? current : undefined));
      }));
    };
    addEventListener("hashchange", change);
    const onTap = (event: MouseEvent) => {
      tapFeedback(event);
      if (event.target instanceof Element && event.target.closest("button:enabled,summary")) {
        triggerHaptic("tick");
      }
    };
    document.addEventListener("click", onTap, true);
    const unwatch = watchSharedFiles(importFiles);

    window.prepmallowHandleBack = () => {
      const dialog = document.querySelector("dialog[open]");
      if (dialog) {
        dialog.dispatchEvent(new Event("cancel", { bubbles: true, cancelable: true }));
        return true;
      }
      const openSearch = document.querySelector('[data-floating-search-open="true"]');
      if (openSearch) {
        window.dispatchEvent(new CustomEvent("pm-dismiss-floating-search", { cancelable: true }));
        return true;
      }
      if (initialRoute() === "/") return false;
      if (history.length > 1) history.back();
      else navigate("/");
      return true;
    };

    android?.ready();
    return () => {
      removeEventListener("hashchange", change);
      document.removeEventListener("click", onTap, true);
      unwatch();
    };
  }, [importFiles, goBack]);

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    document.title = tool
      ? tool.title + " · PrepMallow"
      : workflows
        ? "Workflow Hub · PrepMallow"
        : "PrepMallow";
  }, [route, tool, workflows]);

  function toggleFavorite(slug: string) {
    const next = favorites.includes(slug) ? favorites.filter(item => item !== slug) : [...favorites, slug];
    setFavorites(next);
    localSet("favorite-tools", JSON.stringify(next));
  }

  return (
    <RoutingContext.Provider value={{ basePath: "", portfolioUrl: "", navigate }}>
      <div className="app-header-shelf">
        <header className="app-header">
          <div className="app-wrap app-header-inner">
            <div className="app-header-leading">
              {(tool || privacy || workflows) && (
                <button
                  className="app-icon-button"
                  type="button"
                  aria-label="Back to tools"
                  onClick={goBack}
                >
                  <ArrowLeft size={23} />
                </button>
              )}
              <button className="app-wordmark" type="button" onClick={() => navigate("/")} aria-label="PrepMallow home">
                <img src="icon.png" alt="" width="32" height="32" />
                <span>Prep<span>Mallow</span></span>
              </button>
            </div>
            <div className="app-access">
              {!workflows && (
                <button
                  className="app-icon-button pm-header-wf"
                  aria-label="Workflow Hub"
                  title="Workflow Hub"
                  type="button"
                  onClick={() => navigate("/workflows")}
                >
                  <Layers size={20} />
                </button>
              )}
              {tool ? (
                <button
                  className={"app-icon-button app-bookmark" + (favorites.includes(tool.slug) ? " is-saved" : "")}
                  aria-label={favorites.includes(tool.slug) ? "Remove from saved tools" : "Save tool"}
                  aria-pressed={favorites.includes(tool.slug)}
                  type="button"
                  onClick={() => toggleFavorite(tool.slug)}
                >
                  <Bookmark size={21} fill={favorites.includes(tool.slug) ? "currentColor" : "none"} />
                </button>
              ) : (
                !privacy && (
                  <button
                    className="app-icon-button app-privacy-link"
                    aria-label="File privacy"
                    title="File privacy"
                    type="button"
                    onClick={() => navigate("/privacy")}
                  >
                    <ShieldCheck size={20} />
                  </button>
                )
              )}
              <button
                type="button"
                id="pie-engine-pill"
                aria-label="PIE Local Processing Engine — Quick Command"
                className="pie-opener"
                onClick={focusCommandBar}
              >
                <img className="pm-mascot-anim" src="pie.png" width="28" height="28" alt="" />
                <span>PIE</span>
                <i aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>
      </div>

      <main id="main">
        <div className="pm-route-stage" key={route}>
          {!!warnings.length && (
            <div className="app-wrap app-import-warning notice notice-error" role="alert">
              <ul>{warnings.map((message, index) => <li key={index}>{message}</li>)}</ul>
              <button className="app-icon-button" type="button" aria-label="Dismiss file messages" onClick={() => setWarnings([])}>
                <X size={17} />
              </button>
            </div>
          )}

          {tool ? (
            <div className="app-wrap app-tool-screen">
              <div className="app-tool-intro pm-focused-header">
                <div className="pm-focused-copy">
                  <h1>{tool.title}</h1>
                  <p>{tool.short}</p>
                </div>
                <div className="pm-mascot-micro" aria-label="PIE on-device engine">
                  <img className="pm-mascot-anim" src="pie.png" width="26" height="26" alt="" />
                  <span>On-device</span>
                </div>
              </div>
              <Workbench
                key={tool.slug + handoff}
                tool={tool}
                intent={intent?.slug === tool.slug ? intent.settings : undefined}
                initialFiles={sharedFiles || undefined}
                onConsumedInitial={() => setSharedFiles(null)}
              />
              <section className="app-tool-group app-related" aria-label="Related tools">
                <h2>Related tools</h2>
                <div className="app-tool-list">
                  {relatedTools(tool, tools).map(item => (
                    <ToolRow key={item.slug} tool={item} saved={favorites.includes(item.slug)} />
                  ))}
                </div>
              </section>
            </div>
          ) : workflows ? (
            <WorkflowHub onOpenTool={slug => navigate("/tools/" + slug)} />
          ) : privacy ? (
            <Privacy />
          ) : (
            <Home favorites={favorites} importFiles={importFiles} />
          )}
        </div>
      </main>

      <LiquidGlassSearchBar
        inTool={Boolean(tool || workflows || privacy)}
        onSelectTool={openWithPreset}
        onOpenWorkflows={() => navigate("/workflows")}
      />
    </RoutingContext.Provider>
  );
}

const element = document.getElementById("prepmallow-app")!;
element.dataset.assetRoot = new URL("./", document.baseURI).href;
startWithPie(element, android, () => createRoot(element).render(<WorkspaceApp />));
