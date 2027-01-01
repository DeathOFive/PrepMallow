/* Copyright (C) 2026 Saaim Sohail
 * SPDX-License-Identifier: GPL-3.0-only
 */
import { toolBySlug, tools } from "./catalog";
import { accepts, kindOf, localGet, localSet, MAX_FILE_BYTES, MAX_FILES, MAX_TOTAL_BYTES, type Entry, type Output } from "./file-utils";
import { defaultSettings, type Settings } from "./settings";

export const WORKFLOW_SCHEMA_VERSION = 1 as const;
export const MAX_WORKFLOW_STEPS = 5;
export const MIN_WORKFLOW_STEPS = 2;
const STORAGE_KEY = "multi-workflows-v1";

export type WorkflowStep = {
  id: string;
  slug: string;
  label?: string;
  settings: Partial<Settings>;
};

export type WorkflowRecipe = {
  version: typeof WORKFLOW_SCHEMA_VERSION;
  id: string;
  name: string;
  description: string;
  builtin?: boolean;
  steps: WorkflowStep[];
  createdAt: number;
};

export type WorkflowStepProgress = {
  stepIndex: number;
  totalSteps: number;
  stepId: string;
  slug: string;
  title: string;
  status: "pending" | "running" | "done" | "error" | "cancelled";
  message: string;
  inputCount: number;
  outputCount: number;
};

export type WorkflowRunProgress = {
  activeStep: number;
  percent: number;
  steps: WorkflowStepProgress[];
};

/**
 * Tools eligible for chaining inside offline multi-step pipelines (tools that produce file blobs).
 */
const NON_CHAINABLE_SLUGS = new Set([
  "check-file",
  "verify-download",
  "privacy-review",
  "file-statistics",
  "file-compare",
  "open-zip",
]);

export function chainableTools() {
  return tools.filter(tool => !NON_CHAINABLE_SLUGS.has(tool.slug));
}

export const BUILTIN_WORKFLOWS: WorkflowRecipe[] = [
  {
    version: 1,
    id: "scan-enhance-compress-watermark",
    name: "Scan → Compress → Watermark PDF",
    description: "Enhance document photos into a clean PDF, shrink file size under 500 KB, and stamp a verification watermark.",
    builtin: true,
    createdAt: 1735600000000,
    steps: [
      { id: "s1", slug: "document-scanner", label: "Auto-Enhance Scan", settings: { scanMode: "document", scanFilter: "auto", scanOutput: "pdf" } },
      { id: "s2", slug: "compress-pdf", label: "Compress under 500 KB", settings: { scanDetail: "balanced", targetPdfKB: "500" } },
      { id: "s3", slug: "watermark-file", label: "Verification Watermark", settings: { watermark: "Verified Copy", placement: "diagonal", opacity: "22" } },
    ],
  },
  {
    version: 1,
    id: "photos-pdf-number-compress",
    name: "Photos to PDF → Number → Shrink",
    description: "Combine gallery images into an A4 PDF, add centered footer page numbers, and compress for quick sharing.",
    builtin: true,
    createdAt: 1735600001000,
    steps: [
      { id: "s1", slug: "images-to-pdf", label: "A4 PDF Creator", settings: { pageSize: "a4", margin: "24", photoQuality: "balanced" } },
      { id: "s2", slug: "number-pdf", label: "Number Pages", settings: { numberStart: "1", numberSize: "11" } },
      { id: "s3", slug: "compress-pdf", label: "Balanced Compression", settings: { scanDetail: "balanced" } },
    ],
  },
  {
    version: 1,
    id: "clean-smartprep-rename-zip",
    name: "Clean EXIF → 200 KB Limit → Rename → ZIP",
    description: "Strip GPS/camera metadata, fit each photo under 200 KB, apply sequential names, and bundle into one ZIP.",
    builtin: true,
    createdAt: 1735600002000,
    steps: [
      { id: "s1", slug: "remove-image-metadata", label: "Strip EXIF & GPS", settings: { format: "image/jpeg", quality: "92" } },
      { id: "s2", slug: "smart-prep", label: "Fit 200 KB Limit", settings: { target: "200", smartFormat: "image/jpeg" } },
      { id: "s3", slug: "rename-files", label: "Numbered Names", settings: { renameMode: "sequence", nameBase: "prepared-photo", start: "1", digits: "2" } },
      { id: "s4", slug: "create-zip", label: "Bundle ZIP", settings: { filename: "prepared-photos", zipLevel: "3" } },
    ],
  },
  {
    version: 1,
    id: "merge-watermark-lock",
    name: "Merge PDFs → Watermark → Lock with Password",
    description: "Combine multiple PDFs in order, apply a confidential watermark, and encrypt with a password.",
    builtin: true,
    createdAt: 1735600003000,
    steps: [
      { id: "s1", slug: "merge-pdf", label: "Merge PDFs", settings: { filename: "combined-pack" } },
      { id: "s2", slug: "watermark-file", label: "Stamp Confidential", settings: { watermark: "CONFIDENTIAL", placement: "diagonal", opacity: "24" } },
      { id: "s3", slug: "pdf-lock", label: "Password Encrypt", settings: { lockAllowPrint: true } },
    ],
  },
];

