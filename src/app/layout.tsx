import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import Progress from "@/components/Progress";
import Header from "@/components/Header";
import "./globals.css";

const inter = Inter({ subsets: ["latin", "cyrillic"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: "InPrint — биржа 3D-печати",
  description: "Найдите печатника в своём городе, загрузите модель и заберите изделие. Оплата на месте, без комиссии.",
};

const themeScript = `try{var t=localStorage.getItem("theme");if(t)document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" suppressHydrationWarning className={inter.variable}>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body>
        <Suspense><Progress /></Suspense>
        <Header />
        <main className="page">{children}</main>
        <footer className="site-footer"><Link href="/rules">Правила</Link><Link href="/donate">Поддержать проект</Link></footer>
      </body>
    </html>
  );
}
