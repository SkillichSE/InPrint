import * as THREE from "three";
import { unzipSync, strFromU8 } from "fflate";

export type FileSpool = { hex: string; type: string; preset: string };

const UNITS: Record<string, number> = { micron: 0.001, millimeter: 1, centimeter: 10, inch: 25.4, foot: 304.8, meter: 1000 };
const tags = (el: Document | Element, name: string) => Array.from(el.getElementsByTagName(name));
const attr = (el: Element, name: string) => el.getAttribute(name) ?? "";

/** Краска Bambu/Orca/Prusa: дерево деления треугольника. Берём экструдер с наибольшей площадью. */
export function paintStates(code: string): number[] {
  let i = code.length - 1;
  const area = new Map<number, number>();
  const read = (part: number) => {
    const n = i >= 0 ? parseInt(code[i--], 16) : 0;
    const split = n & 3;
    if (split) { for (let k = 0; k <= split; k++) read(part / (split + 1)); return; }
    let state = n >> 2;
    if (state === 3) state = 3 + parseInt(code[i--] ?? "0", 16);
    area.set(state, (area.get(state) ?? 0) + part);
  };
  read(1);
  return [...area].sort((a, b) => b[1] - a[1]).map(([state]) => state);
}

function matrix(text: string) {
  const m = new THREE.Matrix4();
  const v = text.trim().split(/\s+/).map(Number);
  if (v.length === 12) m.set(v[0], v[3], v[6], v[9], v[1], v[4], v[7], v[10], v[2], v[5], v[8], v[11], 0, 0, 0, 1);
  return m;
}

export function parse3mf(buffer: ArrayBuffer, fallback: string) {
  const zip = unzipSync(new Uint8Array(buffer));
  const text = (name: string) => (zip[name] ? strFromU8(zip[name]) : "");
  const xml = (s: string) => new DOMParser().parseFromString(s, "application/xml");

  // Цвета катушек из настроек слайсера
  let spools: string[] = [], types: string[] = [], presets: string[] = [];
  try {
    const cfg = JSON.parse(text("Metadata/project_settings.config"));
    spools = cfg.filament_colour ?? [];
    types = cfg.filament_type ?? [];
    presets = cfg.filament_settings_id ?? [];
  } catch {}
  if (!spools.length) {
    const prusa = text("Metadata/Slic3r_PE.config").match(/(?:extruder|filament)_colour = (#.+)/);
    spools = prusa?.[1].split(";") ?? [];
    types = text("Metadata/Slic3r_PE.config").match(/filament_type = (.+)/)?.[1].split(";") ?? [];
  }
  // Назначение экструдеров объектам и частям
  const extruder = new Map<string, number>();
  const own = (el: Element) => tags(el, "metadata").find((m) => m.parentNode === el && attr(m, "key") === "extruder");
  for (const o of tags(xml(text("Metadata/model_settings.config") || "<config/>"), "object")) {
    const base = own(o);
    if (base) extruder.set(attr(o, "id"), Number(attr(base, "value")));
    for (const p of tags(o, "part")) {
      const e = own(p) ?? base;
      if (e) extruder.set(`${attr(o, "id")}/${attr(p, "id")}`, Number(attr(e, "value")));
    }
  }

  const root = Object.keys(zip).find((n) => /^3D\/[^/]+\.model$/i.test(n));
  if (!root) throw new Error("no model");
  const docs = new Map<string, Document>();
  const doc = (name: string) => docs.get(name) ?? docs.set(name, xml(text(name))).get(name)!;
  const group = new THREE.Group();
  let colored = false;
  const color = new THREE.Color();
  // Только те цвета, которыми модель реально напечатается, а не все заправленные катушки
  const used = new Map<string, FileSpool>();
  const use = (hex: string, n?: number) => {
    const key = hex.slice(0, 7).toLowerCase();
    if (!used.has(key)) used.set(key, { hex: key, type: n ? types[n - 1] ?? "" : "", preset: n ? presets[n - 1] ?? "" : "" });
  };

  function add(path: string, id: string, transform: THREE.Matrix4, top: string, ext: number) {
    const d = doc(path);
    const object = tags(d, "object").find((o) => attr(o, "id") === id);
    if (!object) return;
    for (const c of tags(object, "component")) {
      const child = attr(c, "objectid");
      add(attr(c, "p:path").replace(/^\//, "") || path, child, transform.clone().multiply(matrix(attr(c, "transform"))), top, extruder.get(`${top}/${child}`) ?? ext);
    }
    const points = tags(object, "vertex").map((v) => [Number(attr(v, "x")), Number(attr(v, "y")), Number(attr(v, "z"))]);
    if (!points.length) return;
    const palettes = new Map<string, string[]>();
    for (const g of tags(d, "basematerials")) palettes.set(attr(g, "id"), tags(g, "base").map((b) => attr(b, "displaycolor")));
    for (const g of [...tags(d, "m:colorgroup"), ...tags(d, "colorgroup")]) {
      palettes.set(attr(g, "id"), [...tags(g, "m:color"), ...tags(g, "color")].map((c) => attr(c, "color")));
    }
    const positions: number[] = [], colors: number[] = [];
    for (const t of tags(object, "triangle")) {
      const paint = attr(t, "paint_color") || attr(t, "slic3rpe:mmu_segmentation");
      const states = paint ? paintStates(paint).map((s) => s || ext) : [ext];
      const spool = spools[states[0] - 1];
      const palette = palettes.get(attr(t, "pid") || attr(object, "pid"));
      const p1 = Number(attr(t, "p1") || attr(object, "pindex") || 0);
      ["v1", "v2", "v3"].forEach((key, k) => {
        positions.push(...points[Number(attr(t, key))]);
        const hex = palette?.[Number(attr(t, `p${k + 1}`) || p1)] || spool;
        if (hex) colored = true;
        if (palette?.[Number(attr(t, `p${k + 1}`) || p1)]) use(hex);
        else states.forEach((s) => spools[s - 1] && use(spools[s - 1], s));
        color.set((hex || fallback).slice(0, 7));
        colors.push(color.r, color.g, color.b);
      });
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.applyMatrix4(transform);
    group.add(new THREE.Mesh(geometry));
  }

  const main = doc(root);
  const scale = UNITS[attr(main.documentElement, "unit")] ?? 1;
  for (const item of tags(main, "item")) {
    const id = attr(item, "objectid");
    add(attr(item, "p:path").replace(/^\//, "") || root, id, matrix(attr(item, "transform")), id, extruder.get(id) ?? 1);
  }
  if (!group.children.length) throw new Error("empty");
  group.scale.setScalar(scale);
  return { model: group, colored, spools: [...used.values()] };
}
