"use client";
import { Moon, Sun } from "lucide-react";

export default function ThemeToggle() {
  function toggle() {
    const root = document.documentElement;
    const dark =
      root.dataset.theme === "dark" ||
      (!root.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
    const next = dark ? "light" : "dark";
    root.dataset.theme = next;
    localStorage.setItem("theme", next);
  }
  return (
    <button className="icon-btn" onClick={toggle} aria-label="Сменить тему">
      <Sun size={18} className="show-dark" />
      <Moon size={18} className="show-light" />
    </button>
  );
}
