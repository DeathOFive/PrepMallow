// Copyright (C) 2026 Saaim Sohail
// SPDX-License-Identifier: GPL-3.0-only
import { useState } from "react";
import { defaultSettings, reusableSettings, type Settings } from "../lib/settings";
import { localGet } from "../lib/file-utils";

type Recipe = { name: string; settings: Partial<Settings> };
const key = "workflow-recipes";
const keys = reusableSettings["photo-workflow"];
function read(): Recipe[] {
  try {
    const saved = JSON.parse(localGet(key) || "[]");
    if (!Array.isArray(saved)) return [];
    return saved.filter(r => r && typeof r.name === "string" && r.name.length <= 48 && r.settings &&
      keys.every(k => typeof r.settings[k] === typeof defaultSettings[k])).slice(0, 20);
  } catch { return []; }
}
export function RecipeShelf({ settings, update }: { settings: Settings; update: (patch: Partial<Settings>) => void }) {
  const [recipes, setRecipes] = useState(read);
  const [name, setName] = useState("");
  const [selected, setSelected] = useState("");
  const [message, setMessage] = useState("");
  function persist(next: Recipe[], selectedName: string, confirmation: string) {
    try {
      localStorage.setItem("prepmallow:" + key, JSON.stringify(next));
      setRecipes(next); setSelected(selectedName); setMessage(confirmation);
    } catch { setMessage("Device storage is unavailable. Your current settings are still usable."); }
  }
  function save() {
    const title = name.trim();
    if (!title) return;
    if (recipes.some(r => r.name.toLowerCase() === title.toLowerCase())) { setMessage("Choose a different recipe name."); return; }
    if (recipes.length >= 20) { setMessage("Remove a recipe before adding another."); return; }
    persist([...recipes, { name: title, settings: Object.fromEntries(keys.map(k => [k, settings[k]])) }], title, "Recipe saved.");
  }
  return <details className="pie-recipes"><summary>My workflow recipes</summary>
    <label className="field">Recipe name<input maxLength={48} value={name} onChange={e => setName(e.target.value)} /></label>
    <button type="button" onClick={save} disabled={!name.trim()}>Save current settings</button>
    {recipes.length > 0 && <><label className="field">Saved recipes<select value={selected} onChange={e => setSelected(e.target.value)}>
      <option value="">Choose a recipe</option>{recipes.map(r => <option key={r.name}>{r.name}</option>)}</select></label>
      <div><button type="button" disabled={!selected} onClick={() => {
        const recipe = recipes.find(r => r.name === selected); if (recipe) { update(recipe.settings); setMessage("Recipe applied."); }
      }}>Apply</button><button type="button" disabled={!selected} onClick={() => persist(recipes.filter(r => r.name !== selected), "", "Recipe removed.")}>Remove</button></div></>}
    <span role="status">{message}</span>
  </details>;
}
