#!/usr/bin/env python3
"""Interactive local web editor for MEGU food_description.json and FOOD_<id>@2x.png.
Requires Pillow (already required by tools/build_spritesheets.py).

Run:
    python tools/food_editor.py
"""
import argparse
import base64
import io
import json
import os
import subprocess
import sys
import tempfile
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
FOOD_DIR = ROOT / "assets" / "food"
FOOD_JSON = FOOD_DIR / "food_description.json"
ATLAS_BUILDER = ROOT / "tools" / "build_spritesheets.py"


def read_food_json() -> dict:
    return json.loads(FOOD_JSON.read_text(encoding="utf-8-sig"))


def atomic_write_bytes(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(dir=path.parent)
    os.close(fd)
    tmp = Path(tmp_name)
    try:
        tmp.write_bytes(data)
        os.replace(tmp, path)
    finally:
        tmp.unlink(missing_ok=True)


def write_food_json(data: dict) -> None:
    payload = (json.dumps(data, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    atomic_write_bytes(FOOD_JSON, payload)


def find_food_image(food_id: str) -> Path | None:
    stem = f"FOOD_{food_id}"
    for suffix in ("@2x.png", "-2x.png", ".png"):
        p = FOOD_DIR / (stem + suffix)
        if p.exists():
            return p
    return None


def image_info(food_id: str) -> dict:
    p = find_food_image(food_id)
    if not p:
        return {"exists": False, "filename": None, "width": 0, "height": 0}
    try:
        with Image.open(p) as im:
            return {"exists": True, "filename": p.name, "width": im.width, "height": im.height}
    except Exception:
        return {"exists": True, "filename": p.name, "width": 0, "height": 0}


def save_uploaded_png(food_id: str, data_url: str, resize_enabled: bool, resize_mode: str, width: int, height: int) -> dict:
    if "," in data_url:
        _, b64 = data_url.split(",", 1)
    else:
        b64 = data_url
    raw = base64.b64decode(b64)
    with Image.open(io.BytesIO(raw)) as src:
        im = src.convert("RGBA")
        if resize_enabled:
            w = max(1, min(2048, int(width)))
            h = max(1, min(2048, int(height)))
            if resize_mode == "fit":
                im.thumbnail((w, h), Image.Resampling.LANCZOS)
            else:
                im = im.resize((w, h), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        im.save(buf, format="PNG")
        out_path = FOOD_DIR / f"FOOD_{food_id}@2x.png"
        atomic_write_bytes(out_path, buf.getvalue())
        return {"filename": out_path.name, "width": im.width, "height": im.height}


HTML_PAGE = r"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>MEGU Food Editor</title>
<style>
:root {
  --bg: #141925;
  --panel: #1d2436;
  --panel2: #252e45;
  --border: #36415e;
  --text: #edf2ff;
  --muted: #9aa7c7;
  --accent: #f0be4f;
  --accent-dark: #3a2b0d;
  --danger: #d9534f;
  --ok: #4cb963;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif;
  background: var(--bg);
  color: var(--text);
  height: 100vh;
  display: flex;
  flex-direction: column;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 16px;
  background: var(--panel);
  border-bottom: 1px solid var(--border);
}
header h1 { margin: 0; font-size: 18px; letter-spacing: .02em; }
.header-actions { display: flex; gap: 8px; flex-wrap: wrap; }
button {
  border: 1px solid var(--border);
  border-radius: 7px;
  padding: 7px 12px;
  background: var(--panel2);
  color: var(--text);
  font-weight: 600;
  cursor: pointer;
}
button:hover { filter: brightness(1.12); }
button.primary { background: var(--accent); color: var(--accent-dark); border-color: var(--accent); }
button.danger { background: var(--danger); color: #fff; border-color: var(--danger); }
button.ok { background: var(--ok); color: #0c2612; border-color: var(--ok); }
button:disabled { opacity: .5; cursor: not-allowed; }

.main {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 330px 1fr;
}
.sidebar {
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: var(--panel);
  border-right: 1px solid var(--border);
}
.filters {
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  border-bottom: 1px solid var(--border);
}
input, select, textarea {
  width: 100%;
  padding: 7px 9px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: #121724;
  color: var(--text);
  font: inherit;
  font-size: 13px;
}
textarea { resize: vertical; min-height: 54px; }
.list-meta { font-size: 12px; color: var(--muted); }
.food-list {
  flex: 1;
  overflow-y: auto;
  padding: 6px;
}
.food-row {
  display: grid;
  grid-template-columns: 44px 1fr;
  gap: 10px;
  align-items: center;
  padding: 7px 8px;
  border-radius: 8px;
  cursor: pointer;
  border: 1px solid transparent;
}
.food-row:hover { background: var(--panel2); }
.food-row.active { background: #2c3856; border-color: var(--accent); }
.food-row img {
  width: 42px;
  height: 42px;
  object-fit: contain;
  background: #111521;
  border-radius: 6px;
  border: 1px solid var(--border);
}
.food-row .title { font-size: 13px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.food-row .sub { font-size: 11px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.badge {
  display: inline-block;
  font-size: 10px;
  padding: 1px 5px;
  border-radius: 4px;
  background: #36456b;
  color: #dce6ff;
  margin-left: 4px;
}
.badge.fx { background: #4a3569; color: #ebd6ff; }
.badge.ns { background: #6b3b3b; color: #ffd9d9; }

.editor {
  overflow-y: auto;
  padding: 16px 20px 40px;
}
.editor-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}
.editor-header h2 { margin: 0; font-size: 19px; }
.card {
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 14px;
  margin-bottom: 14px;
}
.card h3 {
  margin: 0 0 12px;
  font-size: 14px;
  color: var(--accent);
  text-transform: uppercase;
  letter-spacing: .05em;
}
.grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.grid-4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.field label { display: block; font-size: 11px; font-weight: 700; color: var(--muted); margin-bottom: 4px; }
.checks { display: flex; gap: 18px; align-items: center; flex-wrap: wrap; margin-top: 8px; }
.checks label { display: flex; align-items: center; gap: 6px; font-size: 13px; cursor: pointer; }
.checks input[type="checkbox"] { width: auto; }

.img-section {
  display: grid;
  grid-template-columns: 160px 1fr;
  gap: 16px;
  align-items: start;
}
.img-preview-box {
  width: 160px;
  height: 160px;
  border-radius: 10px;
  border: 1px dashed var(--border);
  background: repeating-conic-gradient(#1a2030 0% 25%, #121724 0% 50%) 50% / 16px 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
.img-preview-box img { max-width: 100%; max-height: 100%; object-fit: contain; }
.img-meta { font-size: 12px; color: var(--muted); margin-top: 6px; }

.effect-card {
  background: var(--panel2);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 10px;
  margin-bottom: 8px;
}
.effect-grid {
  display: grid;
  grid-template-columns: 1.5fr 1.3fr 0.8fr 1fr auto;
  gap: 8px;
  align-items: end;
}
.effect-hint { font-size: 11px; color: var(--muted); margin-top: 6px; }
.status-bar {
  padding: 8px 16px;
  background: #101520;
  border-top: 1px solid var(--border);
  font-size: 12px;
  color: var(--muted);
  display: flex;
  justify-content: space-between;
  gap: 12px;
}
.status-ok { color: #7ce696; }
.status-err { color: #ff8585; }
pre.log {
  background: #0d111a;
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 8px;
  font-size: 12px;
  white-space: pre-wrap;
  max-height: 160px;
  overflow: auto;
  margin: 8px 0 0;
}
</style>
</head>
<body>
<header>
  <h1>MEGU Food Editor</h1>
  <div class="header-actions">
    <button id="btn-new" class="primary">+ New Food</button>
    <button id="btn-rebuild">Rebuild Food Atlas</button>
    <button id="btn-reload">Reload JSON</button>
  </div>
</header>

<div class="main">
  <aside class="sidebar">
    <div class="filters">
      <input id="search" placeholder="Search ID, English or Japanese name...">
      <select id="filter-class"><option value="">All classifications</option></select>
      <div class="list-meta" id="list-count">Loading...</div>
    </div>
    <div class="food-list" id="food-list"></div>
  </aside>

  <section class="editor" id="editor">
    <div class="editor-header">
      <h2 id="editor-title">Select a food item</h2>
      <div style="display:flex;gap:8px;">
        <button id="btn-delete" class="danger" disabled>Delete</button>
        <button id="btn-save" class="ok" disabled>Save Changes</button>
      </div>
    </div>

    <div class="card">
      <h3>Image (FOOD_&lt;id&gt;@2x.png)</h3>
      <div class="img-section">
        <div>
          <div class="img-preview-box"><img id="img-preview" alt=""></div>
          <div class="img-meta" id="img-meta">No image</div>
        </div>
        <div>
          <div class="field">
            <label>Upload / Replace PNG</label>
            <input id="file-png" type="file" accept="image/png,image/*">
          </div>
          <div class="checks">
            <label><input id="resize-enabled" type="checkbox"> Resize PNG on save</label>
          </div>
          <div class="grid-3" style="margin-top:8px;">
            <div class="field">
              <label>Resize Mode</label>
              <select id="resize-mode">
                <option value="fit">Fit inside W×H (keep ratio)</option>
                <option value="exact">Exact W×H</option>
              </select>
            </div>
            <div class="field">
              <label>Width (px)</label>
              <input id="resize-w" type="number" min="1" max="2048" value="120">
            </div>
            <div class="field">
              <label>Height (px)</label>
              <input id="resize-h" type="number" min="1" max="2048" value="120">
            </div>
          </div>
          <div class="img-meta">Saved as <code>assets/food/FOOD_&lt;id&gt;@2x.png</code>. Run <b>Rebuild Food Atlas</b> afterward so in-game thumbnails update.</div>
        </div>
      </div>
    </div>

    <div class="card">
      <h3>Identity &amp; Localization</h3>
      <div class="grid-2" style="margin-bottom:10px;">
        <div class="field">
          <label>Food ID (integer)</label>
          <input id="f-id" type="number" min="0" step="1">
        </div>
        <div class="field">
          <label>Classification</label>
          <input id="f-class" list="class-datalist" placeholder="e.g. Beverages, Fruits, Snacks">
          <datalist id="class-datalist"></datalist>
        </div>
      </div>
      <div class="grid-2">
        <div class="field">
          <label>English Name</label>
          <input id="f-name-en">
        </div>
        <div class="field">
          <label>Japanese Name</label>
          <input id="f-name-ja">
        </div>
        <div class="field">
          <label>English Description</label>
          <textarea id="f-detail-en"></textarea>
        </div>
        <div class="field">
          <label>Japanese Description</label>
          <textarea id="f-detail-ja"></textarea>
        </div>
      </div>
    </div>

    <div class="card">
      <h3>Attributes</h3>
      <div class="grid-4">
        <div class="field"><label>Nutrition (Satiety / Carbo)</label><input id="f-nutrition" type="number"></div>
        <div class="field"><label>Calorie (Fat)</label><input id="f-calorie" type="number"></div>
        <div class="field"><label>Freshness</label><input id="f-freshness" type="number"></div>
        <div class="field"><label>Hydration (+ or -, blank = none)</label><input id="f-hydration" type="number" placeholder="optional"></div>
        <div class="field"><label>Unlock Level</label><input id="f-level" type="number"></div>
        <div class="field"><label>EXP (Yuminess)</label><input id="f-exp" type="number"></div>
        <div class="field"><label>Price (Gold)</label><input id="f-price" type="number"></div>
        <div class="field"><label>Elixir Cost (optional)</label><input id="f-elixir-cost" type="number" placeholder="optional"></div>
      </div>
      <div class="checks">
        <label><input id="f-not-sale" type="checkbox"> Not for sale (<code>not_sale: "1"</code>)</label>
        <label><input id="f-elixir-only" type="checkbox"> Elixir only (<code>elixir_only: "1"</code>)</label>
      </div>
    </div>

    <div class="card">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
        <h3 style="margin:0;">Special Effects (MeguFoodEffects)</h3>
        <button id="btn-add-effect">+ Add Effect</button>
      </div>
      <div id="effects-list"></div>
      <div id="special-effect-note" class="img-meta" style="display:none;"></div>
    </div>

    <div id="atlas-log-wrap" class="card" style="display:none;">
      <h3>Spritesheet Build Output</h3>
      <pre class="log" id="atlas-log"></pre>
    </div>
  </section>
</div>

<div class="status-bar">
  <span id="status-msg">Ready.</span>
  <span id="json-path">assets/food/food_description.json</span>
</div>

<script>
const EFFECT_SPECS = {
  modify_attribute: {
    label: 'Modify Attribute (modify_attribute)',
    stats: ['health', 'satiety', 'cleaning', 'weight'],
    units: ['flat', 'percentage_max'],
    hint: 'Changes health, satiety, cleaning (max 100), or weight (kg). Supports positive or negative integers.'
  },
  add_gym_stat: {
    label: 'Add Gym Stat (add_gym_stat)',
    stats: ['power', 'agility', 'technique', 'endurance'],
    units: ['flat', 'percentage_max'],
    hint: 'Modifies a Gym stat (clamped 5..cap). percentage_max scales by that MEGU stat cap.'
  },
  cure_disease: {
    label: 'Cure Disease (cure_disease)',
    stats: [''],
    units: ['flat', 'percentage_max'],
    hint: 'Stat must be empty. flat (amount > 0) cures all diseases; percentage_max cures % of active diseases.'
  },
  prevent_disease: {
    label: 'Prevent Disease (prevent_disease)',
    stats: [''],
    units: ['flat', 'percentage_max'],
    hint: 'Stat must be empty. flat = hours (max 24); percentage_max = % of 24-hour protection.'
  },
  reset_cooldown: {
    label: 'Reduce Walk Cooldown (reset_cooldown)',
    stats: ['walk'],
    units: ['flat', 'percentage_max'],
    hint: 'Walk cooldown. flat = reduce by N hours; percentage_max = reduce by N% of 8 hours.'
  },
  add_charge: {
    label: 'Add Charges / Free Gym Trains (add_charge)',
    stats: ['charge', 'gym', 'dai-yokozuna challenge', 'jockey champion challenge'],
    units: ['flat', 'percentage_max'],
    hint: 'charge = +N charges (like Voltamin-Lite); gym = +N free Gym training charges; dai-yokozuna / jockey = +N daily challenge credits.'
  },
  timed_buff: {
    label: '1-Hour Timed Buff (timed_buff)',
    stats: ['gym_crit_chance', 'surf_gold_bonus'],
    units: ['flat'],
    hint: 'Active for 1 hour. gym_crit_chance: +N% chance of critical (+2) stat increase in Gym. surf_gold_bonus: +N% gold earned in Surf.'
  },
  level_up: {
    label: 'Level Up (level_up)',
    stats: [''],
    units: ['flat'],
    hint: 'Levels MEGU up by N (uses addFriendship so normal level-up rewards trigger).'
  }
};

let foods = [];
let imgMetaById = {};
let currentMode = null; // 'edit' | 'create'
let currentOriginalId = null;
let currentExtraFields = {};
let currentEffects = [];
let uploadedDataUrl = null;
let imgCacheBust = Date.now();

const $ = id => document.getElementById(id);

function setStatus(msg, kind = '') {
  const el = $('status-msg');
  el.textContent = msg;
  el.className = kind === 'ok' ? 'status-ok' : kind === 'err' ? 'status-err' : '';
}

function getLangString(item, lang) {
  const arr = Array.isArray(item.strings) ? item.strings : [];
  return arr.find(s => s && s._lang === lang) || { name: '', detail: '', _lang: lang };
}

function extractEffects(item) {
  const raw = item.effect ?? item.effects ?? null;
  if (!raw) return [];
  const list = Array.isArray(raw) ? raw : [raw];
  return list
    .filter(e => e && typeof e === 'object')
    .map(e => {
      let type = String(e.type || 'modify_attribute');
      if (type === 'restore_stat') type = 'modify_attribute';
      if (!EFFECT_SPECS[type]) type = 'modify_attribute';
      let unit = String(e.unit || 'flat');
      if (unit === 'percent_max') unit = 'percentage_max';
      const spec = EFFECT_SPECS[type];
      if (!spec.units.includes(unit)) unit = spec.units[0];
      let stat = String(e.stat ?? '').trim().toLowerCase();
      if (!spec.stats.includes(stat)) stat = spec.stats[0];
      return {
        type,
        stat,
        amount: Number.isFinite(Number(e.amount)) ? Math.trunc(Number(e.amount)) : 1,
        unit
      };
    });
}

function populateClassifications() {
  const set = new Set();
  foods.forEach(f => {
    const c = String(f.classification || '').trim();
    if (c) set.add(c);
  });
  const list = Array.from(set).sort((a, b) => a.localeCompare(b));
  const filter = $('filter-class');
  const prev = filter.value;
  filter.innerHTML = '<option value="">All classifications</option>' +
    list.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
  filter.value = prev;
  $('class-datalist').innerHTML = list.map(c => `<option value="${escapeHtml(c)}"></option>`).join('');
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[ch]));
}

function renderList() {
  const q = $('search').value.trim().toLowerCase();
  const cls = $('filter-class').value;
  const filtered = foods.filter(item => {
    if (cls && String(item.classification || '').trim() !== cls) return false;
    if (!q) return true;
    const en = getLangString(item, 'en');
    const ja = getLangString(item, 'ja');
    return String(item.id).includes(q) ||
      String(en.name || '').toLowerCase().includes(q) ||
      String(ja.name || '').toLowerCase().includes(q);
  });
  $('list-count').textContent = `Showing ${filtered.length} of ${foods.length} items`;
  const container = $('food-list');
  container.innerHTML = '';
  for (const item of filtered) {
    const id = String(item.id);
    const en = getLangString(item, 'en');
    const ja = getLangString(item, 'ja');
    const hasFx = !!(item.effect || item.effects || item.special_effect);
    const notSale = String(item.not_sale || '') === '1';
    const row = document.createElement('div');
    row.className = 'food-row' + (currentMode === 'edit' && currentOriginalId === id ? ' active' : '');
    row.innerHTML = `
      <img src="/api/image/${encodeURIComponent(id)}?t=${imgCacheBust}" loading="lazy" onerror="this.style.opacity=0.2">
      <div>
        <div class="title">#${escapeHtml(id)} ${escapeHtml(en.name || ja.name || '(unnamed)')}</div>
        <div class="sub">
          ${escapeHtml(item.classification || '—')}
          ${item.hydration != null && item.hydration !== '' ? `<span class="badge">HYD ${escapeHtml(item.hydration)}</span>` : ''}
          ${hasFx ? '<span class="badge fx">FX</span>' : ''}
          ${notSale ? '<span class="badge ns">NOT SALE</span>' : ''}
        </div>
      </div>`;
    row.onclick = () => selectFood(id);
    container.appendChild(row);
  }
}

function renderEffects() {
  const wrap = $('effects-list');
  if (!currentEffects.length) {
    wrap.innerHTML = '<div class="img-meta">No effects configured. Click "+ Add Effect" to attach one.</div>';
    return;
  }
  wrap.innerHTML = '';
  currentEffects.forEach((fx, idx) => {
    const spec = EFFECT_SPECS[fx.type] || EFFECT_SPECS.modify_attribute;
    const card = document.createElement('div');
    card.className = 'effect-card';
    card.innerHTML = `
      <div class="effect-grid">
        <div class="field">
          <label>Effect Type</label>
          <select data-k="type">
            ${Object.entries(EFFECT_SPECS).map(([k, v]) => `<option value="${k}" ${k === fx.type ? 'selected' : ''}>${escapeHtml(v.label)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label>Target Stat</label>
          <select data-k="stat">
            ${spec.stats.map(st => `<option value="${escapeHtml(st)}" ${st === fx.stat ? 'selected' : ''}>${escapeHtml(st || '(none / all)')}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label>Amount (int)</label>
          <input data-k="amount" type="number" step="1" value="${fx.amount}">
        </div>
        <div class="field">
          <label>Unit</label>
          <select data-k="unit">
            ${spec.units.map(u => `<option value="${u}" ${u === fx.unit ? 'selected' : ''}>${u}</option>`).join('')}
          </select>
        </div>
        <button type="button" class="danger" data-del="1">Remove</button>
      </div>
      <div class="effect-hint">${escapeHtml(spec.hint)}</div>
    `;
    card.querySelector('[data-k="type"]').onchange = e => {
      const nextType = e.target.value;
      const nextSpec = EFFECT_SPECS[nextType];
      currentEffects[idx].type = nextType;
      currentEffects[idx].stat = nextSpec.stats[0];
      currentEffects[idx].unit = nextSpec.units[0];
      renderEffects();
    };
    card.querySelector('[data-k="stat"]').onchange = e => { currentEffects[idx].stat = e.target.value; };
    card.querySelector('[data-k="amount"]').oninput = e => { currentEffects[idx].amount = Math.trunc(Number(e.target.value) || 0); };
    card.querySelector('[data-k="unit"]').onchange = e => { currentEffects[idx].unit = e.target.value; };
    card.querySelector('[data-del]').onclick = () => { currentEffects.splice(idx, 1); renderEffects(); };
    wrap.appendChild(card);
  });
}

function selectFood(id) {
  const item = foods.find(f => String(f.id) === String(id));
  if (!item) return;
  currentMode = 'edit';
  currentOriginalId = String(item.id);
  uploadedDataUrl = null;
  $('file-png').value = '';

  // Preserve unrecognized keys (like legacy special_effect) on round-trip.
  const known = new Set(['id','strings','classification','nutrition','calorie','freshness','hydration','level','exp','price','elixir_cost','elixir_only','not_sale','effect','effects']);
  currentExtraFields = {};
  Object.entries(item).forEach(([k, v]) => { if (!known.has(k)) currentExtraFields[k] = v; });

  const en = getLangString(item, 'en');
  const ja = getLangString(item, 'ja');
  $('editor-title').textContent = `Edit Food #${item.id}`;
  $('f-id').value = item.id ?? '';
  $('f-class').value = item.classification ?? '';
  $('f-name-en').value = en.name ?? '';
  $('f-name-ja').value = ja.name ?? '';
  $('f-detail-en').value = en.detail ?? '';
  $('f-detail-ja').value = ja.detail ?? '';
  $('f-nutrition').value = item.nutrition ?? '0';
  $('f-calorie').value = item.calorie ?? '0';
  $('f-freshness').value = item.freshness ?? '60';
  $('f-hydration').value = item.hydration ?? '';
  $('f-level').value = item.level ?? '0';
  $('f-exp').value = item.exp ?? '0';
  $('f-price').value = item.price ?? '0';
  $('f-elixir-cost').value = item.elixir_cost ?? '';
  $('f-not-sale').checked = String(item.not_sale || '') === '1';
  $('f-elixir-only').checked = String(item.elixir_only || '') === '1';

  const info = imgMetaById[String(item.id)] || { exists: false };
  $('img-preview').src = info.exists ? `/api/image/${encodeURIComponent(item.id)}?t=${imgCacheBust}` : '';
  $('img-meta').textContent = info.exists
    ? `${info.filename} (${info.width}×${info.height} px)`
    : 'No PNG found on disk';

  currentEffects = extractEffects(item);
  renderEffects();

  const note = $('special-effect-note');
  if (currentExtraFields.special_effect) {
    note.style.display = 'block';
    note.textContent = `Preserving legacy special_effect: ${JSON.stringify(currentExtraFields.special_effect)}`;
  } else {
    note.style.display = 'none';
  }

  $('btn-save').disabled = false;
  $('btn-delete').disabled = false;
  renderList();
}

function nextAvailableId() {
  const nums = foods.map(f => Number(f.id)).filter(n => Number.isInteger(n) && n < 1000);
  return (nums.length ? Math.max(...nums) : 0) + 1;
}

function startNewFood() {
  currentMode = 'create';
  currentOriginalId = null;
  currentExtraFields = {};
  currentEffects = [];
  uploadedDataUrl = null;
  $('file-png').value = '';

  const suggested = nextAvailableId();
  $('editor-title').textContent = 'Create New Food';
  $('f-id').value = suggested;
  $('f-class').value = 'Beverages';
  $('f-name-en').value = '';
  $('f-name-ja').value = '';
  $('f-detail-en').value = '';
  $('f-detail-ja').value = '';
  $('f-nutrition').value = '100';
  $('f-calorie').value = '50';
  $('f-freshness').value = '60';
  $('f-hydration').value = '';
  $('f-level').value = '1';
  $('f-exp').value = '100';
  $('f-price').value = '100';
  $('f-elixir-cost').value = '';
  $('f-not-sale').checked = false;
  $('f-elixir-only').checked = false;
  $('img-preview').src = '';
  $('img-meta').textContent = 'Upload a PNG for the new food item';
  $('special-effect-note').style.display = 'none';
  $('btn-save').disabled = false;
  $('btn-delete').disabled = true;
  renderEffects();
  renderList();
}

function buildPayloadItem() {
  const idText = String($('f-id').value || '').trim();
  if (!/^\d+$/.test(idText)) throw new Error('Food ID must be a non-negative integer.');
  const item = {
    id: idText,
    strings: [
      { name: $('f-name-ja').value, detail: $('f-detail-ja').value, _lang: 'ja' },
      { name: $('f-name-en').value, detail: $('f-detail-en').value, _lang: 'en' }
    ],
    classification: $('f-class').value.trim(),
    nutrition: String($('f-nutrition').value || '0').trim(),
    calorie: String($('f-calorie').value || '0').trim(),
    freshness: String($('f-freshness').value || '60').trim(),
    level: String($('f-level').value || '0').trim(),
    exp: String($('f-exp').value || '0').trim(),
    price: String($('f-price').value || '0').trim()
  };
  const hyd = String($('f-hydration').value).trim();
  if (hyd !== '') item.hydration = hyd;
  const elx = String($('f-elixir-cost').value).trim();
  if (elx !== '') item.elixir_cost = elx;
  if ($('f-elixir-only').checked) item.elixir_only = '1';
  if ($('f-not-sale').checked) item.not_sale = '1';
  if (currentEffects.length) {
    item.effect = currentEffects.map(fx => ({
      type: fx.type,
      stat: fx.stat,
      amount: Math.trunc(Number(fx.amount) || 0),
      unit: fx.unit
    }));
  }
  Object.entries(currentExtraFields).forEach(([k, v]) => {
    if (!(k in item)) item[k] = v;
  });
  return item;
}

async function loadData(selectId = null) {
  setStatus('Loading food_description.json...');
  const res = await fetch('/api/food');
  const data = await res.json();
  foods = data.food || [];
  imgMetaById = data.images || {};
  imgCacheBust = Date.now();
  populateClassifications();
  renderList();
  if (selectId != null && foods.some(f => String(f.id) === String(selectId))) {
    selectFood(selectId);
  } else if (foods.length && currentMode === null) {
    selectFood(foods[0].id);
  }
  setStatus(`Loaded ${foods.length} food items.`, 'ok');
}

$('file-png').onchange = e => {
  const file = e.target.files && e.target.files[0];
  if (!file) { uploadedDataUrl = null; return; }
  const reader = new FileReader();
  reader.onload = () => {
    uploadedDataUrl = reader.result;
    const probe = new Image();
    probe.onload = () => {
      $('img-preview').src = uploadedDataUrl;
      $('img-meta').textContent = `Pending upload: ${file.name} (${probe.naturalWidth}×${probe.naturalHeight} px)`;
    };
    probe.src = uploadedDataUrl;
  };
  reader.readAsDataURL(file);
};

$('btn-new').onclick = startNewFood;
$('btn-reload').onclick = () => loadData(currentOriginalId);
$('btn-add-effect').onclick = () => {
  currentEffects.push({ type: 'modify_attribute', stat: 'health', amount: 20, unit: 'percentage_max' });
  renderEffects();
};
$('search').oninput = renderList;
$('filter-class').onchange = renderList;

$('btn-save').onclick = async () => {
  try {
    const item = buildPayloadItem();
    setStatus('Saving...');
    const res = await fetch('/api/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: currentMode,
        originalId: currentOriginalId,
        item,
        imageBase64: uploadedDataUrl,
        resizeEnabled: $('resize-enabled').checked,
        resizeMode: $('resize-mode').value,
        resizeWidth: Number($('resize-w').value) || 120,
        resizeHeight: Number($('resize-h').value) || 120
      })
    });
    const out = await res.json();
    if (!res.ok) throw new Error(out.error || 'Save failed');
    await loadData(item.id);
    setStatus(out.message || `Saved food #${item.id}.`, 'ok');
  } catch (err) {
    setStatus(err.message || String(err), 'err');
  }
};

$('btn-delete').onclick = async () => {
  if (!currentOriginalId) return;
  if (!confirm(`Delete food #${currentOriginalId} from food_description.json?\n(The PNG file on disk will be kept.)`)) return;
  try {
    const res = await fetch('/api/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: currentOriginalId })
    });
    const out = await res.json();
    if (!res.ok) throw new Error(out.error || 'Delete failed');
    currentMode = null;
    currentOriginalId = null;
    await loadData();
    setStatus(out.message || 'Deleted.', 'ok');
  } catch (err) {
    setStatus(err.message || String(err), 'err');
  }
};

$('btn-rebuild').onclick = async () => {
  setStatus('Running tools/build_spritesheets.py --category food --update ...');
  $('btn-rebuild').disabled = true;
  try {
    const res = await fetch('/api/rebuild_atlas', { method: 'POST' });
    const out = await res.json();
    $('atlas-log-wrap').style.display = 'block';
    $('atlas-log').textContent = (out.output || '').trim() || '(no output)';
    setStatus(res.ok ? 'Food spritesheet updated!' : (out.error || 'Atlas build failed'), res.ok ? 'ok' : 'err');
  } catch (err) {
    setStatus(err.message || String(err), 'err');
  } finally {
    $('btn-rebuild').disabled = false;
  }
};

loadData();
</script>
</body>
</html>
"""


class FoodEditorHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass  # Keep console clean.

    def send_json(self, payload: dict, status: int = 200) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def read_json_body(self) -> dict:
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length) if length > 0 else b"{}"
        return json.loads(raw.decode("utf-8"))

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/":
            raw = HTML_PAGE.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)
            return

        if parsed.path == "/api/food":
            try:
                doc = read_food_json()
                rows = doc.get("application", {}).get("food", [])
                images = {str(r.get("id")): image_info(str(r.get("id"))) for r in rows if r and r.get("id") is not None}
                self.send_json({"food": rows, "images": images})
            except Exception as exc:
                self.send_json({"error": str(exc)}, 500)
            return

        if parsed.path.startswith("/api/image/"):
            food_id = parsed.path[len("/api/image/"):].strip("/")
            if not food_id.isdigit():
                self.send_response(400)
                self.end_headers()
                return
            img_path = find_food_image(food_id)
            if not img_path or not img_path.exists():
                self.send_response(404)
                self.end_headers()
                return
            raw = img_path.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "image/png")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)
            return

        self.send_response(404)
        self.end_headers()

    def do_POST(self):
        parsed = urlparse(self.path)

        if parsed.path == "/api/save":
            try:
                body = self.read_json_body()
                mode = body.get("mode")
                original_id = str(body.get("originalId") or "").strip()
                item = body.get("item") or {}
                new_id = str(item.get("id") or "").strip()
                if not new_id.isdigit():
                    self.send_json({"error": "ID must be a non-negative integer."}, 400)
                    return

                doc = read_food_json()
                rows = doc["application"]["food"]
                existing_idx = next((i for i, r in enumerate(rows) if str(r.get("id")) == original_id), None)
                conflict = any(
                    str(r.get("id")) == new_id and (mode == "create" or i != existing_idx)
                    for i, r in enumerate(rows)
                )
                if conflict:
                    self.send_json({"error": f"Food ID {new_id} already exists."}, 400)
                    return

                saved_img = None
                image_b64 = body.get("imageBase64")
                if image_b64:
                    saved_img = save_uploaded_png(
                        new_id,
                        image_b64,
                        bool(body.get("resizeEnabled")),
                        str(body.get("resizeMode") or "fit"),
                        int(body.get("resizeWidth") or 120),
                        int(body.get("resizeHeight") or 120),
                    )
                elif mode == "create" and not find_food_image(new_id):
                    self.send_json({"error": f"Please upload a PNG image for new food #{new_id}."}, 400)
                    return

                if mode == "edit" and existing_idx is not None:
                    rows[existing_idx] = item
                else:
                    rows.append(item)

                write_food_json(doc)
                msg = f"Saved food #{new_id} to food_description.json"
                if saved_img:
                    msg += f" and wrote {saved_img['filename']} ({saved_img['width']}×{saved_img['height']})"
                self.send_json({"ok": True, "message": msg})
            except Exception as exc:
                self.send_json({"error": str(exc)}, 500)
            return

        if parsed.path == "/api/delete":
            try:
                body = self.read_json_body()
                target_id = str(body.get("id") or "").strip()
                doc = read_food_json()
                rows = doc["application"]["food"]
                before = len(rows)
                doc["application"]["food"] = [r for r in rows if str(r.get("id")) != target_id]
                if len(doc["application"]["food"]) == before:
                    self.send_json({"error": f"Food #{target_id} not found."}, 404)
                    return
                write_food_json(doc)
                self.send_json({"ok": True, "message": f"Removed food #{target_id} from food_description.json."})
            except Exception as exc:
                self.send_json({"error": str(exc)}, 500)
            return

        if parsed.path == "/api/rebuild_atlas":
            try:
                if not ATLAS_BUILDER.exists():
                    self.send_json({"error": f"Missing {ATLAS_BUILDER}"}, 404)
                    return
                proc = subprocess.run(
                    [sys.executable, str(ATLAS_BUILDER), "--category", "food", "--update"],
                    cwd=str(ROOT),
                    capture_output=True,
                    text=True,
                )
                output = (proc.stdout or "") + (("\n" + proc.stderr) if proc.stderr else "")
                if proc.returncode != 0:
                    self.send_json({"error": "Spritesheet build failed.", "output": output}, 500)
                else:
                    self.send_json({"ok": True, "output": output})
            except Exception as exc:
                self.send_json({"error": str(exc)}, 500)
            return

        self.send_response(404)
        self.end_headers()


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--no-browser", action="store_true")
    args = ap.parse_args()

    if not FOOD_JSON.exists():
        raise SystemExit(f"Could not find {FOOD_JSON}")

    url = f"http://127.0.0.1:{args.port}/"
    server = ThreadingHTTPServer(("127.0.0.1", args.port), FoodEditorHandler)
    print(f"MEGU Food Editor running at {url} (Ctrl+C to stop)")
    if not args.no_browser:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()