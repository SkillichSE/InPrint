"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { MATERIALS, COLORS } from "@/lib/types";

async function user() {
  const supabase = createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  return { supabase, id: data.user.id };
}
const str = (v: FormDataEntryValue | null) => String(v ?? "").trim();
const num = (v: FormDataEntryValue | null, fallback: number) => (str(v) === "" || isNaN(Number(v)) ? fallback : Number(v));

/** Отправляет письмо со ссылкой для входа. Профиль создаёт триггер в базе. */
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

/** Включает или выключает приём заказов. */
export async function setAvailability(available: boolean) {
  const { supabase, id } = await user();
  await supabase.from("printers").update({ is_available: available }).eq("owner_id", id);
  revalidatePath("/", "layout");
}

/** Имя и город профиля. */
export async function saveProfile(formData: FormData) {
  const { supabase, id } = await user();
  const name = str(formData.get("name"));
  const city = str(formData.get("city"));
  if (!name || !city) redirect("/cabinet?error=profile");
  const { error } = await supabase.from("profiles").update({ name, city }).eq("id", id);
  redirect(error ? "/cabinet?error=save" : "/cabinet?saved=1");
}

/** Создаёт или обновляет профиль принтера и делает пользователя печатником. */
export async function savePrinter(formData: FormData) {
  const { supabase, id } = await user();
  const known = COLORS.map((c) => c.hex as string);
  const colors = formData.getAll("colors").map(String).filter((c) => known.includes(c));
  const materials = formData.getAll("materials").map(String).filter((m) => (MATERIALS as readonly string[]).includes(m));
  const model = str(formData.get("model"));
  if (!model || !colors.length || !materials.length) redirect("/cabinet?error=fields");

  const fields = {
    model, has_ams: formData.get("has_ams") === "on",
    bed_x: num(formData.get("bed_x"), 256), bed_y: num(formData.get("bed_y"), 256), bed_z: num(formData.get("bed_z"), 256),
    materials, colors,
    price_per_gram: formData.get("price_per_gram") === "" ? null : num(formData.get("price_per_gram"), 0),
    price_per_hour: formData.get("price_per_hour") === "" ? null : num(formData.get("price_per_hour"), 0),
    district: str(formData.get("district")) || null,
    pickup_address: str(formData.get("pickup_address")) || null,
    allow_feed: formData.get("allow_feed") === "on",
  };
  const { data: existing } = await supabase.from("printers").select("id").eq("owner_id", id).maybeSingle();
  const { error } = existing
    ? await supabase.from("printers").update(fields).eq("id", existing.id)
    : await supabase.from("printers").insert({ ...fields, owner_id: id });
  if (error) redirect("/cabinet?error=save");
  await supabase.from("profiles").update({ role: "printer" }).eq("id", id);
  revalidatePath("/", "layout");
  redirect("/cabinet?saved=1");
}

/** Новый заказ выбранному печатнику. Файл подключим вместе с R2: пока ссылка или описание. */
export async function createOrder(formData: FormData) {
  const { supabase, id } = await user();
  const type = ["3mf", "stl", "prompt"].includes(str(formData.get("type"))) ? str(formData.get("type")) : "stl";
  const description = str(formData.get("description"));
  if (!str(formData.get("printer_id"))) redirect("/orders/new?error=printer");
  if (!description) redirect(`/orders/new?error=description&printer=${str(formData.get("printer_id"))}`);
  const { data, error } = await supabase.from("orders").insert({
    customer_id: id, printer_id: str(formData.get("printer_id")) || null, type, description,
    color: str(formData.get("color")) || null, material: str(formData.get("material")) || null,
    deadline: str(formData.get("deadline")) || null, city: str(formData.get("city")) || null,
    show_in_feed: formData.get("show_in_feed") === "on",
  }).select("id").single();
  if (error || !data) redirect(`/orders/new?error=save&printer=${str(formData.get("printer_id"))}`);
  redirect(`/orders/${data.id}`);
}

const NEXT: Record<string, string> = {
  accept: "accepted", confirm: "confirmed", print: "printing", ready: "ready",
  handed: "handed_over", cancel: "cancelled", noshow: "no_show", dispute: "disputed",
};

/** Переход статуса. Кто и что может, решает триггер guard_order в базе. */
export async function orderAction(formData: FormData) {
  const { supabase, id: uid } = await user();
  const orderId = Number(formData.get("order_id"));
  const action = str(formData.get("action"));
  const status = NEXT[action];
  if (!orderId || !status) redirect("/orders");
  const patch: Record<string, unknown> = { status };
  if (action === "accept") {
    const price = Number(formData.get("price"));
    if (!(price > 0)) redirect(`/orders/${orderId}?error=price`);
    patch.price = price;
  }
  const { error } = await supabase.from("orders").update(patch).eq("id", orderId);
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
  const { error } = await supabase.from("reviews").insert({
    order_id: orderId, author_id: id, about_id: str(formData.get("about_id")),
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
