import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Обменивает код из письма на сессию. Печатник попадает в кабинет, заказчик на главную. */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const supabase = createClient();
  if (!code) return NextResponse.redirect(`${origin}/login?error=send`);
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(`${origin}/login?error=send`);
  const { data } = await supabase.auth.getUser();
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", data.user!.id).maybeSingle();
  return NextResponse.redirect(`${origin}${profile?.role === "printer" ? "/cabinet" : "/"}`);
}
