import Link from "next/link";
import { report } from "@/app/actions";
import { photoUrl } from "@/lib/r2";
import type { FeedItem } from "@/lib/types";
import ColorDots from "./ColorDots";
import { PrinterGlyph } from "./Logo";

/** Карточка ленты: фото, название, печатник, материал, цвета, примерная цена, «Заказать такое же», жалоба. */
export default function FeedCard({ item }: { item: FeedItem }) {
  const src = photoUrl(item.photo_key);
  return (
    <div className="card card-static">
      <div className="card-media">{src ? <img src={src} alt={item.title ?? ""} loading="lazy" className="cover" /> : <PrinterGlyph size={48} />}</div>
      <div className="card-body">
        <strong>{item.title}</strong>
        <span className="muted">{item.printers?.profiles?.name}{item.printers?.profiles?.city && `, ${item.printers.profiles.city}`}</span>
        <div className="card-meta">
          <span className="muted">{item.material}</span>
          {item.printers && <ColorDots colors={item.printers.colors} />}
        </div>
        {item.approx_price != null && <span className="muted">≈ {item.approx_price} ₸</span>}
        {item.license && <span className="muted">Модель: {item.model_author ?? "автор не указан"}, {item.license}</span>}
        <div className="card-actions">
          <Link href={`/orders/new?like=${item.id}`} className="btn small">Заказать такое же</Link>
          <form action={report}>
            <input type="hidden" name="kind" value="feed_item" /><input type="hidden" name="target" value={item.id} />
            <button className="linkbtn" name="reason" value="Жалоба на работу в ленте">Пожаловаться</button>
          </form>
        </div>
      </div>
    </div>
  );
}
