"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardList, PlusCircle, Shield, Store, UserRound } from "lucide-react";

const ICONS = { "/": PlusCircle, "/printers": Store, "/orders": ClipboardList, "/cabinet": UserRound, "/admin": Shield };
export type NavItem = { href: keyof typeof ICONS; label: string };

export default function NavLinks({ links, className }: { links: NavItem[]; className: string }) {
  const path = usePathname();
  return (
    <nav className={className} aria-label="Разделы">
      {links.map(({ href, label }) => {
        const Icon = ICONS[href];
        const active = href === "/" ? path === "/" || path === "/orders/new" : path.startsWith(href) && path !== "/orders/new";
        return <Link key={href} href={href} aria-current={active ? "page" : undefined}><Icon size={20} />{label}</Link>;
      })}
    </nav>
  );
}
