import { createClient } from "@/lib/supabase/server";
import { BOOST_LABEL, activeBoosts, type Printer } from "@/lib/types";
import { photoUrl } from "@/lib/r2";
import OrderForm from "./OrderForm";
import { filamentsOf } from "@/lib/filament";

export type OrderParams = { printer?: string; type?: string; like?: string };

/** Загружает свободных печатников и отдаёт форме только то, что ей нужно. */
export default async function OrderSection({ params }: { params: OrderParams }) {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  const uid = auth.user?.id;

  let query = supabase.from("printers").select("*, profiles(name, city), boosts(kind, starts_at, ends_at)").eq("is_available", true);
  if (uid) query = query.neq("owner_id", uid);

  const [{ data: printers }, { data: profile }, { data: ratingRows }, { data: like }] = await Promise.all([
    query.returns<Printer[]>(),
    uid ? supabase.from("profiles").select("city").eq("id", uid).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("printer_ratings").select("about_id, average, count"),
    params.like
      ? supabase.from("feed_items").select("title, material, printer_id").eq("id", Number(params.like)).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const ratings = new Map((ratingRows ?? []).map((r) => [r.about_id as string, { average: r.average as number, count: r.count as number }]));
  // Платное продвижение поднимает печатника в списке
  const rank = (p: Printer) => (activeBoosts(p).includes("pinned") ? 2 : activeBoosts(p).includes("top") ? 1 : 0);
  const options = (printers ?? []).sort((a, b) => rank(b) - rank(a)).map((p) => ({
    id: p.id, name: p.profiles?.name ?? "Печатник", model: p.model, city: p.profiles?.city ?? "",
    photo: photoUrl(p.photo_key), badges: activeBoosts(p).map((k) => BOOST_LABEL[k]),
    filaments: filamentsOf(p), amsSlots: p.has_ams ? p.ams_slots ?? 4 : 1,
    startFee: p.start_fee ?? null, colorFee: p.color_fee ?? null, hourFee: p.price_per_hour, rating: ratings.get(p.owner_id) ?? null,
  }));
  const type = ["stl", "3mf", "prompt"].includes(params.type ?? "") ? params.type : undefined;

  return (
    <OrderForm key={`${params.printer}-${type}-${params.like}`} printers={options} guest={!uid}
      city={profile?.city} printerId={params.printer} type={type} like={like} />
  );
}
