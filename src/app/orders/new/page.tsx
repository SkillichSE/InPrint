import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createOrder } from "@/app/actions";
import { COLORS, MATERIALS, type Printer } from "@/lib/types";

export default async function NewOrder({ searchParams }: { searchParams: { printer?: string; type?: string; error?: string; like?: string } }) {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const [{ data: profile }, { data: printers }] = await Promise.all([
    supabase.from("profiles").select("city").eq("id", auth.user.id).maybeSingle(),
    supabase.from("printers").select("*, profiles(name, city)").eq("is_available", true).neq("owner_id", auth.user.id).returns<Printer[]>(),
  ]);
  const { data: like } = searchParams.like
    ? await supabase.from("feed_items").select("title, material, printer_id").eq("id", Number(searchParams.like)).maybeSingle()
    : { data: null };
  const prompt = searchParams.type === "prompt";

  return (
    <div className="narrow">
      <h1>{prompt ? "Заказать моделирование" : "Новый заказ"}</h1>
      {searchParams.error && <p className="error">{searchParams.error === "printer" ? "Выберите печатника." : "Заполните описание и попробуйте ещё раз."}</p>}
      <form action={createOrder} className="panel form">
        {prompt ? <input type="hidden" name="type" value="prompt" /> : (
          <label>Тип заказа
            <select name="type" defaultValue="stl">
              <option value="3mf">Готов к печати (3MF)</option>
              <option value="stl">Нужна подготовка (STL)</option>
              <option value="prompt">Без модели, по описанию</option>
            </select>
          </label>
        )}
        <label>{prompt ? "Что нужно сделать: описание, размеры, фото-примеры по ссылке" : "Описание заказа"}
          <textarea name="description" rows={4} required defaultValue={like ? `Хочу такое же, как в работе «${like.title}». ` : ""} />
        </label>
        <p className="muted">{prompt ? "Модель не нужна: печатник сам подготовит её и назовёт цену вместе с работой." : "Файл STL или 3MF можно прикрепить на странице заказа после создания, либо заказать без файла по описанию."}</p>
        <div className="grid-2">
          <label>Цвет
            <select name="color">{COLORS.map((c) => <option key={c.hex} value={c.name}>{c.name}</option>)}</select>
          </label>
          <label>Материал
            <select name="material" defaultValue={like?.material ?? undefined}>{MATERIALS.map((m) => <option key={m}>{m}</option>)}</select>
          </label>
        </div>
        <div className="grid-2">
          <label>Срок<input name="deadline" type="date" /></label>
          <label>Город<input name="city" defaultValue={profile?.city ?? ""} /></label>
        </div>
        <label>Печатник
          <select name="printer_id" required defaultValue={searchParams.printer ?? like?.printer_id ?? ""}>
            <option value="" disabled>Выберите печатника</option>
            {printers?.map((p) => <option key={p.id} value={p.id}>{p.profiles?.name}, {p.model}, {p.profiles?.city}</option>)}
          </select>
        </label>
        {!printers?.length && <p className="error">Сейчас нет доступных печатников. Попробуйте позже.</p>}
        <label className="check"><input type="checkbox" name="show_in_feed" /> Показывать готовую работу в ленте</label>
        <button className="btn">Создать заказ</button>
      </form>
    </div>
  );
}
