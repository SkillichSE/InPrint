import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { deleteObject } from "@/lib/r2";

/** Ежедневная очистка: удаляет из R2 и из базы файлы, у которых вышел срок хранения (delete_after).
 *  Фото, которые показываются в ленте, не трогаем. Вызывается Vercel Cron с заголовком Authorization. */
export async function GET(request: Request) {
  if (request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);

  const { data: expired } = await db.from("order_files").select("id, r2_key")
    .not("delete_after", "is", null).lt("delete_after", new Date().toISOString().slice(0, 10)).limit(200);
  const { data: feed } = await db.from("feed_items").select("photo_key").not("photo_key", "is", null);
  const keep = new Set((feed ?? []).map((f) => f.photo_key));

  let removed = 0;
  for (const f of expired ?? []) {
    if (keep.has(f.r2_key)) { await db.from("order_files").update({ delete_after: null }).eq("id", f.id); continue; }
    try { await deleteObject(f.r2_key); } catch { continue; }
    await db.from("order_files").delete().eq("id", f.id);
    removed++;
  }
  return NextResponse.json({ removed });
}
