import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { COLORS, activeBoosts, type FeedItem, type Printer } from "@/lib/types";
import PrinterCard from "@/components/PrinterCard";
import FeedCard from "@/components/FeedCard";

type Search = { q?: string; all?: string; ams?: string; material?: string; color?: string; bed?: string; city?: string; reported?: string };

/** Ссылка-фильтр: повторное нажатие снимает фильтр. Состояние живёт в адресе. */
function chipHref(current: Search, key: keyof Search, value: string) {
  const next = { ...current, reported: undefined } as Record<string, string | undefined>;
  next[key] = next[key] === value ? undefined : value;
  const qs = new URLSearchParams(Object.entries(next).filter(([, v]) => v) as [string, string][]).toString();
  return qs ? `/?${qs}` : "/";
}

export default async function Home({ searchParams }: { searchParams: Search }) {
  const supabase = createClient();
  const onlyAvailable = searchParams.all !== "1";

  let query = supabase.from("printers").select("*, profiles(name, city), boosts(kind, starts_at, ends_at)").order("is_available", { ascending: false });
  if (onlyAvailable) query = query.eq("is_available", true);
  if (searchParams.ams) query = query.eq("has_ams", true);
  if (searchParams.material) query = query.contains("materials", [searchParams.material]);
  if (searchParams.color) query = query.contains("colors", [searchParams.color]);
  if (searchParams.bed) query = query.gte("bed_x", Number(searchParams.bed)).gte("bed_y", Number(searchParams.bed));

  const [{ data: printers }, { data: ratingRows }, { data: cities }, { data: feed }] = await Promise.all([
    query.returns<Printer[]>(),
    supabase.from("printer_ratings").select("about_id, average, count"),
    supabase.from("profiles").select("city"),
    supabase.from("feed_items").select("*, printers(model, colors, profiles(name, city))").eq("approved", true).order("id", { ascending: false }).limit(12).returns<FeedItem[]>(),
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
      <section className="banner">
        <video src={`${process.env.NEXT_PUBLIC_R2_PUBLIC_URL}/hero.mp4`} autoPlay loop muted playsInline />
        <div className="banner-text">
          <h1>Напечатаем вашу модель рядом с вами</h1>
          <p>Оплата печатнику на месте, без комиссии.</p>
          <div className="hero">
            <Link href="/orders/new" className="btn">Загрузить модель</Link>
            <Link href="/orders/new?type=prompt" className="btn ghost">Заказать моделирование</Link>
          </div>
        </div>
      </section>

      <ol className="steps">
        <li><strong>Загрузите модель</strong><span>Или опишите, что нужно смоделировать</span></li>
        <li><strong>Договоритесь в чате</strong><span>Цена, цвет, материал и срок</span></li>
        <li><strong>Заберите изделие</strong><span>И заплатите при получении</span></li>
      </ol>

      {searchParams.reported && <p className="notice">Жалоба отправлена.</p>}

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
          <Link href="/" scroll={false} className="muted">Сбросить фильтры</Link>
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

      {!!feed?.length && (
        <>
          <h2>Недавние работы</h2>
          <div className="feed">{feed.map((f) => <FeedCard key={f.id} item={f} />)}</div>
        </>
      )}
    </>
  );
}
