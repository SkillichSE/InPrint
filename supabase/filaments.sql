-- Выполнить в Supabase → SQL Editor до выкладки кода.
alter table printers
  add column if not exists filaments jsonb not null default '[]',
  add column if not exists start_fee numeric,
  add column if not exists color_fee numeric,
  add column if not exists ams_slots int not null default 4;

alter table orders
  add column if not exists finish text,
  add column if not exists grams numeric,
  add column if not exists estimate numeric;
