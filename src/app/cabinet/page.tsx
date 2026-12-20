import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { saveProfile, deleteFeed } from "@/app/actions";
import { STATUSES, type Printer } from "@/lib/types";
import AvailabilityToggle from "@/components/AvailabilityToggle";
import PortfolioForm from "@/components/PortfolioForm";
import Uploader from "@/components/Uploader";
import PrinterForm from "@/components/PrinterForm";

const errors: Record<string, string> = {
  fields: "Укажите модель, хотя бы один материал и один цвет.",
  profile: "Укажите имя и город.", save: "Не удалось сохранить. Попробуйте ещё раз.",
};

export default async function Cabinet({ searchParams }: { searchParams: { saved?: string; error?: string } }) {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const [{ data: printer }, { data: profile }] = await Promise.all([
    supabase.from("printers").select("*").eq("owner_id", auth.user.id).maybeSingle<Printer>(),
    supabase.from("profiles").select("name, city").eq("id", auth.user.id).maybeSingle(),
  ]);
  const { data: mine } = await supabase.from("feed_items").select("id, title, approved").eq("author_id", auth.user.id).order("id", { ascending: false });
  const { data: incoming } = printer
    ? await supabase.from("orders").select("id, status, description, created_at, customer:profiles!orders_customer_id_fkey(is_unreliable)").eq("printer_id", printer.id)
        .in("status", ["created", "accepted", "confirmed", "printing", "ready"]).order("id", { ascending: false })
    : { data: [] };

  return (
    <>
      <h1>Кабинет</h1>
      {searchParams.saved && <p className="notice">Сохранено.</p>}
      {searchParams.error && <p className="error">{errors[searchParams.error] ?? errors.save}</p>}

      {printer && <AvailabilityToggle available={printer.is_available} />}

      {printer && (
        <>
          <h2>Входящие заказы</h2>
          {incoming?.length ? incoming.map((o) => (
            <Link key={o.id} href={`/orders/${o.id}`} className="panel card-body">
              <strong>Заказ № {o.id} · {STATUSES[o.status]}{(o as any).customer?.is_unreliable && <span className="badge" style={{ color: "var(--danger)" }}>Не забирал заказы</span>}</strong>
              <span className="muted">{(o.description ?? "").slice(0, 120)}</span>
            </Link>
          )) : <p className="muted">Активных заказов нет.</p>}
        </>
      )}

      {printer && (
        <>
          <h2>Портфолио</h2>
          {mine?.map((f) => (
            <form key={f.id} action={deleteFeed} className="panel actions">
              <input type="hidden" name="id" value={f.id} />
              <span style={{ flex: 1 }}>{f.title} <span className="muted">{f.approved ? "в ленте" : "на проверке"}</span></span>
              <button className="btn ghost small">Удалить</button>
            </form>
          ))}
          <PortfolioForm />
        </>
      )}

      <h2>Профиль</h2>
      <form action={saveProfile} className="panel form">
        <div className="grid-2">
          <label>Имя<input name="name" required defaultValue={profile?.name ?? ""} /></label>
          <label>Город<input name="city" required defaultValue={profile?.city ?? ""} /></label>
        </div>
        <button className="btn">Сохранить профиль</button>
      </form>

      <h2>Мой принтер</h2>
      {!printer && <div className="panel"><p>Заполните профиль принтера, чтобы появиться в каталоге.</p></div>}
      {printer && <div className="panel"><p className="muted">Фото принтера или лучшей работы показывается на карточке. Для проверки: принтер с запиской с вашим ником.</p><Uploader kind="printer_photo" label="Загрузить фото" /></div>}
      <PrinterForm printer={printer} />
    </>
  );
}
