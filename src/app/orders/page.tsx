import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { STATUSES } from "@/lib/types";

export default async function Orders() {
  const supabase = createClient();
  const { data } = await supabase.from("orders")
    .select("id, status, description, created_at, printers(model, profiles(name))").order("id", { ascending: false });
  return (
    <>
      <h1>Заказы</h1>
      <p><Link href="/orders/new" className="btn">Новый заказ</Link></p>
      {data?.length ? data.map((o: any) => (
        <Link key={o.id} href={`/orders/${o.id}`} className="panel card-body">
          <strong>Заказ № {o.id} · {STATUSES[o.status]}</strong>
          <span className="muted">{o.printers?.profiles?.name ?? "Печатник не выбран"}, {o.printers?.model} · {new Date(o.created_at).toLocaleDateString("ru-RU")}</span>
          <span>{(o.description ?? "").slice(0, 120)}</span>
        </Link>
      )) : <div className="panel empty"><h2>Заказов пока нет</h2><p>Выберите печатника и создайте первый заказ.</p></div>}
    </>
  );
}
