import { notFound } from "next/navigation";
import Link from "next/link";
import { ORDER_STATUS_LABEL, type OrderStatus } from "@/lib/business";
import { query, queryOne } from "@/lib/db";

export const dynamic = "force-dynamic";

type Customer = {
  id: string;
  name: string;
  phone: string;
  email: string;
  created_at: string;
};

type CustomerOrder = {
  id: string;
  product_name: string;
  size: string;
  quantity: number;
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

export default async function AdminCustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const customer = await queryOne<Customer>(
    "SELECT id, name, phone, email, created_at FROM customers WHERE id = $1",
    [id]
  );
  if (!customer) notFound();

  const orders = await query<CustomerOrder>(
    `SELECT id, product_name, size, quantity, total_amount, status, notes, created_at
     FROM orders WHERE customer_id = $1
     ORDER BY created_at DESC`,
    [id]
  );

  return (
    <div>
      <Link href="/admin/customers" className="text-sm text-orange-deep hover:underline">
        ← Customers
      </Link>
      <h1 className="mt-3 font-display text-3xl text-ink">{customer.name}</h1>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-ink/60">
        <a href={`tel:${customer.phone}`} className="hover:text-orange-deep">{customer.phone}</a>
        {customer.email ? <a href={`mailto:${customer.email}`} className="hover:text-orange-deep">{customer.email}</a> : null}
        <span>Customer since {formatDate(customer.created_at)}</span>
      </div>

      <section className="mt-8">
        <h2 className="font-display text-2xl text-ink">Order history</h2>
        {orders.length === 0 ? (
          <p className="mt-4 rounded-lg border border-paper-line bg-white p-5 text-sm text-ink/60">
            No orders recorded.
          </p>
        ) : (
          <div className="mt-4 flex flex-col gap-3">
            {orders.map((order) => (
              <article key={order.id} className="rounded-lg border border-paper-line bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-ink">{order.product_name} · Size {order.size}</p>
                    <p className="mt-1 text-sm text-ink/55">Qty {order.quantity} · {ORDER_STATUS_LABEL[order.status]}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-tag font-bold text-orange-deep">GHS {Number(order.total_amount).toFixed(2)}</p>
                    <time className="text-xs text-ink/45">{formatDate(order.created_at)}</time>
                  </div>
                </div>
                {order.notes ? <p className="mt-3 whitespace-pre-wrap text-sm text-ink/65">{order.notes}</p> : null}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
