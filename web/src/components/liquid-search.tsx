/* Copyright (C) 2026 Saaim Sohail
 * SPDX-License-Identifier: GPL-3.0-only
 */
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Layers, Search, Sparkles, X } from "lucide-react";
import { searchKeywords, tools, type Tool } from "../lib/catalog";
import { searchCatalogWithIntents, type IntentMatch } from "../lib/intent-aliases";
import type { Settings } from "../lib/settings";
import { triggerHaptic } from "../android-bridge";

type Props = {
  inTool: boolean;
  onSelectTool: (slug: string, preset?: Partial<Settings>) => void;
  onOpenWorkflows: () => void;
};

const QUICK_PHRASES = [
  "Scan CNIC",
  "Shrink PDF 500 KB",
  "Scan receipt",
  "Combine photos",
  "Lock PDF",
  "Workflow builder",
];

export function LiquidGlassSearchBar({ inTool, onSelectTool, onOpenWorkflows }: Props) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        setScrolled(window.scrollY > 96);
        ticking = false;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "/" && !open && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)) {
        if (document.querySelector("dialog[open]")) return;
        e.preventDefault();
        setOpen(true);
        requestAnimationFrame(() => inputRef.current?.focus());
      } else if (e.key === "Escape" && open) {
        e.preventDefault();
        setOpen(false);
        inputRef.current?.blur();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  // Expose custom event hooks for Android Back button and header PIE Engine pill
  useEffect(() => {
    const onDismissSearch = (e: Event) => {
      if (open) {
        e.preventDefault();
        setOpen(false);
        inputRef.current?.blur();
      }
    };
    const onOpenSearch = () => {
      setOpen(true);
      requestAnimationFrame(() => inputRef.current?.focus());
    };
    window.addEventListener("pm-dismiss-floating-search", onDismissSearch);
    window.addEventListener("pm-open-floating-search", onOpenSearch);
    return () => {
      window.removeEventListener("pm-dismiss-floating-search", onDismissSearch);
      window.removeEventListener("pm-open-floating-search", onOpenSearch);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const minimized = !open && (inTool || scrolled);
  const { intents, tools: matchedTools } = searchCatalogWithIntents(query, tools, searchKeywords);

  function chooseIntent(match: IntentMatch) {
    triggerHaptic("tick");
    setOpen(false);
    setQuery("");
    if (match.slug === "__workflows__") {
      onOpenWorkflows();
    } else {
      onSelectTool(match.slug, match.settings);
    }
  }

  function chooseTool(tool: Tool) {
    triggerHaptic("tick");
    setOpen(false);
    setQuery("");
    onSelectTool(tool.slug);
  }

  return (
    <div
      ref={containerRef}
      className={`pm-liquid-dock ${open ? "is-open" : ""} ${minimized ? "is-minimized" : ""} ${inTool ? "in-tool" : ""}`}
      data-floating-search-open={open ? "true" : "false"}
    >
      {open && (
        <div className="pm-liquid-results" role="region" aria-label="Quick search suggestions">
          {!query.trim() ? (
            <div className="pm-liquid-suggestions">
              <span className="pm-liquid-section-label">Try natural intents</span>
              <div className="pm-liquid-chips">
                {QUICK_PHRASES.map(phrase => (
                  <button
                    key={phrase}
                    type="button"
                    className="pm-liquid-chip"
                    onClick={() => {
                      setQuery(phrase);
                      inputRef.current?.focus();
                    }}
                  >
                    <Sparkles size={14} />
                    <span>{phrase}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="pm-liquid-matches">
              {intents.length > 0 && (
                <div className="pm-liquid-group">
                  <span className="pm-liquid-section-label">Smart intent presets</span>
                  {intents.map(intent => (
                    <button
                      key={intent.id}
                      type="button"
                      className="pm-intent-card"
                      onClick={() => chooseIntent(intent)}
                    >
                      <span className="pm-intent-icon">
                        {intent.slug === "__workflows__" ? <Layers size={18} /> : <Sparkles size={18} />}
                      </span>
                      <span className="pm-intent-copy">
                        <strong>{intent.title}</strong>
                        <small>{intent.subtitle}</small>
                      </span>
                      <span className="pm-intent-badge">{intent.badge}</span>
                    </button>
                  ))}
                </div>
              )}
              {matchedTools.length > 0 && (
                <div className="pm-liquid-group">
                  <span className="pm-liquid-section-label">Tools ({matchedTools.length})</span>
                  {matchedTools.slice(0, 6).map(tool => (
                    <button
                      key={tool.slug}
                      type="button"
                      className="pm-liquid-tool-item"
                      onClick={() => chooseTool(tool)}
                    >
                      <span>
                        <strong>{tool.title}</strong>
                        <small>{tool.short}</small>
                      </span>
                      <ArrowUpRight size={17} />
                    </button>
                  ))}
                </div>
              )}
              {intents.length === 0 && matchedTools.length === 0 && (
                <p className="pm-liquid-empty">No local tools match “{query}”. Try “shrink pdf”, “scan cnic”, or “ocr”.</p>
              )}
            </div>
          )}
        </div>
      )}

      {minimized ? (
        <button
          type="button"
          id="pm-liquid-trigger"
          className="pm-liquid-pill pm-liquid-compact"
          aria-label="Quick search tools and intents"
          onClick={() => {
            triggerHaptic("tick");
            setOpen(true);
            requestAnimationFrame(() => inputRef.current?.focus());
          }}
        >
          <Search size={18} />
          <span>Quick find</span>
        </button>
      ) : (
        <div className="pm-liquid-pill" role="search">
          <Search size={18} className="pm-liquid-icon" aria-hidden="true" />
          <input
            ref={inputRef}
            id="pm-liquid-search-input"
            type="search"
            value={query}
            autoComplete="off"
            placeholder="Search or try “scan cnic”, “shrink pdf”…"
            aria-label="Quick search tools and intents"
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              if (!open) setOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (intents[0]) chooseIntent(intents[0]);
                else if (matchedTools[0]) chooseTool(matchedTools[0]);
              }
            }}
          />
          {(query || open) && (
            <button
              type="button"
              className="pm-liquid-clear"
              aria-label={query ? "Clear search" : "Close quick search"}
              onClick={() => {
                if (query) {
                  setQuery("");
                  inputRef.current?.focus();
                } else {
                  setOpen(false);
                }
              }}
            >
              <X size={18} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
