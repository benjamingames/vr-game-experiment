// Sphere Tag: player state (coins, owned items, current look). Saved to localStorage when possible.
import { ALL_ITEMS, FACES, itemById } from './items.js';

// TESTING: infinite Sphere Coins. Set to false for a real economy (start with START_COINS).
export const INFINITE_COINS = true;
const START_COINS = 500;
const KEY = 'sphere-tag-save-v1';

const free = id => ALL_ITEMS.filter(i => i.price === 0).map(i => i.id).includes(id);

export const state = {
  coins: START_COINS,
  owned: new Set(ALL_ITEMS.filter(i => i.price === 0).map(i => i.id)),
  faces: new Set(['smile']),
  look: { color: [0.96, 0.58, 0.2], hat: 'cap', shirt: 'redtee', glasses: null, extra: null, face: 'smile' },
  map: 'forest',
  listeners: new Set(),
};

export function onChange(fn) { state.listeners.add(fn); return () => state.listeners.delete(fn); }
function emit() { save(); for (const fn of state.listeners) fn(state); }

export function coinText() { return INFINITE_COINS ? '∞' : String(state.coins); }
export function canAfford(price) { return INFINITE_COINS || state.coins >= price; }
function spend(price) { if (!INFINITE_COINS) state.coins -= price; }

export function owns(id) { return state.owned.has(id); }
export function equipped(slot) { return state.look[slot]; }

export function buy(id) {
  const it = itemById[id]; if (!it) return { ok: false, msg: 'Unknown item' };
  if (state.owned.has(id)) return { ok: false, msg: 'You already own this' };
  if (!canAfford(it.price)) return { ok: false, msg: 'Not enough Sphere Coins' };
  spend(it.price); state.owned.add(id); emit();
  return { ok: true, msg: 'Bought ' + it.name + '!' };
}

export function toggleEquip(id) {
  const it = itemById[id]; if (!it || !state.owned.has(id)) return false;
  state.look[it.slot] = state.look[it.slot] === id ? null : id;
  emit(); return true;
}

export function setColor(rgb) { state.look.color = rgb.map(v => Math.max(0, Math.min(1, v))); emit(); }
export function setFace(id) { if (!state.faces.has(id)) return false; state.look.face = id; emit(); return true; }
export function setMap(m) { state.map = m; save(); }

export const FACE_PRICE = 50;
// Buy a random face you do not own yet. Returns { ok, face?, msg }
export function rollFace() {
  const pool = FACES.filter(f => !state.faces.has(f.id));
  if (!pool.length) return { ok: false, msg: 'You own every face!' };
  if (!canAfford(FACE_PRICE)) return { ok: false, msg: 'Not enough Sphere Coins' };
  spend(FACE_PRICE);
  const f = pool[Math.floor(Math.random() * pool.length)];
  state.faces.add(f.id); state.look.face = f.id; emit();
  return { ok: true, face: f, msg: 'New face: ' + f.name + '!' };
}

export function load() {
  try {
    const raw = localStorage.getItem(KEY); if (!raw) return;
    const s = JSON.parse(raw);
    if (Array.isArray(s.owned)) for (const id of s.owned) if (itemById[id]) state.owned.add(id);
    if (Array.isArray(s.faces)) for (const id of s.faces) if (FACES.find(f => f.id === id)) state.faces.add(id);
    if (s.look) {
      const l = s.look;
      if (Array.isArray(l.color) && l.color.length === 3) state.look.color = l.color.map(Number);
      for (const slot of ['hat', 'shirt', 'glasses', 'extra']) if (l[slot] === null || (itemById[l[slot]] && state.owned.has(l[slot]))) state.look[slot] = l[slot];
      if (state.faces.has(l.face)) state.look.face = l.face;
    }
    if (typeof s.coins === 'number') state.coins = s.coins;
    if (typeof s.map === 'string') state.map = s.map;
  } catch (e) { /* storage unavailable: play without saving */ }
}

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ owned: [...state.owned], faces: [...state.faces], look: state.look, coins: state.coins, map: state.map }));
  } catch (e) { /* ignore */ }
}

export function resetSave() { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } }
