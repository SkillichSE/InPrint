import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { COLORS, activeBoosts, type Printer } from "@/lib/types";
import PrinterCard from "@/components/PrinterCard";

type Search = { q?: string; all?: string; ams?: string; material?: string; color?: string; bed?: string; city?: string };

/** Ссылка-фильтр: повторное нажатие снимает фильтр. Состояние живёт в адресе. */
function chipHref(current: Search, key: keyof Search, value: string) {
  const next = { ...current } as Record<string, string | undefined>;
  next[key] = next[key] === value ? undefined : value;
  const qs = new URLSearchParams(Object.entries(next).filter(([, v]) => v) as [string, string][]).toString();
  return qs ? `/printers?${qs}` : "/printers";
}

export default async function Printers({ searchParams }: { searchParams: Search }) {
  const supabase = createClient();
  const onlyAvailable = searchParams.all !== "1";

  let query = supabase.from("printers").select("*, profiles(name, city), boosts(kind, starts_at, ends_at)").order("is_available", { ascending: false });
  if (onlyAvailable) query = query.eq("is_available", true);
  if (searchParams.ams) query = query.eq("has_ams", true);
  if (searchParams.material) query = query.contains("materials", [searchParams.material]);
  if (searchParams.color) query = query.contains("colors", [searchParams.color]);
  if (searchParams.bed) query = query.gte("bed_x", Number(searchParams.bed)).gte("bed_y", Number(searchParams.bed));

  const [{ data: printers }, { data: ratingRows }, { data: cities }] = await Promise.all([
    query.returns<Printer[]>(),
    supabase.from("printer_ratings").select("about_id, average, count"),
    supabase.from("profiles").select("city"),
  ]);
  const ratings = new Map((ratingRows ?? []).map((r) => [r.about_id as string, { average: r.average as number, count: r.count as number }]));
  const cityList = [...new Set((cities ?? []).map((c) => c.city as string))].sort();

  const needle = searchParams.q?.toLowerCase().trim();
  const rank = (p: Printer) => (activeBoosts(p).includes("pinned") ? 2 : activeBoosts(p).includes("top") ? 1 : 0);
  const list = (printers ?? []).sort((a, b) => rank(b) - rank(a)).filter(
    (p) => (!searchParams.city || p.profiles?.city === searchParams.city) &&
      (!needle || `${p.profiles?.name} ${p.model} ${p.district ?? ""}`.toLowerCase().includes(needle)),
  );

  const chip = (key: keyof Search, value: string, label: string) => (
    <Link key={label} scroll={false} href={chipHref(searchParams, key, value)} className={searchParams[key] === value ? "chip on" : "chip"}>{label}</Link>
  );

  return (
    <>
      <h1>Печатники</h1>
      <div className="catalog">
        <aside className="filters">
          <div>{chip("all", "1", "Включая занятых")}</div>
          {!!cityList.length && <div><h3>Город</h3>{cityList.map((c) => chip("city", c, c))}</div>}
          <div><h3>Материал</h3>{["PLA", "PETG", "ABS", "TPU"].map((m) => chip("material", m, m))}</div>
          <div>
            <h3>Цвет</h3>
            {COLORS.map((c) => (
              <Link key={c.hex} scroll={false} href={chipHref(searchParams, "color", c.hex)} title={c.name} aria-label={c.name}
                className={searchParams.color === c.hex ? "color on" : "color"} style={{ background: c.hex }} />
            ))}
          </div>
          <div><h3>Принтер</h3>{chip("ams", "1", "AMS")}{chip("bed", "250", "Стол от 250 мм")}</div>
          <Link href="/printers" scroll={false} className="muted">Сбросить фильтры</Link>
        </aside>

        <section>
          <h2>Печатники: {list.length}</h2>
          {list.length ? (
            <div className="grid">{list.map((p) => <PrinterCard key={p.id} printer={p} rating={ratings.get(p.owner_id)} />)}</div>
          ) : (
            <div className="panel empty">
              <h2>Подходящих печатников нет</h2>
              <p>Сбросьте фильтры или станьте печатником сами.</p>
              <Link href="/cabinet" className="btn">Стать печатником</Link>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
