import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createClient } from "@/lib/supabase/server";
import { presignPut } from "@/lib/r2";

const MAX_MODEL = 30 * 1024 * 1024;
const MAX_PHOTO = 1024 * 1024;

export async function POST(request: Request) {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "auth" }, { status: 401 });

  const { kind, orderId, name, size, type, meta } = await request.json();
  const id = randomUUID();
  if (!Number.isInteger(size) || size <= 0) return NextResponse.json({ error: "size" }, { status: 400 });
  if (kind === "model" || kind === "result_photo") {
    const { data: o } = await supabase.from("orders").select("status, customer_id, printers(owner_id)").eq("id", Number(orderId)).maybeSingle<any>();
    const ok = kind === "model" ? o?.customer_id === auth.user.id && o.status === "created"
      : o?.printers?.owner_id === auth.user.id && ["printing", "ready"].includes(o.status);
    if (!ok) return NextResponse.json({ error: "db" }, { status: 403 });
  }

  if (kind === "printer_photo") {
    if (size > MAX_PHOTO || !/^image\/(webp|jpeg|png)$/.test(type)) return NextResponse.json({ error: "photo" }, { status: 400 });
    const key = `printers/${auth.user.id}/${id}.webp`;
    const { error } = await supabase.from("printers").update({ photo_key: key }).eq("owner_id", auth.user.id);
    if (error) return NextResponse.json({ error: "db" }, { status: 403 });
    return NextResponse.json({ url: await presignPut(key, type, size) });
  }

  if (kind === "portfolio") {
    if (size > MAX_PHOTO || !/^image\//.test(type)) return NextResponse.json({ error: "photo" }, { status: 400 });
    const title = String(meta?.title ?? "").trim();
    if (!title || meta?.own_work !== true || !String(meta?.license ?? "").trim()) return NextResponse.json({ error: "meta" }, { status: 400 });
    const { data: printer } = await supabase.from("printers").select("id, materials").eq("owner_id", auth.user.id).maybeSingle();
    if (!printer) return NextResponse.json({ error: "db" }, { status: 403 });
    const key = `feed/${auth.user.id}/${id}.webp`;
    const { error } = await supabase.from("feed_items").insert({
      source: "portfolio", author_id: auth.user.id, printer_id: printer.id, photo_key: key, title,
      material: meta.material || printer.materials[0], license: meta.license, model_author: meta.model_author || null, own_work: true,
    });
    if (error) return NextResponse.json({ error: "db" }, { status: 403 });
    return NextResponse.json({ url: await presignPut(key, type, size) });
  }

  if (kind === "result_photo") {
    if (size > MAX_PHOTO || !/^image\//.test(type)) return NextResponse.json({ error: "photo" }, { status: 400 });
    const key = `results/${orderId}/${id}.webp`;
    const { error } = await supabase.from("order_files").insert({ order_id: orderId, kind, r2_key: key, format: "webp", size_bytes: size });
    if (error) return NextResponse.json({ error: "db" }, { status: 403 });
    return NextResponse.json({ url: await presignPut(key, type, size) });
  }

  if (kind === "model") {
    const ext = String(name).split(".").pop()?.toLowerCase();
    if (ext !== "stl" && ext !== "3mf") return NextResponse.json({ error: "format" }, { status: 400 });
    if (size > MAX_MODEL) return NextResponse.json({ error: "size" }, { status: 400 });
    const key = `models/${orderId}/${id}.${ext}`;
    const { error } = await supabase.from("order_files").insert({ order_id: orderId, kind, r2_key: key, format: ext, size_bytes: size });
    if (error) return NextResponse.json({ error: "db" }, { status: 403 });
    return NextResponse.json({ url: await presignPut(key, "application/octet-stream", size) });
  }
  return NextResponse.json({ error: "kind" }, { status: 400 });
}
