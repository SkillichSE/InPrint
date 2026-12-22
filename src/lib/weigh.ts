import * as THREE from "three";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import { DOMParser } from "@xmldom/xmldom";
import { createClient } from "@supabase/supabase-js";
import { parse3mf } from "./threemf";
import { meshVolume } from "./volume";
import { estimate, filamentsOf, gramsFor } from "./filament";
import type { Printer } from "./types";

/** Считает вес по загруженному файлу на сервере: числам из браузера не верим. */
export async function weighOrder(orderId: number, buffer: ArrayBuffer, format: string) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return console.error("weighOrder: нет SUPABASE_SERVICE_ROLE_KEY, вес не посчитан");
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key);
  (globalThis as any).DOMParser ??= DOMParser;
  const model = format === "stl" ? new THREE.Mesh(new STLLoader().parse(buffer)) : parse3mf(buffer, "#888888").model;
  const cm3 = meshVolume(model) / 1000;
  const { data: o } = await db.from("orders").select("material, finish, color, description, printer_id").eq("id", orderId).single();
  if (!o || !(cm3 > 0)) return;
  const quantity = Math.min(500, Number(/Количество: (\d+) шт\.$/.exec(o.description ?? "")?.[1] ?? 1));
  const grams = gramsFor(cm3, o.material) * quantity;
  const { data: p } = await db.from("printers").select("*").eq("id", o.printer_id).single<Printer>();
  const price = p && estimate({ filaments: filamentsOf(p), startFee: p.start_fee ?? null, colorFee: p.color_fee ?? null, amsSlots: p.ams_slots ?? 4 },
    o.material, o.finish, String(o.color).split(" + "), grams);
  const { error } = await db.from("orders").update({ grams, estimate: price ?? null }).eq("id", orderId);
  if (error) console.error("weighOrder update failed", error);
}
