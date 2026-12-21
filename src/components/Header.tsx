import Link from "next/link";
import { LogOut, Store, ClipboardList, Heart, UserCog, PlusCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/actions";
import ThemeToggle from "./ThemeToggle";

export default async function Header() {
  const { data } = await createClient().auth.getUser();
  const { data: me } = data.user ? await createClient().from("profiles").select("is_admin, role").eq("id", data.user.id).maybeSingle() : { data: null };
  const { data: own } = data.user ? await createClient().from("printers").select("id").eq("owner_id", data.user.id).maybeSingle() : { data: null };
  const isPrinter = !!own || me?.role === "printer";
  const order = { href: "/", label: "Заказать", icon: PlusCircle };
  const catalog = { href: "/printers", label: "Печатники", icon: Store };
  const orders = { href: "/orders", label: "Заказы", icon: ClipboardList };
  const cabinet = { href: "/cabinet", label: isPrinter ? "Мой принтер" : "Профиль", icon: UserCog };
  const links = [
    ...(!data.user ? [order, catalog] : isPrinter ? [orders, cabinet, order, catalog] : [order, catalog, orders, cabinet]),
    ...(me?.is_admin ? [{ href: "/admin", label: "Модерация", icon: UserCog }] : []),
    { href: "/donate", label: "Поддержать", icon: Heart },
  ];
  return (
    <>
      <header className="site-header">
        <div className="wrap header-row">
          <Link href="/" className="logo"><span className="logo-text">Mesh<span>Go</span></span></Link>
          <nav className="nav">{links.map((l) => <Link key={l.href} href={l.href}>{l.label}</Link>)}</nav>
          <div className="header-actions">
            <ThemeToggle />
            {data.user ? (
              <form action={signOut}><button className="icon-btn" aria-label="Выйти"><LogOut size={18} /></button></form>
            ) : (
              <Link href="/login" className="btn">Войти</Link>
            )}
          </div>
        </div>
      </header>
      <nav className="bottom-nav" aria-label="Разделы">
        {links.map(({ href, label, icon: Icon }) => <Link key={href} href={href}><Icon size={20} />{label}</Link>)}
      </nav>
    </>
  );
}
