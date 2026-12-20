import Link from "next/link";
import { LogOut, Search, Store, ClipboardList, Heart, UserCog } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/actions";
import ThemeToggle from "./ThemeToggle";
import { LogoMark } from "./Logo";

export default async function Header() {
  const { data } = await createClient().auth.getUser();
  const { data: me } = data.user ? await createClient().from("profiles").select("is_admin").eq("id", data.user.id).maybeSingle() : { data: null };
  const links = [
    { href: "/", label: "Печатники", icon: Store },
    ...(data.user ? [{ href: "/orders", label: "Заказы", icon: ClipboardList }, { href: "/cabinet", label: "Кабинет", icon: UserCog }] : []),
    ...(me?.is_admin ? [{ href: "/admin", label: "Модерация", icon: UserCog }] : []),
    { href: "/donate", label: "Поддержать", icon: Heart },
  ];
  return (
    <>
      <header className="site-header">
        <div className="wrap header-row">
          <Link href="/" className="logo"><LogoMark /><span className="logo-text">Print<span>Hub</span></span></Link>
          <form action="/" className="header-search" role="search">
            <Search size={16} />
            <input name="q" placeholder="Поиск: имя, принтер, район" aria-label="Поиск" />
          </form>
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
