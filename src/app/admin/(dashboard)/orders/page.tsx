import type { OrderStatus } from "@/lib/business";
import { ORDER_STATUS_LABEL } from "@/lib/business";
import { query } from "@/lib/db";
import AdminOrderForm from "@/components/admin/AdminOrderForm";
import OrderStatusForm from "@/components/admin/OrderStatusForm";

export const dynamic = "force-dynamic";

type OrderableProduct = {
  id: string;
  name: string;
  price: number;
  sizes: string[];
  inventory: Record<string, number>;
};

type OrderRow = {
  id: string;
  customer_name: string;
  phone: string;
  product_name: string;
  size: string;
  quantity: number;
  unit_price: number | string;
  total_amount: number | string;
  status: OrderStatus;
  notes: string;
  created_at: string;
};

function formatDate(value: string) {
  return new Date(value).toLocaleString("en-GH", {
    timeZone: "Africa/Accra",
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default async function AdminOrdersPage() {
  const [products, orders] = await Promise.all([
    query<OrderableProduct>(
      `SELECT id, name, price, sizes, inventory
       FROM products ORDER BY name ASC`
    ),
    query<OrderRow>(
      `SELECT o.id, c.name AS customer_name, c.phone, o.product_name, o.size,
              o.quantity, o.unit_price, o.total_amount, o.status, o.notes, o.created_at
       FROM orders o JOIN customers c ON c.id = o.customer_id
       ORDER BY o.created_at DESC
       LIMIT 200`
    ),
  ]);

  return (
    <div>
      <h1 className="font-display text-3xl text-ink">Orders</h1>
      <p className="mt-2 text-sm text-ink/60">
        Record orders agreed through WhatsApp. New orders reserve their selected stock.
      </p>

      <section className="mt-6 rounded-lg border border-paper-line bg-white p-5 sm:p-6">
        <h2 className="font-display text-xl text-ink">Record an order</h2>
        <p className="mb-5 mt-1 text-sm text-ink/55">
          The customer is saved to your records and the reserved quantity is removed from stock.
        </p>
        <AdminOrderForm products={products} />
      </section>

      <section className="mt-10">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-2xl text-ink">Recent orders</h2>
          <span className="text-sm text-ink/50">Latest {orders.length}</span>
        </div>
        {orders.length === 0 ? (
          <p className="mt-4 rounded-lg border border-paper-line bg-white p-5 text-sm text-ink/60">
            No orders recorded yet.
          </p>
        ) : (
          <div className="mt-4 flex flex-col gap-3">
            {orders.map((order) => (
              <article
                key={order.id}
                className="rounded-lg border border-paper-line bg-white p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-ink">{order.customer_name}</p>
                    <a href={`tel:${order.phone}`} className="text-sm text-ink/55 hover:text-orange-deep">
                      {order.phone}
                    </a>
                  </div>
                  <div className="text-right">
                    <p className="font-tag font-bold text-orange-deep">
                      GHS {Number(order.total_amount).toFixed(2)}
                    </p>
                    <p className="text-xs text-ink/45">{formatDate(order.created_at)}</p>
                  </div>
                </div>
                <div className="mt-3 border-t border-paper-line pt-3">
                  <p className="text-sm text-ink">
                    {order.product_name} · Size {order.size} · Qty {order.quantity}
                  </p>
                  <p className="mt-1 text-xs text-ink/50">
                    {ORDER_STATUS_LABEL[order.status]} · GHS {Number(order.unit_price).toFixed(2)} each
                  </p>
                  {order.notes ? (
                    <p className="mt-2 whitespace-pre-wrap text-sm text-ink/65">{order.notes}</p>
                  ) : null}
                  <div className="mt-3">
                    <OrderStatusForm orderId={order.id} status={order.status} />
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