function sanitizeStepSettings(raw: unknown): Partial<Settings> {
  if (!raw || typeof raw !== "object") return {};
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!Object.hasOwn(defaultSettings, key)) continue;
    const baseline = defaultSettings[key as keyof Settings];
    if (typeof value === typeof baseline && (typeof value !== "object" || value === null)) {
      clean[key] = value;
    }
  }
  return clean as Partial<Settings>;
}

/**
 * Validates and normalizes a JSON-serializable multi-step workflow definition against
 * PrepMallow's allowlisted local catalog and strongly-typed Settings schema.
 */
export function validateWorkflowRecipe(candidate: unknown): { ok: true; recipe: WorkflowRecipe } | { ok: false; error: string } {
  if (!candidate || typeof candidate !== "object") {
    return { ok: false, error: "Workflow recipe must be a JSON object." };
  }
  const obj = candidate as Record<string, unknown>;
  if (obj.version !== undefined && obj.version !== WORKFLOW_SCHEMA_VERSION) {
    return { ok: false, error: `Unsupported workflow schema version (${String(obj.version)}).` };
  }
  const name = typeof obj.name === "string" ? obj.name.trim().slice(0, 64) : "";
  if (!name) return { ok: false, error: "Enter a name for the workflow recipe." };
  const description = typeof obj.description === "string" ? obj.description.trim().slice(0, 220) : "";

  if (!Array.isArray(obj.steps) || obj.steps.length < MIN_WORKFLOW_STEPS || obj.steps.length > MAX_WORKFLOW_STEPS) {
    return { ok: false, error: `Chain between ${MIN_WORKFLOW_STEPS} and ${MAX_WORKFLOW_STEPS} tools in a workflow.` };
  }

  const steps: WorkflowStep[] = [];
  for (let i = 0; i < obj.steps.length; i++) {
    const rawStep = obj.steps[i] as Record<string, unknown> | undefined;
    const slug = typeof rawStep?.slug === "string" ? rawStep.slug.trim() : "";
    const tool = toolBySlug(slug);
    if (!tool || NON_CHAINABLE_SLUGS.has(slug)) {
      return { ok: false, error: `Step ${i + 1} references an unsupported or non-chainable tool (${slug || "empty"}).` };
    }
    steps.push({
      id: typeof rawStep?.id === "string" && rawStep.id.trim() ? rawStep.id.trim().slice(0, 32) : `step-${i + 1}`,
      slug,
      label: typeof rawStep?.label === "string" && rawStep.label.trim() ? rawStep.label.trim().slice(0, 48) : tool.title,
      settings: sanitizeStepSettings(rawStep?.settings),
    });
  }

  return {
    ok: true,
    recipe: {
      version: WORKFLOW_SCHEMA_VERSION,
      id: typeof obj.id === "string" && obj.id.trim() ? obj.id.trim().slice(0, 48) : "wf-" + Date.now(),
      name,
      description,
      builtin: false,
      steps,
      createdAt: typeof obj.createdAt === "number" && Number.isFinite(obj.createdAt) ? obj.createdAt : Date.now(),
    },
  };
}

export function serializeWorkflow(recipe: WorkflowRecipe): string {
  const clean = {
    version: WORKFLOW_SCHEMA_VERSION,
    id: recipe.id,
    name: recipe.name,
    description: recipe.description,
    steps: recipe.steps.map(s => ({
      id: s.id,
      slug: s.slug,
      label: s.label,
      settings: s.settings,
    })),
    createdAt: recipe.createdAt,
  };
  return JSON.stringify(clean, null, 2);
}

