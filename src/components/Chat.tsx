"use client";
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { sendMessage } from "@/app/actions";
import SubmitButton from "./SubmitButton";

export default function ChatForm({ orderId }: { orderId: number }) {
  const form = useRef<HTMLFormElement>(null);
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => !document.hidden && router.refresh(), 15000);
    return () => clearInterval(t);
  }, [router]);
  return (
    <form ref={form} className="actions" action={async (d) => { await sendMessage(d); form.current?.reset(); }}>
      <input type="hidden" name="order_id" value={orderId} />
      <input name="body" placeholder="Сообщение" aria-label="Сообщение" required style={{ flex: 1 }} />
      <SubmitButton>Отправить</SubmitButton>
    </form>
  );
}
