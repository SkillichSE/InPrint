import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { STATUSES } from "@/lib/types";

export default async function Orders() {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");
  const [{ data }, { data: printer }] = await Promise.all([
    supabase.from("orders")
      .select("*, printers(model, profiles(name)), customer:profiles!orders_customer_id_fkey(name, is_unreliable)")
      .order("id", { ascending: false }),
    supabase.from("printers").select("id, is_available").eq("owner_id", auth.user.id).maybeSingle(),
  ]);
  const incoming = (data ?? []).filter((o) => printer && o.printer_id === printer.id);
  const mine = (data ?? []).filter((o) => o.customer_id === auth.user!.id);

  const list = (items: any[], forPrinter: boolean) => items.map((o) => (
    <Link key={o.id} href={`/orders/${o.id}`} className="panel order-row">
      <div>
        <span className="tag-status">{STATUSES[o.status]}</span>
        <strong>{(o.description ?? "").slice(0, 90) || `Заказ № ${o.id}`}</strong>
        <span className="muted">№ {o.id}, {forPrinter ? o.customer?.name : o.printers?.profiles?.name}, {o.material} {o.color}</span>
        {forPrinter && o.customer?.is_unreliable && <span className="error">Не забирал заказы</span>}
      </div>
      <b className="money">{o.price != null ? `${o.price} ₸` : o.estimate != null ? `≈ ${o.estimate} ₸` : ""}</b>
    </Link>
  ));

  return (
    <>
      <h1>Заказы</h1>
      {printer && (
        <>
          <h2>Мне на печать</h2>
          {incoming.length ? list(incoming, true) : <p className="muted">{printer.is_available ? "Новых заказов нет." : "Вы отмечены как занятый. Включите приём в разделе «Мой принтер»."}</p>}
          {!!mine.length && <h2>Мои заказы</h2>}
        </>
      )}
      {list(mine, false)}
      {!printer && !mine.length && <div className="panel empty"><h2>Заказов пока нет</h2><Link href="/" className="btn">Заказать печать</Link></div>}
    </>
  );
}
