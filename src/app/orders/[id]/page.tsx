import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { orderAction, leaveReview, report } from "@/app/actions";
import dynamic from "next/dynamic";
import SubmitButton from "@/components/SubmitButton";
import ChatForm from "@/components/Chat";
import Uploader from "@/components/Uploader";
import { photoUrl } from "@/lib/r2";
import { FLOW, STATUSES, type Order } from "@/lib/types";

const ModelViewer = dynamic(() => import("@/components/ModelViewer"), { ssr: false });

const errors: Record<string, string> = {
  price: "Укажите цену.", status: "Это действие сейчас недоступно.", review: "Отзыв не сохранён.",
};
const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString("ru-RU") : "");

export default async function OrderPage({ params, searchParams }: { params: { id: string }; searchParams: { error?: string } }) {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");
  const uid = auth.user.id;

  const { data: order } = await supabase.from("orders")
    .select("*, printers(model, owner_id, pickup_address, bed_x, bed_y, bed_z, profiles(name)), customer:profiles!orders_customer_id_fkey(name, is_unreliable)")
    .eq("id", Number(params.id)).maybeSingle<Order>();
  if (!order) notFound();

  const [{ data: files }, { data: messages }, { data: reviews }] = await Promise.all([
    supabase.from("order_files").select("id, kind, r2_key, format, size_bytes").eq("order_id", order.id).order("id"),
    supabase.from("order_messages").select("id, author_id, body, kind, created_at, profiles(name)").eq("order_id", order.id).order("id"),
    supabase.from("reviews").select("author_id").eq("order_id", order.id),
  ]);

  const pb = order.printers;
  const bed = pb ? { x: pb.bed_x, y: pb.bed_y, z: pb.bed_z } : null;
  const isCustomer = order.customer_id === uid;
  const isPrinter = order.printers?.owner_id === uid;
  const otherId = isCustomer ? order.printers?.owner_id : order.customer_id;
  const reviewed = reviews?.some((r) => r.author_id === uid);
  const s = order.status;
  const idx = FLOW.indexOf(s);
  const noShowReady = s === "ready" && order.ready_at && Date.now() > new Date(order.ready_at).getTime() + 24 * 3600 * 1000;
  const dates: Record<string, string | null> = { created: order.created_at, confirmed: order.confirmed_at, ready: order.ready_at };

  const Btn = ({ action, label, cls = "btn", ask }: { action: string; label: string; cls?: string; ask?: string }) => (
    <form action={orderAction}>
      <input type="hidden" name="order_id" value={order.id} />
      <SubmitButton className={cls} ask={ask} name="action" value={action}>{label}</SubmitButton>
    </form>
  );

  return (
    <>
      <h1>Заказ № {order.id}</h1>
      {searchParams.error && <p className="error">{errors[searchParams.error]}</p>}

      <ol className="timeline">
        {FLOW.map((f, i) => (
          <li key={f} className={i < idx ? "done" : i === idx ? "done now" : ""}>
            {STATUSES[f]}{fmt(dates[f]) && ` · ${fmt(dates[f])}`}
          </li>
        ))}
        {["cancelled", "no_show", "disputed"].includes(s) && <li className="now">{STATUSES[s]}</li>}
      </ol>

      <div className="two">
        <section className="panel">
          <div className="metrics">
            <div className="metric main"><span>{order.price != null ? "Цена" : "Расчёт без часов печати"}</span><b>{order.price != null ? `${order.price} ₸` : order.estimate != null ? `≈ ${order.estimate} ₸` : "ждём"}</b></div>
            <div className="metric"><span>Срок</span><b>{fmt(order.deadline) || "любой"}</b></div>
            {order.grams != null && <div className="metric"><span>Пластик</span><b>≈ {order.grams} г</b></div>}
          </div>
          <dl className="facts">
            {!isCustomer && <><dt>Заказчик</dt><dd>{order.customer?.name}</dd></>}
            {!isPrinter && <><dt>Печатник</dt><dd>{order.printers ? `${order.printers.profiles?.name}, ${order.printers.model}` : "не выбран"}</dd></>}
            <dt>Пластик</dt><dd>{order.material}{order.finish && `, ${order.finish.toLowerCase()}`}, {order.color}</dd>
            {order.type === "prompt" && <><dt>Модель</dt><dd>нужно смоделировать</dd></>}
            {isCustomer && s !== "created" && order.printers?.pickup_address && <><dt>Самовывоз</dt><dd>{order.printers.pickup_address}</dd></>}
          </dl>
          <p>{order.description}</p>
          {isPrinter && s === "created" && order.customer?.is_unreliable && (
            <p className="warn">У заказчика есть метка: он не забирал заказы. Решите, брать ли заказ, или попросите залог.</p>
          )}
        </section>

        <section className="panel">
          <h2>Что дальше</h2>
          <div className="actions">
            {isPrinter && s === "created" && (
              <form action={orderAction}>
                <input type="hidden" name="order_id" value={order.id} />
                <label>Цена, ₸<input name="price" type="number" min={1} required defaultValue={order.estimate ?? undefined} /></label>
                <SubmitButton className="btn" name="action" value="accept">Принять заказ</SubmitButton>
              </form>
            )}
            {isCustomer && s === "accepted" && <Btn action="confirm" label={`Подтвердить цену ${order.price} ₸, цвет и срок`} />}
            {isPrinter && s === "confirmed" && <Btn action="print" label="Начал печать" />}
            {isPrinter && s === "printing" && <Btn action="ready" label="Готово" />}
            {isCustomer && s === "ready" && <Btn action="handed" label="Забрал и оплатил" />}
            {isPrinter && noShowReady && <Btn action="noshow" label="Заказчик не пришёл" ask="Отметить, что заказчик не пришёл?" cls="btn danger" />}
            {isCustomer && s === "no_show" && <Btn action="dispute" label="Оспорить" cls="btn ghost" />}
            {((isPrinter && s === "created") || (isCustomer && ["created", "accepted"].includes(s))) && <Btn action="cancel" label="Отменить" ask="Отменить заказ?" cls="btn ghost" />}
          </div>
          {s === "ready" && isCustomer && <p className="muted">Осмотрите изделие и переведите оплату печатнику на Kaspi при передаче.</p>}
        </section>
      </div>

      <h2>Файлы</h2>
      <div className="panel">
        {files?.filter((f) => f.kind === "model").map((f) => (
          <div key={f.id}>
            <ModelViewer fileId={f.id} format={f.format ?? "stl"} bed={bed} />
          <p><a className="notice" href={`/api/file?id=${f.id}`}>Модель .{f.format}</a> <span className="muted">{Math.round((f.size_bytes ?? 0) / 1024)} КБ</span></p>
          </div>
        ))}
        {isCustomer && s === "created" && order.type !== "prompt" && <Uploader kind="model" orderId={order.id} label="Прикрепить STL или 3MF" />}
        <div className="photos">
          {files?.filter((f) => f.kind === "result_photo").map((f) => photoUrl(f.r2_key) && <img key={f.id} src={photoUrl(f.r2_key)!} alt="Результат печати" className="cover" />)}
        </div>
        {isPrinter && ["printing", "ready"].includes(s) && <Uploader kind="result_photo" orderId={order.id} label="Фото результата" />}
        {order.type === "prompt" && <p className="muted">Заказ без модели: печатник сам подготовит модель по описанию.</p>}
        {!files?.length && order.type !== "prompt" && !(isCustomer && s === "created") && <p className="muted">Файлов пока нет.</p>}
      </div>

      <h2>Чат</h2>
      <div className="chat">
        {messages?.map((m: any) => (
          <div key={m.id} className={`msg${m.author_id === uid ? " mine" : ""}${m.kind === "price_confirm" ? " confirm" : ""}`}>
            <span className="muted">{m.profiles?.name} · {new Date(m.created_at).toLocaleString("ru-RU")}</span><br />
            {m.kind === "price_confirm" ? `✓ ${m.body}` : m.body}
          </div>
        ))}
      </div>
      <ChatForm orderId={order.id} />

      {s === "handed_over" && !reviewed && otherId && (
        <>
          <h2>Отзыв</h2>
          <form action={leaveReview} className="panel form">
            <input type="hidden" name="order_id" value={order.id} />
            <input type="hidden" name="about_id" value={otherId} />
            <label>Оценка<select name="rating" defaultValue="5">{[5, 4, 3, 2, 1].map((n) => <option key={n}>{n}</option>)}</select></label>
            <label>Комментарий<textarea name="body" rows={3} /></label>
            <SubmitButton className="btn">Оставить отзыв</SubmitButton>
          </form>
        </>
      )}

      <form action={report} className="actions">
        <input type="hidden" name="kind" value="order" /><input type="hidden" name="target" value={order.id} />
        <SubmitButton className="linkbtn" ask="Отправить жалобу?" name="reason" value="Жалоба на заказ">Пожаловаться на заказ</SubmitButton>
      </form>
    </>
  );
}
