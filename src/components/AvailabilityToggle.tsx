"use client";
import { useTransition } from "react";
import { setAvailability } from "@/app/actions";

export default function AvailabilityToggle({ available }: { available: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button
      className={available ? "switch" : "switch off"}
      disabled={pending}
      aria-pressed={available}
      onClick={() => start(() => setAvailability(!available))}
    >
      {available ? "Принимаю заказы" : "Занят"}
    </button>
  );
}
