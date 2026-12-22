import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Star } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import type { Printer, Review } from "@/lib/types";
import { photoUrl } from "@/lib/r2";
import { filamentsOf } from "@/lib/filament";
import Spool from "@/components/Spool";

export default async function PrinterPage({ params }: { params: { id: string } }) {
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) notFound();
  const supabase = createClient();
  const { data: printer } = await supabase
    .from("printers").select("*, profiles(name, city)").eq("id", params.id).maybeSingle<Printer>();
  if (!printer) notFound();

  const { data: reviews } = await supabase
    .from("reviews").select("id, about_id, rating, body, profiles!reviews_author_id_fkey(name)")
    .eq("about_id", printer.owner_id).order("id", { ascending: false }).returns<Review[]>();

  const average = reviews?.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : null;

  return (
    <>
      <Link href="/printers" className="back"><ArrowLeft size={16} />Все печатники</Link>
      <h1>{printer.profiles?.name} <span className="muted light">{printer.model}</span></h1>

      <div className="two">
        <section className="panel">
          {photoUrl(printer.photo_key) && <img src={photoUrl(printer.photo_key)!} alt="" className="cover wide" />}
          <p><span className={printer.is_available ? "status on" : "status"}>{printer.is_available ? "Принимает заказы" : "Занят"}</span>
            {printer.has_ams && <span className="badge">AMS</span>}
            {average && <span className="rating"><Star size={14} fill="currentColor" />{average.toFixed(1)}</span>}
          </p>
          <div className="metrics">
            <div className="metric main"><span>Грамм пластика</span><b>{printer.price_per_gram != null ? `от ${printer.price_per_gram} ₸` : "в чате"}</b></div>
            {printer.price_per_hour != null && <div className="metric"><span>Час печати</span><b>{printer.price_per_hour} ₸</b></div>}
            {printer.start_fee != null && <div className="metric"><span>Запуск</span><b>{printer.start_fee} ₸</b></div>}
            {printer.has_ams && printer.color_fee != null && <div className="metric"><span>Доп. цвет</span><b>{printer.color_fee} ₸</b></div>}
          </div>
          <dl className="facts">
            <dt>Стол</dt><dd>{printer.bed_x}×{printer.bed_y}×{printer.bed_z} мм</dd>
            <dt>Филамент</dt><dd><ul className="stock plain">{filamentsOf(printer).map((f) => (
              <li key={f.material + f.finish + f.name}><Spool small hex={f.hex} finish={f.finish} />
                {f.name}, {f.material}, {f.finish.toLowerCase()}{f.price != null && ` — ${f.price} ₸/г`}</li>
            ))}</ul></dd>
            <dt>Город</dt><dd>{printer.profiles?.city}</dd>
            {(printer.district || printer.pickup_address) && (<><dt>Самовывоз</dt><dd>{[printer.district, printer.pickup_address].filter(Boolean).join(", ")}</dd></>)}
          </dl>
          <p><Link className="btn" href={`/orders/new?printer=${printer.id}`}>Заказать</Link></p>
        </section>

        <section className="panel">
          <h2>Отзывы</h2>
          {reviews?.length ? reviews.map((r) => (
            <p key={r.id}><strong>{r.rating} из 5</strong> {r.body}<span className="muted"> — {r.profiles?.name}</span></p>
          )) : <p className="muted">Отзывов пока нет.</p>}
        </section>
      </div>
    </>
  );
}
