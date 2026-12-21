import Link from "next/link";
import { Star } from "lucide-react";
import type { Printer } from "@/lib/types";
import type { Rating } from "@/lib/rating";
import { BOOST_LABEL, activeBoosts } from "@/lib/types";
import { photoUrl } from "@/lib/r2";
import ColorDots from "./ColorDots";
import { PrinterGlyph } from "./Logo";

export default function PrinterCard({ printer, rating }: { printer: Printer; rating?: Rating }) {
  return (
    <Link href={`/printers/${printer.id}`} className="card">
      <div className="card-media">
        {photoUrl(printer.photo_key) ? <img src={photoUrl(printer.photo_key)!} alt="" loading="lazy" className="cover" /> : <PrinterGlyph size={64} />}
        {printer.has_ams && <span className="badge badge-float">AMS</span>}
      </div>
      <div className="card-body">
        <strong>{printer.profiles?.name ?? "Печатник"}{activeBoosts(printer).map((k) => <span key={k} className="badge badge-accent">{BOOST_LABEL[k]}</span>)}</strong>
        <span className="muted">{printer.model}, стол {printer.bed_x}×{printer.bed_y} мм</span>
        <ColorDots colors={printer.colors} />
        <b className="money">{printer.price_per_gram != null ? `от ${printer.price_per_gram} ₸/г` : "Цена в чате"}</b>
        <div className="card-meta">
          <span className={printer.is_available ? "status on" : "status"}>
            {printer.is_available ? "Принимает заказы" : "Занят"}
          </span>
          {rating ? (
            <span className="rating"><Star size={14} fill="currentColor" />{rating.average.toFixed(1)} ({rating.count})</span>
          ) : (
            <span className="muted">Нет отзывов</span>
          )}
        </div>
        <span className="muted">{[printer.profiles?.city, printer.district].filter(Boolean).join(", ")}</span>
      </div>
    </Link>
  );
}
