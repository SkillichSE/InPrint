import { COLORS, type Printer } from "./types";

export type Filament = { material: string; finish: string; hex: string; name: string; price: number | null };

export const FINISHES = [
  "Обычный", "Матовый", "Шёлк", "Прозрачный", "С блёстками", "Мрамор", "Под дерево", "Карбон", "Светящийся",
] as const;

const DENSITY: Record<string, number> = { PLA: 1.24, PETG: 1.27, ABS: 1.04, ASA: 1.07, TPU: 1.21, PA: 1.14, PC: 1.2 };
const FILL = 0.4;
export const gramsFor = (cm3: number, material: string) => Math.max(1, Math.round(cm3 * (DENSITY[material] ?? 1.2) * FILL));

export const filamentKey = (f: Filament) => `${f.material}|${f.finish}|${f.hex}|${f.name}`;

export function filamentsOf(p: Pick<Printer, "filaments" | "materials" | "colors" | "price_per_gram">): Filament[] {
  if (p.filaments?.length) return p.filaments;
  return p.materials.flatMap((material) => p.colors.map((hex) => ({
    material, finish: FINISHES[0], hex, name: COLORS.find((c) => c.hex === hex)?.name ?? hex, price: p.price_per_gram,
  })));
}

export type Rates = { filaments: Filament[]; startFee: number | null; colorFee: number | null; amsSlots: number };

export function estimate(r: Rates, material: string, finish: string, colors: string[], grams: number): number | null {
  const picked = colors.map((n) => r.filaments.find((f) => f.material === material && f.finish === finish && f.name === n));
  if (!picked.length || picked.some((f) => !f || f.price == null)) return null;
  const perGram = picked.reduce((s, f) => s + f!.price!, 0) / picked.length;
  return Math.round(perGram * grams + (r.startFee ?? 0) + (r.colorFee ?? 0) * (colors.length - 1));
}

export function swatch(hex: string, finish: string): string {
  const c = /^#[0-9a-f]{6}$/i.test(hex) ? hex : "#888888";
  switch (finish) {
    case "Шёлк": return `linear-gradient(135deg, ${c} 25%, #fff 48%, ${c} 70%)`;
    case "Прозрачный": return `linear-gradient(135deg, ${c}55, ${c}aa), repeating-conic-gradient(#bbb 0 25%, #fff 0 50%) 0 0 / 10px 10px`;
    case "С блёстками": return `radial-gradient(#fff 1px, transparent 1.6px) 0 0 / 7px 7px, ${c}`;
    case "Мрамор": return `linear-gradient(115deg, transparent 40%, #fff9 45%, transparent 52%, #0006 68%, transparent 72%), ${c}`;
    case "Под дерево": return `repeating-linear-gradient(95deg, ${c} 0 4px, #0004 4px 6px)`;
    case "Карбон": return `repeating-linear-gradient(45deg, #0006 0 3px, transparent 3px 6px), ${c}`;
    case "Светящийся": return `radial-gradient(circle, #eaffd0, ${c} 75%)`;
    case "Обычный": return `radial-gradient(circle at 32% 28%, #fff8, transparent 45%), ${c}`;
    default: return c;
  }
}

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) || 0);
const distance = (a: string, b: string) => {
  const x = rgb(a), y = rgb(b);
  return 2 * (x[0] - y[0]) ** 2 + 4 * (x[1] - y[1]) ** 2 + 3 * (x[2] - y[2]) ** 2;
};
/** Для каждого цвета из файла берёт самый похожий ещё не занятый цвет из наличия. */
export function nearestShades(hexes: string[], shades: Filament[]): string[] {
  const free = [...shades];
  return hexes.flatMap((hex) => {
    if (!free.length) return [];
    const best = free.reduce((a, b) => (distance(b.hex, hex) < distance(a.hex, hex) ? b : a));
    free.splice(free.indexOf(best), 1);
    return [best.name];
  });
}
