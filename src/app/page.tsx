import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import type { FeedItem } from "@/lib/types";
import FeedCard from "@/components/FeedCard";
import OrderSection, { type OrderParams } from "@/components/OrderSection";

export default async function Home({ searchParams }: { searchParams: OrderParams & { reported?: string } }) {
  const supabase = createClient();
  const { data: feed } = await supabase.from("feed_items").select("*, printers(model, colors, profiles(name, city))").eq("approved", true).order("id", { ascending: false }).limit(12).returns<FeedItem[]>();

  return (
    <>
      <section className="banner">
        <video src={`${process.env.NEXT_PUBLIC_R2_PUBLIC_URL}/hero.mp4`} autoPlay loop muted playsInline />
        <div className="banner-text">
          <h1>Напечатаем вашу модель рядом с вами</h1>
          <p>Цена и срок в чате, оплата печатнику при получении, без комиссии.</p>
          <div className="hero">
            <Link href="#order" className="btn">Загрузить модель</Link>
          </div>
        </div>
      </section>

      {searchParams.reported && <p className="notice">Жалоба отправлена.</p>}

      <section id="order" className="order-wrap">
        <OrderSection params={searchParams} />
      </section>

      {!!feed?.length && (
        <>
          <h2>Недавние работы</h2>
          <div className="feed">{feed.map((f) => <FeedCard key={f.id} item={f} />)}</div>
        </>
      )}
    </>
  );
}
