import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { COLORS, MATERIALS, activeBoosts, type Printer } from "@/lib/types";
import PrinterCard from "@/components/PrinterCard";
import Spool from "@/components/Spool";
import { filamentsOf } from "@/lib/filament";

type Search = { q?: string; all?: string; ams?: string; material?: string; color?: string; bed?: string; city?: string };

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
  if (searchParams.bed) query = query.gte("bed_x", Number(searchParams.bed)).gte("bed_y", Number(searchParams.bed));

  const [{ data: printers }, { data: ratingRows }, { data: everyone }] = await Promise.all([
    query.returns<Printer[]>(),
    supabase.from("printer_ratings").select("about_id, average, count"),
    supabase.from("printers").select("*, profiles(name, city)").returns<Printer[]>(),
  ]);
  const ratings = new Map((ratingRows ?? []).map((r) => [r.about_id as string, { average: r.average as number, count: r.count as number }]));
  const cityList = [...new Set((everyone ?? []).flatMap((p) => p.profiles?.city || []))].sort();
  // В фильтре только пластик, который реально есть у печатников
  const stock = (everyone ?? []).flatMap(filamentsOf);
  const materials = MATERIALS.filter((m) => stock.some((f) => f.material === m));
  const colors = [...new Map(stock.map((f) => [f.hex, COLORS.find((c) => c.hex === f.hex)?.name ?? f.name]))];
  // Материал и цвет должны совпасть на одной катушке
  const hasSpool = (p: Printer) => (!searchParams.material && !searchParams.color) || filamentsOf(p).some(
    (f) => (!searchParams.material || f.material === searchParams.material) && (!searchParams.color || f.hex === searchParams.color),
  );

  const needle = searchParams.q?.toLowerCase().trim();
  const rank = (p: Printer) => (activeBoosts(p).includes("pinned") ? 2 : activeBoosts(p).includes("top") ? 1 : 0);
  const list = (printers ?? []).sort((a, b) => rank(b) - rank(a)).filter(
    (p) => hasSpool(p) && (!searchParams.city || p.profiles?.city === searchParams.city) &&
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
          <div><h3>Материал</h3>{materials.map((m) => chip("material", m, m))}</div>
          <div>
            <h3>Цвет</h3>
            <div className="reels">
              {colors.map(([hex, name]) => (
                <Link key={hex} scroll={false} href={chipHref(searchParams, "color", hex)} aria-current={searchParams.color === hex}
                  className={searchParams.color === hex ? "reel-btn on" : "reel-btn"}><Spool hex={hex} />{name}</Link>
              ))}
            </div>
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
