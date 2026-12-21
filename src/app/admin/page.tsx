import SubmitButton from "@/components/SubmitButton";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { adminBoost, adminFeed, adminReport } from "@/app/actions";
import { photoUrl } from "@/lib/r2";

export default async function Admin() {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");
  const { data: me } = await supabase.from("profiles").select("is_admin").eq("id", auth.user.id).maybeSingle();
  if (!me?.is_admin) redirect("/");

  const [{ data: pending }, { data: reports }, { data: printers }] = await Promise.all([
    supabase.from("feed_items").select("id, title, photo_key, license, model_author, material").eq("approved", false).order("id"),
    supabase.from("reports").select("id, target_kind, target_id, reason, created_at").order("id", { ascending: false }),
    supabase.from("printers").select("id, model, profiles(name)"),
  ]);

  return (
    <>
      <h1>Модерация</h1>
      <h2>Работы на проверке</h2>
      {pending?.length ? pending.map((f) => (
        <form key={f.id} action={adminFeed} className="panel actions">
          <input type="hidden" name="id" value={f.id} />
          {photoUrl(f.photo_key) && <img src={photoUrl(f.photo_key)!} alt="" width={96} height={96} style={{ borderRadius: 12, objectFit: "cover" }} />}
          <span style={{ flex: 1 }}><strong>{f.title}</strong><br /><span className="muted">{f.material} · {f.model_author ?? "автор не указан"} · {f.license}</span></span>
          <SubmitButton className="btn small" name="do" value="approve">Одобрить</SubmitButton>
          <SubmitButton className="btn danger small" name="do" value="delete">Удалить</SubmitButton>
        </form>
      )) : <p className="muted">Очередь пуста.</p>}

      <h2>Жалобы</h2>
      {reports?.length ? reports.map((r) => (
        <form key={r.id} action={adminReport} className="panel actions">
          <input type="hidden" name="id" value={r.id} />
          <span style={{ flex: 1 }}>
            {r.target_kind === "order" ? <Link href={`/orders/${r.target_id}`} className="notice">Заказ № {r.target_id}</Link> : `${r.target_kind} ${r.target_id}`}
            <span className="muted"> · {r.reason}</span>
          </span>
          <SubmitButton className="btn ghost small">Закрыть</SubmitButton>
        </form>
      )) : <p className="muted">Жалоб нет.</p>}

      <h2>Выдать плашку</h2>
      <form action={adminBoost} className="panel form">
        <label>Печатник<select name="printer_id">{printers?.map((p: any) => <option key={p.id} value={p.id}>{p.profiles?.name}, {p.model}</option>)}</select></label>
        <div className="grid-2">
          <label>Плашка<select name="kind"><option value="verified">Проверенный</option><option value="top">В топе города</option><option value="pinned">Закреплённая карточка</option></select></label>
          <label>Дней<input name="days" type="number" min={1} defaultValue={30} /></label>
        </div>
        <SubmitButton className="btn">Выдать</SubmitButton>
      </form>
    </>
  );
}
