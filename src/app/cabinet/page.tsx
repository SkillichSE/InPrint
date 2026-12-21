import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { saveProfile, deleteFeed } from "@/app/actions";
import { type Printer } from "@/lib/types";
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
    supabase.from("profiles").select("name, city, role").eq("id", auth.user.id).maybeSingle(),
  ]);
  const { data: mine } = await supabase.from("feed_items").select("id, title, approved").eq("author_id", auth.user.id).order("id", { ascending: false });
  const isPrinter = !!printer || profile?.role === "printer";

  return (
    <>
      <h1>{isPrinter ? "Мой принтер" : "Профиль"}</h1>
      {searchParams.saved && <p className="notice">Сохранено.</p>}
      {searchParams.error && <p className="error">{errors[searchParams.error] ?? errors.save}</p>}

      {printer && <AvailabilityToggle available={printer.is_available} />}

      {isPrinter && (
        <>
          <PrinterForm printer={printer} />
          {printer && (
            <>
              <details className="panel fold">
                <summary>Фото принтера</summary>
                <p className="muted">Показывается на вашей карточке. Для проверки положите рядом записку с вашим ником.</p>
                <Uploader kind="printer_photo" label="Загрузить фото" />
              </details>
              <details className="panel fold">
                <summary>Портфолио {!!mine?.length && <span className="badge">{mine.length}</span>}</summary>
                {mine?.map((f) => (
                  <form key={f.id} action={deleteFeed} className="actions">
                    <input type="hidden" name="id" value={f.id} />
                    <span style={{ flex: 1 }}>{f.title} <span className="muted">{f.approved ? "в ленте" : "на проверке"}</span></span>
                    <button className="btn ghost small">Удалить</button>
                  </form>
                ))}
                <PortfolioForm />
              </details>
            </>
          )}
        </>
      )}

      <details className="panel fold" open={!profile?.city}>
        <summary>Имя и город</summary>
        <form action={saveProfile} className="form">
          <div className="grid-2">
            <label>Имя<input name="name" required defaultValue={profile?.name ?? ""} /></label>
            <label>Город<input name="city" required defaultValue={profile?.city ?? ""} /></label>
          </div>
          <button className="btn">Сохранить</button>
        </form>
      </details>

      {!isPrinter && (
        <details className="panel fold">
          <summary>Стать печатником</summary>
          <PrinterForm printer={null} />
        </details>
      )}
    </>
  );
}
