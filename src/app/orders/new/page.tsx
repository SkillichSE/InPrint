import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import OrderSection, { type OrderParams } from "@/components/OrderSection";

export default async function NewOrder({ searchParams }: { searchParams: OrderParams }) {
  const { data: auth } = await createClient().auth.getUser();
  if (!auth.user) redirect("/login");

  return (
    <div className="order-wrap">
      <h1>Новый заказ</h1>
      <OrderSection params={searchParams} />
    </div>
  );
}
