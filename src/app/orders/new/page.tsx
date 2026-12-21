import OrderSection, { type OrderParams } from "@/components/OrderSection";

export default function NewOrder({ searchParams }: { searchParams: OrderParams }) {
  return (
    <div className="order-wrap">
      <h1>Новый заказ</h1>
      <OrderSection params={searchParams} />
    </div>
  );
}
