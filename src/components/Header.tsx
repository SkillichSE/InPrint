import SubmitButton from "@/components/SubmitButton";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/actions";
import ThemeToggle from "./ThemeToggle";
import NavLinks, { type NavItem } from "./NavLinks";

export default async function Header() {
  const { data } = await createClient().auth.getUser();
  const { data: me } = data.user ? await createClient().from("profiles").select("is_admin").eq("id", data.user.id).maybeSingle() : { data: null };
  const links: NavItem[] = [
    { href: "/", label: "Заказать" },
    { href: "/printers", label: "Печатники" },
  ];
  if (data.user) links.push({ href: "/orders", label: "Заказы" }, { href: "/cabinet", label: "Кабинет" });
  if (me?.is_admin) links.push({ href: "/admin", label: "Модерация" });
  return (
    <>
      <header className="site-header">
        <div className="wrap header-row">
          <Link href="/" className="logo"><span className="logo-text">In<span>Print</span></span></Link>
          <NavLinks className="nav" links={links} />
          <div className="header-actions">
            <ThemeToggle />
            {data.user ? (
              <form action={signOut}><SubmitButton className="icon-btn" aria-label="Выйти"><LogOut size={18} /></SubmitButton></form>
            ) : (
              <Link href="/login" className="btn">Войти</Link>
            )}
          </div>
        </div>
      </header>
      <NavLinks className="bottom-nav" links={links} />
    </>
  );
}
