import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { presignGet } from "@/lib/r2";

/** Ссылка на модель: получает только участник заказа (права проверяет RLS). ?json=1 отдаёт ссылку для просмотрщика. */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const { data } = await createClient().from("order_files").select("r2_key").eq("id", Number(searchParams.get("id"))).maybeSingle();
  if (!data) return searchParams.get("json") ? NextResponse.json({ error: "none" }, { status: 404 }) : NextResponse.redirect(`${origin}/orders`);
  const url = await presignGet(data.r2_key);
  return searchParams.get("json") ? NextResponse.json({ url }) : NextResponse.redirect(url);
}
