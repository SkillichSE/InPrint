import { savePrinter } from "@/app/actions";
import { COLORS, MATERIALS, type Printer } from "@/lib/types";

export default function PrinterForm({ printer }: { printer: Printer | null }) {
  const chosen = printer?.colors ?? ["#111111", "#ffffff"];
  return (
    <form action={savePrinter} className="panel form">
      <label>Модель принтера<input name="model" required defaultValue={printer?.model ?? ""} /></label>
      <div className="grid-3">
        <label>Стол X, мм<input name="bed_x" type="number" min={50} defaultValue={printer?.bed_x ?? 256} /></label>
        <label>Стол Y, мм<input name="bed_y" type="number" min={50} defaultValue={printer?.bed_y ?? 256} /></label>
        <label>Высота Z, мм<input name="bed_z" type="number" min={50} defaultValue={printer?.bed_z ?? 256} /></label>
      </div>
      <fieldset>
        <legend>Материалы</legend>
        <div className="checks">
          {MATERIALS.map((m) => (
            <label key={m} className="check">
              <input type="checkbox" name="materials" value={m} defaultChecked={printer ? printer.materials.includes(m) : m === "PLA"} />{m}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>Цвета филамента в наличии</legend>
        <div className="swatches">
          {COLORS.map((c) => (
            <label key={c.hex} className="check swatch">
              <input type="checkbox" name="colors" value={c.hex} defaultChecked={chosen.includes(c.hex)} />
              <i className="dot" style={{ background: c.hex }} />{c.name}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid-2">
        <label>Цена за грамм, ₸<input name="price_per_gram" type="number" min={0} placeholder="по договорённости" defaultValue={printer?.price_per_gram ?? ""} /></label>
        <label>Цена за час, ₸<input name="price_per_hour" type="number" min={0} placeholder="по договорённости" defaultValue={printer?.price_per_hour ?? ""} /></label>
      </div>
      <div className="grid-2">
        <label>Район<input name="district" defaultValue={printer?.district ?? ""} /></label>
        <label>Адрес самовывоза<input name="pickup_address" defaultValue={printer?.pickup_address ?? ""} /></label>
      </div>
      <label className="check"><input type="checkbox" name="has_ams" defaultChecked={printer?.has_ams} /> Есть AMS</label>
      <label className="check"><input type="checkbox" name="allow_feed" defaultChecked={printer?.allow_feed ?? true} /> Разрешаю показывать мои завершённые заказы в ленте</label>
      <button className="btn">Сохранить принтер</button>
    </form>
  );
}
