"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { MATERIALS, type Printer } from "@/lib/types";
import { FINISHES, estimate, filamentsOf, type Filament } from "@/lib/filament";

async function user() {
  const supabase = createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  return { supabase, id: data.user.id };
}
const str = (v: FormDataEntryValue | null) => String(v ?? "").trim();
const num = (v: FormDataEntryValue | null, fallback: number) => (str(v) === "" || isNaN(Number(v)) ? fallback : Number(v));

export async function signIn(formData: FormData) {
  const email = str(formData.get("email"));
  const name = str(formData.get("name"));
  const role = formData.get("role") === "printer" ? "printer" : "customer";
  if (!email) redirect("/login?error=email");
  if (formData.get("agree") !== "on") redirect("/login?error=agree");

  const origin = headers().get("origin") ?? "";
  const { error } = await createClient().auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${origin}/auth/callback`, data: { name: name || "Без имени", role } },
  });
  redirect(error ? "/login?error=send" : "/login?sent=1");
}

export async function signOut() {
  await createClient().auth.signOut();
  redirect("/");
}

export async function setAvailability(available: boolean) {
  const { supabase, id } = await user();
  await supabase.from("printers").update({ is_available: available }).eq("owner_id", id);
  revalidatePath("/", "layout");
}

export async function saveProfile(formData: FormData) {
  const { supabase, id } = await user();
  const name = str(formData.get("name"));
  const city = str(formData.get("city"));
  if (!name || !city) redirect("/cabinet?error=profile");
  // update().select() tells us how many rows were really changed: RLS makes a blocked
  // update succeed with 0 rows, and a missing profile row looks the same.
  const { data: updated, error } = await supabase.from("profiles").update({ name, city }).eq("id", id).select("id");
  if (error) {
    console.error("saveProfile update failed", error);
    redirect(`/cabinet?error=save&code=${encodeURIComponent(error.code ?? "unknown")}`);
  }
  if (!updated?.length) {
    // No profile row yet (signup trigger missed it) — create it.
    const { error: insertError } = await supabase.from("profiles").insert({ id, name, city });
    if (insertError) {
      console.error("saveProfile insert failed", insertError);
      redirect(`/cabinet?error=save&code=${encodeURIComponent(insertError.code ?? "unknown")}`);
    }
  }
  revalidatePath("/", "layout");
  redirect("/cabinet?saved=1");
}

export async function savePrinter(formData: FormData) {
  const { supabase, id } = await user();
  let raw: unknown = [];
  try { raw = JSON.parse(str(formData.get("filaments")) || "[]"); } catch {}
  const optional = (v: unknown) => (v == null || v === "" || !(Number(v) >= 0) ? null : Number(v));
  const filaments: Filament[] = (Array.isArray(raw) ? raw : []).slice(0, 100)
    .filter((f) => f && (MATERIALS as readonly string[]).includes(f.material) && (FINISHES as readonly string[]).includes(f.finish)
      && /^#[0-9a-f]{6}$/i.test(f.hex) && String(f.name ?? "").trim())
    .map((f) => ({ material: f.material, finish: f.finish, hex: f.hex.toLowerCase(), name: String(f.name).trim().slice(0, 40), price: optional(f.price) }));
  const colors = [...new Set(filaments.map((f) => f.hex))];
  const materials = [...new Set(filaments.map((f) => f.material))];
  const prices = filaments.flatMap((f) => (f.price == null ? [] : [f.price]));
  const model = str(formData.get("model"));
  if (!model || !filaments.length) redirect("/cabinet?error=fields");

  const fields = {
    model, has_ams: formData.get("has_ams") === "on",
    bed_x: Math.max(50, num(formData.get("bed_x"), 256)), bed_y: Math.max(50, num(formData.get("bed_y"), 256)), bed_z: Math.max(50, num(formData.get("bed_z"), 256)),
    materials, colors,
    filaments,
    price_per_gram: prices.length ? Math.min(...prices) : null,
    price_per_hour: optional(formData.get("price_per_hour")),
    start_fee: optional(formData.get("start_fee")),
    color_fee: optional(formData.get("color_fee")),
    ams_slots: Math.min(16, Math.max(2, Math.round(num(formData.get("ams_slots"), 4)))),
    district: str(formData.get("district")) || null,
    pickup_address: str(formData.get("pickup_address")) || null,
    allow_feed: formData.get("allow_feed") === "on",
  };
  const { data: existing } = await supabase.from("printers").select("id").eq("owner_id", id).maybeSingle();
  const { error } = existing
    ? await supabase.from("printers").update(fields).eq("id", existing.id)
    : await supabase.from("printers").insert({ ...fields, owner_id: id });
  if (error) {
    console.error("savePrinter failed", error);
    redirect(`/cabinet?error=save&code=${encodeURIComponent(error.code ?? "unknown")}&msg=${encodeURIComponent(error.message.slice(0, 120))}`);
  }
  await supabase.from("profiles").update({ role: "printer" }).eq("id", id);
  revalidatePath("/", "layout");
  redirect("/cabinet?saved=1");
}

export async function placeOrder(formData: FormData): Promise<{ id?: number }> {
  const { supabase, id } = await user();
  const type = ["3mf", "stl", "prompt"].includes(str(formData.get("type"))) ? str(formData.get("type")) : "stl";
  const description = str(formData.get("description"));
  const printer = str(formData.get("printer_id"));
  if (!printer || !description) return {};
  const { data: p } = await supabase.from("printers").select("*").eq("id", printer).maybeSingle<Printer>();
  if (!p || !p.is_available || p.owner_id === id) return {};
  const deadline = str(formData.get("deadline"));
  if (deadline && deadline < new Date().toISOString().slice(0, 10)) return {};
  const colors = formData.getAll("colors").map(String).filter(Boolean);
  const material = str(formData.get("material"));
  const finish = str(formData.get("finish"));
  const stock = filamentsOf(p);
  const available = colors.every((c) => stock.some((f) => f.material === material && f.finish === finish && f.name === c));
  if (!colors.length || !available || (colors.length > 1 && (!p.has_ams || colors.length > (p.ams_slots ?? 4)))) return {};
  const grams = num(formData.get("grams"), 0) > 0 ? num(formData.get("grams"), 0) : null;
  const rates = { filaments: stock, startFee: p.start_fee ?? null, colorFee: p.color_fee ?? null, amsSlots: p.ams_slots ?? 4 };
  const { data } = await supabase.from("orders").insert({
    customer_id: id, printer_id: printer, type, description,
    color: colors.join(" + "), material, finish, grams,
    estimate: grams ? estimate(rates, material, finish, colors, grams) : null,
    deadline: str(formData.get("deadline")) || null, city: str(formData.get("city")) || null,
    show_in_feed: formData.get("show_in_feed") === "on",
  }).select("id").single();
  return { id: data?.id };
}

const NEXT: Record<string, string> = {
  accept: "accepted", confirm: "confirmed", print: "printing", ready: "ready",
  handed: "handed_over", cancel: "cancelled", noshow: "no_show", dispute: "disputed",
};

const RULES: Record<string, { by: "customer" | "printer"; from: string[] }> = {
  accept: { by: "printer", from: ["created"] }, confirm: { by: "customer", from: ["accepted"] },
  print: { by: "printer", from: ["confirmed"] }, ready: { by: "printer", from: ["printing"] },
  handed: { by: "customer", from: ["ready"] }, noshow: { by: "printer", from: ["ready"] },
  dispute: { by: "customer", from: ["no_show"] }, cancel: { by: "customer", from: ["created", "accepted"] },
};

async function parties(supabase: ReturnType<typeof createClient>, orderId: number) {
  const { data } = await supabase.from("orders").select("status, customer_id, ready_at, printers(owner_id)").eq("id", orderId).maybeSingle();
  return data as unknown as { status: string; customer_id: string; ready_at: string | null; printers: { owner_id: string } | null } | null;
}

export async function orderAction(formData: FormData) {
  const { supabase, id: uid } = await user();
  const orderId = Number(formData.get("order_id"));
  const action = str(formData.get("action"));
  const status = NEXT[action];
  if (!orderId || !status) redirect("/orders");
  const o = await parties(supabase, orderId);
  const rule = RULES[action];
  const printerCancel = action === "cancel" && o?.printers?.owner_id === uid && o.status === "created";
  const allowed = o && rule.from.includes(o.status) && (rule.by === "customer" ? o.customer_id : o.printers?.owner_id) === uid
    && (action !== "noshow" || Date.now() > new Date(o.ready_at ?? Date.now()).getTime() + 86400000);
  if (!allowed && !printerCancel) redirect(`/orders/${orderId}?error=status`);
  const patch: Record<string, unknown> = { status };
  if (action === "accept") {
    const price = Number(formData.get("price"));
    if (!(price > 0)) redirect(`/orders/${orderId}?error=price`);
    patch.price = price;
  }
  const { error } = await supabase.from("orders").update(patch).eq("id", orderId).eq("status", o!.status).select("id").single();
  if (error) redirect(`/orders/${orderId}?error=status`);
  if (action === "confirm") {
    await supabase.from("order_messages").insert({ order_id: orderId, author_id: uid, kind: "price_confirm", body: "Подтверждаю цену, цвет и срок" });
  }
  revalidatePath(`/orders/${orderId}`);
  redirect(`/orders/${orderId}`);
}

export async function sendMessage(formData: FormData) {
  const { supabase, id } = await user();
  const orderId = Number(formData.get("order_id"));
  const body = str(formData.get("body"));
  if (body) await supabase.from("order_messages").insert({ order_id: orderId, author_id: id, body });
  revalidatePath(`/orders/${orderId}`);
}

export async function leaveReview(formData: FormData) {
  const { supabase, id } = await user();
  const orderId = Number(formData.get("order_id"));
  const o = await parties(supabase, orderId);
  const about = o?.customer_id === id ? o.printers?.owner_id : o?.printers?.owner_id === id ? o.customer_id : null;
  if (o?.status !== "handed_over" || !about) redirect(`/orders/${orderId}?error=review`);
  const { error } = await supabase.from("reviews").insert({
    order_id: orderId, author_id: id, about_id: about,
    rating: Math.min(5, Math.max(1, num(formData.get("rating"), 5))), body: str(formData.get("body")) || null,
  });
  redirect(error ? `/orders/${orderId}?error=review` : `/orders/${orderId}`);
}

export async function report(formData: FormData) {
  const { supabase } = await user();
  await supabase.from("reports").insert({ target_kind: str(formData.get("kind")), target_id: str(formData.get("target")), reason: str(formData.get("reason")) || null });
  redirect("/?reported=1");
}

export async function deleteFeed(formData: FormData) {
  const { supabase } = await user();
  await supabase.from("feed_items").delete().eq("id", Number(formData.get("id")));
  revalidatePath("/", "layout");
  redirect("/cabinet?saved=1");
}

async function admin() {
  const { supabase, id } = await user();
  const { data } = await supabase.from("profiles").select("is_admin").eq("id", id).maybeSingle();
  if (!data?.is_admin) redirect("/");
  return supabase;
}

export async function adminFeed(formData: FormData) {
  const supabase = await admin();
  const id = Number(formData.get("id"));
  if (formData.get("do") === "approve") await supabase.from("feed_items").update({ approved: true }).eq("id", id);
  else await supabase.from("feed_items").delete().eq("id", id);
  revalidatePath("/", "layout");
  redirect("/admin");
}

export async function adminReport(formData: FormData) {
  const supabase = await admin();
  await supabase.from("reports").delete().eq("id", Number(formData.get("id")));
  redirect("/admin");
}

export async function adminBoost(formData: FormData) {
  const supabase = await admin();
  const days = Math.max(1, num(formData.get("days"), 30));
  await supabase.from("boosts").insert({
    printer_id: str(formData.get("printer_id")), kind: str(formData.get("kind")),
    starts_at: new Date().toISOString(), ends_at: new Date(Date.now() + days * 86400000).toISOString(), paid: true,
  });
  revalidatePath("/", "layout");
  redirect("/admin");
}
