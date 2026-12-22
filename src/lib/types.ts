export type Printer = {
  id: string;
  owner_id: string;
  model: string;
  has_ams: boolean;
  ams_slots?: number;
  start_fee?: number | null;
  color_fee?: number | null;
  filaments?: { material: string; finish: string; hex: string; name: string; price: number | null }[];
  bed_x: number;
  bed_y: number;
  bed_z: number;
  materials: string[];
  colors: string[];
  is_available: boolean;
  price_per_gram: number | null;
  price_per_hour: number | null;
  district: string | null;
  pickup_address: string | null;
  photo_key: string | null;
  allow_feed?: boolean;
  boosts?: { kind: string; starts_at: string | null; ends_at: string | null }[];
  profiles: { name: string; city: string } | null;
};

export type Review = {
  id: number;
  about_id: string;
  rating: number;
  body: string | null;
  profiles: { name: string } | null;
};

export const MATERIALS = ["PLA", "PETG", "ABS", "ASA", "TPU", "PA", "PC"] as const;

export const COLORS = [
  { hex: "#111111", name: "Чёрный" }, { hex: "#ffffff", name: "Белый" }, { hex: "#8a8f98", name: "Серый" },
  { hex: "#e03131", name: "Красный" }, { hex: "#f76707", name: "Оранжевый" }, { hex: "#fcc419", name: "Жёлтый" },
  { hex: "#2f9e44", name: "Зелёный" }, { hex: "#1c7ed6", name: "Синий" }, { hex: "#9c36b5", name: "Фиолетовый" },
  { hex: "#e8c9a0", name: "Бежевый" },
  { hex: "#4a4e57", name: "Графит" }, { hex: "#c5cad1", name: "Серебристый" }, { hex: "#8b1e2d", name: "Бордовый" },
  { hex: "#f783ac", name: "Розовый" }, { hex: "#ffe066", name: "Лимонный" }, { hex: "#c9a227", name: "Золотой" },
  { hex: "#94d82d", name: "Салатовый" }, { hex: "#1b5e3a", name: "Тёмно-зелёный" }, { hex: "#12b5a5", name: "Бирюзовый" },
  { hex: "#74c0fc", name: "Голубой" }, { hex: "#1b2f6b", name: "Тёмно-синий" }, { hex: "#b197fc", name: "Сиреневый" },
  { hex: "#7a4a21", name: "Коричневый" },
] as const;

export const STATUSES: Record<string, string> = {
  created: "Создан", accepted: "Принят печатником", confirmed: "Подтверждён заказчиком", printing: "Печатается",
  ready: "Готов", handed_over: "Передан", cancelled: "Отменён", no_show: "Заказчик не пришёл", disputed: "Спор",
};
export const FLOW = ["created", "accepted", "confirmed", "printing", "ready", "handed_over"];

export type Order = {
  id: number; customer_id: string; printer_id: string | null; type: "3mf" | "stl" | "prompt";
  description: string | null; finish?: string | null; grams?: number | null; estimate?: number | null; color: string | null; material: string | null; deadline: string | null;
  city: string | null; price: number | null; status: string; created_at: string;
  confirmed_at: string | null; ready_at: string | null;
  printers: { model: string; owner_id: string; pickup_address: string | null; bed_x: number; bed_y: number; bed_z: number; profiles: { name: string } | null } | null;
  customer: { name: string; is_unreliable: boolean } | null;
};

export type FeedItem = {
  id: number; source: string; order_id: number | null; photo_key: string | null; title: string | null; license: string | null;
  material: string | null; approx_price: number | null; model_author: string | null; approved: boolean;
  printer_id: string | null; author_id: string | null;
  printers: { model: string; colors: string[]; profiles: { name: string; city: string } | null } | null;
};
export const BOOST_LABEL: Record<string, string> = { verified: "Проверенный", top: "В топе города", pinned: "Закреплён" };
export const activeBoosts = (p: { boosts?: { kind: string; starts_at: string | null; ends_at: string | null }[] }) =>
  (p.boosts ?? []).filter((b) => (!b.starts_at || new Date(b.starts_at) <= new Date()) && (!b.ends_at || new Date(b.ends_at) >= new Date())).map((b) => b.kind);
