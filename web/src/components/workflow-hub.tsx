/* Copyright (C) 2026 Saaim Sohail
 * SPDX-License-Identifier: GPL-3.0-only
 */
import { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Code2,
  FolderOpen,
  Layers,
  LoaderCircle,
  Play,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { android, chooseFiles, copyToClipboard, triggerHaptic } from "../android-bridge";
import { toolBySlug } from "../lib/catalog";
import { fileSize, handoffFiles, moveItem, type Output } from "../lib/file-utils";
import type { Settings } from "../lib/settings";
import {
  BUILTIN_WORKFLOWS,
  chainableTools,
  deleteUserWorkflow,
  executeWorkflowPipeline,
  loadSavedWorkflows,
  MAX_WORKFLOW_STEPS,
  MIN_WORKFLOW_STEPS,
  parseWorkflowJson,
  saveUserWorkflow,
  serializeWorkflow,
  type WorkflowRecipe,
  type WorkflowRunProgress,
  type WorkflowStep,
} from "../lib/workflow-builder";
import { Results } from "./results";

export function WorkflowHub({ onOpenTool }: { onOpenTool: (slug: string) => void }) {
  const [saved, setSaved] = useState<WorkflowRecipe[]>(loadSavedWorkflows);
  const [activeRecipe, setActiveRecipe] = useState<WorkflowRecipe>(BUILTIN_WORKFLOWS[0]);
  const [steps, setSteps] = useState<WorkflowStep[]>(() =>
    BUILTIN_WORKFLOWS[0].steps.map(s => ({ ...s, settings: { ...s.settings } }))
  );
  const [recipeName, setRecipeName] = useState(BUILTIN_WORKFLOWS[0].name);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<WorkflowRunProgress | null>(null);
  const [result, setResult] = useState<{ items: Output[]; errors: string[] } | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [jsonDrawer, setJsonDrawer] = useState(false);
  const [jsonDraft, setJsonDraft] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const available = chainableTools();

  function selectRecipe(recipe: WorkflowRecipe) {
    if (busy) return;
    triggerHaptic("tick");
    setActiveRecipe(recipe);
    setSteps(recipe.steps.map(s => ({ ...s, settings: { ...s.settings } })));
    setRecipeName(recipe.name);
    setResult(null);
    setError("");
    setProgress(null);
    setNotice("");
  }

  async function pickInputFiles() {
    if (busy) return;
    if (!android) {
      fileInputRef.current?.click();
      return;
    }
    const chosen = await chooseFiles("any", true);
    if (chosen.files.length) {
      setFiles(prev => [...prev, ...chosen.files].slice(0, 40));
      setResult(null);
      setError("");
    }
  }

  function addStep() {
    if (steps.length >= MAX_WORKFLOW_STEPS) return;
    const fallbackSlug = "compress-pdf";
    const tool = toolBySlug(fallbackSlug)!;
    setSteps(prev => [
      ...prev,
      { id: `step-${Date.now()}`, slug: fallbackSlug, label: tool.title, settings: {} },
    ]);
  }

  function updateStep(index: number, patch: Partial<WorkflowStep>) {
    setSteps(prev =>
      prev.map((step, i) => {
        if (i !== index) return step;
        const nextSlug = patch.slug ?? step.slug;
        const nextTool = toolBySlug(nextSlug);
        return {
          ...step,
          ...patch,
          label: patch.slug && patch.slug !== step.slug ? (nextTool?.title || step.label) : (patch.label ?? step.label),
          settings: patch.settings ? { ...step.settings, ...patch.settings } : step.settings,
        };
      })
    );
    setResult(null);
  }

  function saveCurrentPreset() {
    setError("");
    const res = saveUserWorkflow({
      id: "wf-" + Date.now(),
      name: recipeName.trim() || "Custom Workflow",
      description: steps.map(s => toolBySlug(s.slug)?.title || s.slug).join(" → "),
      steps,
      createdAt: Date.now(),
    });
    if (!res.ok) {
      setError(res.error || "Could not save workflow.");
      return;
    }
    setSaved(res.workflows);
    setNotice("Workflow preset saved locally on this device.");
    triggerHaptic("confirm");
  }

  async function runPipeline() {
    if (busy || !files.length || steps.length < MIN_WORKFLOW_STEPS) return;
    // Validate required password if pdf-lock is in the chain
    const lockStep = steps.find(s => s.slug === "pdf-lock");
    if (lockStep && !(lockStep.settings.lockPassword || "").trim()) {
      setError("Enter a password on the Lock PDF step before running the pipeline.");
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    setError("");
    setNotice("");
    setResult(null);
    try {
      const currentRecipe: WorkflowRecipe = {
        version: 1,
        id: activeRecipe.id,
        name: recipeName.trim() || "Pipeline",
        description: "",
        steps,
        createdAt: Date.now(),
      };
      const out = await executeWorkflowPipeline({
        recipe: currentRecipe,
        initialFiles: files,
        signal: controller.signal,
        onProgress: setProgress,
      });
      setResult({ items: out.items, errors: out.errors });
      triggerHaptic("confirm");
    } catch (err) {
      if (controller.signal.aborted) {
        setNotice("Workflow stopped. Your original files are untouched.");
      } else {
        setError(err instanceof Error ? err.message : "Workflow could not finish.");
      }
    } finally {
      abortRef.current = null;
      setBusy(false);
    }
  }

  const allRecipes = [...saved, ...BUILTIN_WORKFLOWS];

  return (
    <section className="app-wrap pm-workflow-hub" aria-labelledby="wf-hub-title">
      <div className="pm-wf-header">
        <span className="app-tool-icon doc"><Layers size={22} /></span>
        <div>
          <h1 id="wf-hub-title">Unified Workflow Hub</h1>
          <p>Chain 2–5 local tools into a reusable one-tap offline recipe.</p>
        </div>
      </div>

      <div className="pm-wf-presets" role="region" aria-label="Workflow presets">
        <h2>One-tap recipes</h2>
        <div className="pm-wf-cards">
          {allRecipes.map(recipe => (
            <div
              key={recipe.id}
              className={`pm-wf-card ${activeRecipe.id === recipe.id ? "is-active" : ""}`}
            >
              <button
                type="button"
                className="pm-wf-card-select"
                onClick={() => selectRecipe(recipe)}
              >
                <strong>{recipe.name}</strong>
                <small>{recipe.description}</small>
                <div className="pm-wf-step-pills">
                  {recipe.steps.map((s, idx) => (
                    <span key={s.id + idx} className="pm-wf-pill">
                      {idx + 1}. {s.label || toolBySlug(s.slug)?.title || s.slug}
                    </span>
                  ))}
                </div>
              </button>
              {!recipe.builtin && (
                <button
                  type="button"
                  className="icon-button pm-wf-delete"
                  aria-label={`Delete saved recipe ${recipe.name}`}
                  onClick={() => setSaved(deleteUserWorkflow(recipe.id))}
                >
                  <Trash2 size={16} />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="workspace pm-wf-builder">
        <div className="work-files">
          <div className="work-label">
            <h2>1. Input files ({files.length})</h2>
            {files.length > 0 && (
              <button type="button" className="link-button clear-files" disabled={busy} onClick={() => setFiles([])}>
                Clear all
              </button>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            hidden
            disabled={busy}
            onChange={(e) => {
              const incoming = Array.from(e.currentTarget.files || []);
              if (incoming.length) {
                setFiles(prev => [...prev, ...incoming].slice(0, 40));
                setResult(null);
              }
              e.currentTarget.value = "";
            }}
          />

          <div className={`file-drop ${files.length ? "file-drop-small" : ""}`}>
            {files.length === 0 ? (
              <>
                <p>Select photos, scans, or PDFs to run through this pipeline locally.</p>
                <button type="button" className="button button-lime" disabled={busy} onClick={pickInputFiles}>
                  <FolderOpen size={17} /> Choose files
                </button>
              </>
            ) : (
              <button type="button" className="link-button" disabled={busy} onClick={pickInputFiles}>
                <Plus size={17} /> Add more files ({files.length} loaded)
              </button>
            )}
          </div>

          {files.length > 0 && (
            <ul className="entries">
              {files.map((f, idx) => (
                <li key={`${f.name}-${idx}`} className="entry">
                  <span className="entry-name">
                    <strong>{f.name}</strong>
                    <small>{fileSize(f.size)}</small>
                  </span>
                  <button
                    type="button"
                    className="icon-button"
                    disabled={busy}
                    aria-label={`Remove ${f.name}`}
                    onClick={() => setFiles(files.filter((_, i) => i !== idx))}
                  >
                    <X size={17} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="work-options">
          <div className="work-label">
            <h2>2. Pipeline steps ({steps.length}/{MAX_WORKFLOW_STEPS})</h2>
          </div>

          <ol className="pm-wf-step-editor">
            {steps.map((step, idx) => {
              const stepProgress = progress?.steps[idx];
              return (
                <li key={step.id} className={`pm-wf-edit-row status-${stepProgress?.status || "idle"}`}>
                  <div className="pm-wf-edit-top">
                    <span className="pm-wf-num">{idx + 1}</span>
                    <select
                      value={step.slug}
                      disabled={busy}
                      aria-label={`Step ${idx + 1} tool`}
                      onChange={(e) => updateStep(idx, { slug: e.target.value, settings: {} })}
                    >
                      {available.map(t => (
                        <option key={t.slug} value={t.slug}>{t.title} ({t.group})</option>
                      ))}
                    </select>
                    <div className="entry-order">
                      <button
                        type="button"
                        className="icon-button"
                        disabled={busy || idx === 0}
                        aria-label={`Move step ${idx + 1} up`}
                        onClick={() => setSteps(moveItem(steps, idx, idx - 1))}
                      >
                        <ArrowUp size={16} />
                      </button>
                      <button
                        type="button"
                        className="icon-button"
                        disabled={busy || idx === steps.length - 1}
                        aria-label={`Move step ${idx + 1} down`}
                        onClick={() => setSteps(moveItem(steps, idx, idx + 1))}
                      >
                        <ArrowDown size={16} />
                      </button>
                    </div>
                    <button
                      type="button"
                      className="icon-button"
                      disabled={busy || steps.length <= MIN_WORKFLOW_STEPS}
                      aria-label={`Remove step ${idx + 1}`}
                      onClick={() => setSteps(steps.filter((_, i) => i !== idx))}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>

                  {/* Contextual inline parameter controls for common chained steps */}
                  <div className="pm-wf-inline-params">
                    {(step.slug === "smart-prep" || step.slug === "compress-image") && (
                      <label className="field">
                        <span>Max KB per photo</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={step.settings.target ?? "200"}
                          disabled={busy}
                          onChange={(e) => updateStep(idx, { settings: { target: e.target.value } })}
                        />
                      </label>
                    )}
                    {(step.slug === "compress-pdf" || step.slug === "images-to-pdf" || step.slug === "document-scanner") && (
                      <label className="field">
                        <span>Target PDF KB (optional)</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="e.g. 500"
                          value={step.settings.targetPdfKB ?? ""}
                          disabled={busy}
                          onChange={(e) => updateStep(idx, { settings: { targetPdfKB: e.target.value } })}
                        />
                      </label>
                    )}
                    {step.slug === "document-scanner" && (
                      <label className="field">
                        <span>Enhancement filter</span>
                        <select
                          value={step.settings.scanFilter ?? "auto"}
                          disabled={busy}
                          onChange={(e) => updateStep(idx, { settings: { scanFilter: e.target.value } })}
                        >
                          <option value="auto">Auto Enhance</option>
                          <option value="color">Color</option>
                          <option value="grayscale">Grayscale</option>
                          <option value="bw">High-Contrast B&W</option>
                        </select>
                      </label>
                    )}
                    {step.slug === "watermark-file" && (
                      <label className="field">
                        <span>Watermark text</span>
                        <input
                          type="text"
                          placeholder="Verified Copy"
                          value={step.settings.watermark ?? "Verified Copy"}
                          disabled={busy}
                          onChange={(e) => updateStep(idx, { settings: { watermark: e.target.value } })}
                        />
                      </label>
                    )}
                    {step.slug === "pdf-lock" && (
                      <label className="field">
                        <span>Encryption password</span>
                        <input
                          type="password"
                          placeholder="At least 4 characters"
                          value={step.settings.lockPassword ?? ""}
                          disabled={busy}
                          onChange={(e) => updateStep(idx, { settings: { lockPassword: e.target.value } })}
                        />
                      </label>
                    )}
                    {step.slug === "rename-files" && (
                      <label className="field">
                        <span>Base filename</span>
                        <input
                          type="text"
                          value={step.settings.nameBase ?? "prepared"}
                          disabled={busy}
                          onChange={(e) => updateStep(idx, { settings: { nameBase: e.target.value } })}
                        />
                      </label>
                    )}
                  </div>

                  {stepProgress && (
                    <div className="pm-wf-step-status">
                      {stepProgress.status === "running" && <LoaderCircle size={14} className="spin" />}
                      {stepProgress.status === "done" && <CheckCircle2 size={14} />}
                      <span>{stepProgress.message}</span>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>

          <div className="pm-wf-builder-actions">
            {steps.length < MAX_WORKFLOW_STEPS && (
              <button type="button" className="button button-outline" disabled={busy} onClick={addStep}>
                <Plus size={16} /> Add step
              </button>
            )}
            <button
              type="button"
              className="button button-outline"
              disabled={busy}
              onClick={() => {
                setJsonDraft(
                  serializeWorkflow({
                    version: 1,
                    id: activeRecipe.id,
                    name: recipeName.trim() || "Custom Workflow",
                    description: steps.map(s => toolBySlug(s.slug)?.title || s.slug).join(" → "),
                    steps,
                    createdAt: Date.now(),
                  })
                );
                setJsonDrawer(v => !v);
              }}
            >
              <Code2 size={16} /> Pipeline JSON
            </button>
          </div>

          <div className="pm-wf-save-row">
            <input
              type="text"
              maxLength={64}
              value={recipeName}
              disabled={busy}
              placeholder="Recipe name"
              aria-label="Workflow recipe name"
              onChange={(e) => setRecipeName(e.target.value)}
            />
            <button type="button" className="button button-outline" disabled={busy || !recipeName.trim()} onClick={saveCurrentPreset}>
              <Save size={16} /> Save preset
            </button>
          </div>

          {jsonDrawer && (
            <div className="pm-wf-json-box">
              <textarea
                rows={7}
                className="text-preview"
                aria-label="Workflow JSON schema"
                value={jsonDraft}
                onChange={(e) => setJsonDraft(e.target.value)}
              />
              <div className="workspace-actions">
                <button
                  type="button"
                  className="button button-outline button-small"
                  onClick={() => void copyToClipboard(jsonDraft).then(() => setNotice("Copied workflow JSON."))}
                >
                  Copy JSON
                </button>
                <button
                  type="button"
                  className="button button-outline button-small"
                  onClick={() => {
                    const parsed = parseWorkflowJson(jsonDraft);
                    if (!parsed.ok) {
                      setError(parsed.error);
                      return;
                    }
                    selectRecipe(parsed.recipe);
                    setNotice("Loaded workflow from JSON.");
                  }}
                >
                  Load JSON
                </button>
              </div>
            </div>
          )}

          {notice && <p className="field-note" role="status">{notice}</p>}
          {error && <p className="notice notice-error" role="alert">{error}</p>}
        </div>

        {result && (
          <Results
            slug="workflow"
            result={result}
            onHandoff={(nextSlug, items) => {
              handoffFiles(
                nextSlug,
                items.flatMap(item => (item.blob ? [new File([item.blob], item.name, { type: item.blob.type })] : []))
              );
              onOpenTool(nextSlug);
            }}
          />
        )}
      </div>

      {/* Sticky Thumb-Zone Action Bar for Workflow Hub */}
      <div className="pm-sticky-bar">
        <div className="pm-sticky-inner">
          {busy ? (
            <>
              <div className="pm-sticky-progress" role="status">
                <LoaderCircle size={18} className="spin" />
                <span>
                  {progress && progress.activeStep >= 0
                    ? `Step ${progress.activeStep + 1}/${steps.length} · ${progress.steps[progress.activeStep]?.title}`
                    : "Running pipeline…"}
                </span>
              </div>
              <button
                type="button"
                className="button button-outline pm-stop-btn"
                onClick={() => abortRef.current?.abort()}
              >
                Stop
              </button>
            </>
          ) : (
            <button
              type="button"
              className="button button-lime pm-primary-action"
              disabled={files.length === 0 || steps.length < MIN_WORKFLOW_STEPS}
              onClick={runPipeline}
            >
              <Play size={17} /> Run {steps.length}-step workflow <ArrowRight size={17} />
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