export function parseWorkflowJson(jsonText: string): { ok: true; recipe: WorkflowRecipe } | { ok: false; error: string } {
  if (!jsonText || jsonText.length > 64_000) {
    return { ok: false, error: "Workflow JSON must be non-empty and under 64 KB." };
  }
  try {
    const parsed = JSON.parse(jsonText);
    return validateWorkflowRecipe(parsed);
  } catch {
    return { ok: false, error: "Invalid JSON syntax in workflow definition." };
  }
}

export function loadSavedWorkflows(): WorkflowRecipe[] {
  try {
    const raw = JSON.parse(localGet(STORAGE_KEY) || "[]");
    if (!Array.isArray(raw)) return [];
    const valid: WorkflowRecipe[] = [];
    for (const item of raw.slice(0, 24)) {
      const checked = validateWorkflowRecipe(item);
      if (checked.ok) valid.push(checked.recipe);
    }
    return valid;
  } catch {
    return [];
  }
}

export function saveUserWorkflow(candidate: Omit<WorkflowRecipe, "version"> & { version?: 1 }): {
  ok: boolean;
  error?: string;
  workflows: WorkflowRecipe[];
} {
  const checked = validateWorkflowRecipe({ ...candidate, version: WORKFLOW_SCHEMA_VERSION });
  if (!checked.ok) return { ok: false, error: checked.error, workflows: loadSavedWorkflows() };
  const existing = loadSavedWorkflows().filter(
    w => w.id !== checked.recipe.id && w.name.toLowerCase() !== checked.recipe.name.toLowerCase()
  );
  if (existing.length >= 24) {
    return { ok: false, error: "Remove a saved workflow before adding more than 24 presets.", workflows: existing };
  }
  const next = [checked.recipe, ...existing];
  localSet(STORAGE_KEY, JSON.stringify(next));
  return { ok: true, workflows: next };
}

export function deleteUserWorkflow(id: string): WorkflowRecipe[] {
  const next = loadSavedWorkflows().filter(w => w.id !== id);
  localSet(STORAGE_KEY, JSON.stringify(next));
  return next;
}

function outputsToFiles(items: Output[]): File[] {
  const files: File[] = [];
  for (const item of items) {
    if (!item.blob) continue;
    files.push(new File([item.blob], item.name, { type: item.blob.type || "application/octet-stream" }));
  }
  return files;
}

function filesToEntries(files: File[]): Entry[] {
  return files.map((file, idx) => ({
    id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
    file,
    kind: kindOf(file),
  }));
}

/**
 * Executes a validated multi-step workflow pipeline 100% locally:
 * - Feeds outputs of Step N directly into Step N+1
 * - Validates file intake compatibility at every step boundary
 * - Isolates errors, yields memory between steps, and supports mid-run cancellation
 */
