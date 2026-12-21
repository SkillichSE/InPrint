import CityPicker from "@/components/CityPicker";
import SubmitButton from "@/components/SubmitButton";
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

export default async function Cabinet({ searchParams }: { searchParams: { saved?: string; error?: string; code?: string; msg?: string } }) {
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
      <h1>Кабинет</h1>
      {searchParams.saved && <p className="notice">Сохранено.</p>}
      {searchParams.error && <p className="error">{errors[searchParams.error] ?? errors.save}{searchParams.code && ` (код: ${searchParams.code}${searchParams.msg ? `, ${searchParams.msg}` : ""})`}</p>}

      <section className="panel">
        <h2 style={{ marginTop: 0 }}>Аккаунт</h2>
        <p className="muted">{auth.user.email}</p>
        <form action={saveProfile} className="form">
          <label>Имя<input name="name" required defaultValue={profile?.name ?? ""} /></label>
          <div className="of-row"><span className="of-label">Город</span><CityPicker name="city" defaultValue={profile?.city ?? ""} /></div>
          <SubmitButton className="btn">Сохранить</SubmitButton>
        </form>
      </section>

      {isPrinter && <h2>Мой принтер</h2>}
      {printer && <AvailabilityToggle available={printer.is_available} />}

      {isPrinter && (
        <>
          <details className="panel fold" open={!printer}>
            <summary>Принтер, катушки и цены</summary>
            <PrinterForm printer={printer} />
          </details>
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
                    <SubmitButton className="btn ghost small">Удалить</SubmitButton>
                  </form>
                ))}
                <PortfolioForm />
              </details>
            </>
          )}
        </>
      )}

      {!isPrinter && (
        <details className="panel fold">
          <summary>Стать печатником</summary>
          <PrinterForm printer={null} />
        </details>
      )}
    </>
  );
}
