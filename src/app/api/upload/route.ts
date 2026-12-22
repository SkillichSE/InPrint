import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createClient } from "@/lib/supabase/server";
import { objectSize, presignPut, readObject } from "@/lib/r2";
import { weighOrder } from "@/lib/weigh";

const MAX_MODEL = 30 * 1024 * 1024;
const MAX_PHOTO = 1024 * 1024;

// POST выдаёт ссылку на загрузку, PUT записывает файл в базу, когда он уже лежит в хранилище
export const POST = (request: Request) => handle(request, false);
export const PUT = (request: Request) => handle(request, true);

async function handle(request: Request, commit: boolean) {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "auth" }, { status: 401 });

  const body = await request.json();
  const { kind, orderId, name, type, meta } = body;
  let size: number = body.size;
  const id = randomUUID();
  const own = (prefix: string, ext: string) => new RegExp(`^${prefix}/[0-9a-f-]{36}\\.${ext}$`).test(String(body.key));
  if (commit) {
    const real = await objectSize(String(body.key));
    if (real == null) return NextResponse.json({ error: "missing" }, { status: 400 });
    size = real;
  }
  const link = async (key: string, contentType: string) => NextResponse.json({ url: await presignPut(key, contentType, size), key });
  const done = () => NextResponse.json({ ok: true });
  const bad = () => NextResponse.json({ error: "db" }, { status: 403 });
  if (!Number.isInteger(size) || size <= 0) return NextResponse.json({ error: "size" }, { status: 400 });
  if (kind === "model" || kind === "result_photo") {
    const { data: o } = await supabase.from("orders").select("status, customer_id, printers(owner_id)").eq("id", Number(orderId)).maybeSingle<any>();
    const ok = kind === "model" ? o?.customer_id === auth.user.id && o.status === "created"
      : o?.printers?.owner_id === auth.user.id && ["printing", "ready"].includes(o.status);
    if (!ok) return NextResponse.json({ error: "db" }, { status: 403 });
  }

  if (kind === "printer_photo") {
    if (size > MAX_PHOTO || !/^image\/(webp|jpeg|png)$/.test(type)) return NextResponse.json({ error: "photo" }, { status: 400 });
    if (!commit) return link(`printers/${auth.user.id}/${id}.webp`, type);
    if (!own(`printers/${auth.user.id}`, "webp")) return bad();
    const { error } = await supabase.from("printers").update({ photo_key: body.key }).eq("owner_id", auth.user.id);
    return error ? bad() : done();
  }

  if (kind === "portfolio") {
    if (size > MAX_PHOTO || !/^image\//.test(type)) return NextResponse.json({ error: "photo" }, { status: 400 });
    const title = String(meta?.title ?? "").trim();
    if (!title || meta?.own_work !== true || !String(meta?.license ?? "").trim()) return NextResponse.json({ error: "meta" }, { status: 400 });
    const { data: printer } = await supabase.from("printers").select("id, materials").eq("owner_id", auth.user.id).maybeSingle();
    if (!printer) return NextResponse.json({ error: "db" }, { status: 403 });
    if (!commit) return link(`feed/${auth.user.id}/${id}.webp`, type);
    if (!own(`feed/${auth.user.id}`, "webp")) return bad();
    const { data: saved } = await supabase.from("feed_items").select("id").eq("photo_key", body.key).limit(1);
    if (saved?.length) return done();
    const { error } = await supabase.from("feed_items").insert({
      source: "portfolio", author_id: auth.user.id, printer_id: printer.id, photo_key: body.key, title,
      material: meta.material || printer.materials[0], license: meta.license, model_author: meta.model_author || null, own_work: true,
    });
    return error ? bad() : done();
  }

  if (kind === "result_photo") {
    if (size > MAX_PHOTO || !/^image\//.test(type)) return NextResponse.json({ error: "photo" }, { status: 400 });
    if (!commit) return link(`results/${Number(orderId)}/${id}.webp`, type);
    if (!own(`results/${Number(orderId)}`, "webp")) return bad();
    return record("webp");
  }

  if (kind === "model") {
    const ext = String(name).split(".").pop()?.toLowerCase();
    if (ext !== "stl" && ext !== "3mf") return NextResponse.json({ error: "format" }, { status: 400 });
    if (size > MAX_MODEL) return NextResponse.json({ error: "size" }, { status: 400 });
    if (!commit) return link(`models/${Number(orderId)}/${id}.${ext}`, "application/octet-stream");
    if (!own(`models/${Number(orderId)}`, ext)) return bad();
    const res = await record(ext);
    // Ошибка расчёта веса не должна отменять уже принятый файл
    if (res.ok) await readObject(body.key).then((b) => weighOrder(Number(orderId), b, ext)).catch((e) => console.error("weigh failed", e));
    return res;
  }
  return NextResponse.json({ error: "kind" }, { status: 400 });

  async function record(format: string) {
    const { data: saved } = await supabase.from("order_files").select("id").eq("r2_key", body.key).limit(1);
    if (saved?.length) return done();
    const { error } = await supabase.from("order_files").insert({ order_id: Number(orderId), kind, r2_key: body.key, format, size_bytes: size });
    return error ? bad() : done();
  }
}