export async function executeWorkflowPipeline(options: {
  recipe: WorkflowRecipe;
  initialFiles: File[];
  runtimeOverrides?: Record<string, Partial<Settings>>;
  signal: AbortSignal;
  onProgress?: (progress: WorkflowRunProgress) => void;
}): Promise<{ items: Output[]; errors: string[]; steps: WorkflowStepProgress[] }> {
  const { recipe, initialFiles, runtimeOverrides = {}, signal, onProgress } = options;
  const checked = validateWorkflowRecipe(recipe);
  if (!checked.ok) throw new Error(checked.error);
  if (!initialFiles.length) throw new Error("Add at least one file to start the workflow.");
  if (initialFiles.length > MAX_FILES || initialFiles.some(f => f.size > MAX_FILE_BYTES)
      || initialFiles.reduce((s, f) => s + f.size, 0) > MAX_TOTAL_BYTES) {
    throw new Error("Choose up to 40 files within the 80 MB per-file and 160 MB total limits.");
  }

  const { runTool } = await import("./run-tool");

  const stepStates: WorkflowStepProgress[] = checked.recipe.steps.map((step, index) => {
    const tool = toolBySlug(step.slug)!;
    return {
      stepIndex: index,
      totalSteps: checked.recipe.steps.length,
      stepId: step.id,
      slug: step.slug,
      title: step.label || tool.title,
      status: "pending",
      message: "Waiting",
      inputCount: index === 0 ? initialFiles.length : 0,
      outputCount: 0,
    };
  });

  const emit = (activeStep: number) => {
    const doneCount = stepStates.filter(s => s.status === "done").length;
    const percent = Math.min(100, Math.round((doneCount / stepStates.length) * 100));
    onProgress?.({
      activeStep,
      percent,
      steps: stepStates.map(s => ({ ...s })),
    });
  };

  let currentFiles = initialFiles.slice();
  const accumulatedErrors: string[] = [];
  let latestItems: Output[] = [];

  emit(0);

  for (let i = 0; i < checked.recipe.steps.length; i++) {
    if (signal.aborted) {
      for (let r = i; r < stepStates.length; r++) {
        stepStates[r].status = "cancelled";
        stepStates[r].message = "Cancelled";
      }
      emit(-1);
      signal.throwIfAborted();
    }

    const step = checked.recipe.steps[i];
    const tool = toolBySlug(step.slug)!;
    const stepSettings: Settings = {
      ...defaultSettings,
      ...step.settings,
      ...(runtimeOverrides[step.id] || {}),
    };

    stepStates[i].status = "running";
    stepStates[i].inputCount = currentFiles.length;
    stepStates[i].message = `Running ${tool.title}…`;
    emit(i);

    let entries = filesToEntries(currentFiles);

    // Filter compatible entries for the current step
    const compatible = entries.filter(e => accepts(tool.intake, e.kind));
    if (!compatible.length) {
      stepStates[i].status = "error";
      const msg = `Step ${i + 1} (${tool.title}) expects ${tool.intake} files, but previous output did not match.`;
      stepStates[i].message = msg;
      emit(i);
      throw new Error(msg);
    }
    entries = compatible;

    try {
      let stepOutputs: Output[] = [];
      // If a single-file tool receives multiple files mid-pipeline, run it sequentially per file!
      if (tool.single && entries.length > 1) {
        for (let fIdx = 0; fIdx < entries.length; fIdx++) {
          signal.throwIfAborted();
          stepStates[i].message = `${tool.title} (${fIdx + 1}/${entries.length})…`;
          emit(i);
          const singleRes = await runTool(
            step.slug,
            [entries[fIdx]],
            stepSettings,
            [],
            (m) => {
              stepStates[i].message = m;
              emit(i);
            },
            signal,
            []
          );
          stepOutputs.push(...singleRes.items);
          accumulatedErrors.push(...singleRes.errors);
          await new Promise(resolve => setTimeout(resolve, 0));
        }
      } else {
        const res = await runTool(
          step.slug,
          entries,
          stepSettings,
          [],
          (m) => {
            stepStates[i].message = m;
            emit(i);
          },
          signal,
          []
        );
        stepOutputs = res.items;
        accumulatedErrors.push(...res.errors);
      }

      signal.throwIfAborted();
      const nextFiles = outputsToFiles(stepOutputs);
      if (!nextFiles.length) {
        stepStates[i].status = "error";
        stepStates[i].message = "No output files produced.";
        emit(i);
        throw new Error(`${tool.title} did not produce output files to continue the workflow.`);
      }

      latestItems = stepOutputs;
      currentFiles = nextFiles;
      stepStates[i].outputCount = nextFiles.length;
      stepStates[i].status = "done";
      stepStates[i].message = `${nextFiles.length} ${nextFiles.length === 1 ? "file" : "files"} ready`;
      emit(i);

      // Memory cleanup yield between chained pipeline stages
      await new Promise(resolve => setTimeout(resolve, 0));
    } catch (error) {
      if (signal.aborted) {
        stepStates[i].status = "cancelled";
        stepStates[i].message = "Cancelled";
        for (let r = i + 1; r < stepStates.length; r++) {
          stepStates[r].status = "cancelled";
          stepStates[r].message = "Cancelled";
        }
        emit(-1);
        throw error;
      }
      stepStates[i].status = "error";
      stepStates[i].message = error instanceof Error ? error.message : "Step failed.";
      emit(i);
      throw error;
    }
  }

  emit(-1);
  return { items: latestItems, errors: accumulatedErrors, steps: stepStates };
}
