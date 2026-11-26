import Link from "next/link";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

type CustomerRow = {
  id: string;
  name: string;
  phone: string;
  email: string;
  created_at: string;
  order_count: number | string;
  total_spend: number | string;
  last_order_at: string | null;
};

function formatDate(value: string | null) {
  return value
    ? new Date(value).toLocaleDateString("en-GH", {
        timeZone: "Africa/Accra",
        dateStyle: "medium",
      })
    : "No orders yet";
}

export default async function AdminCustomersPage() {
  const customers = await query<CustomerRow>(
    `SELECT c.id, c.name, c.phone, c.email, c.created_at,
            COUNT(o.id) FILTER (WHERE o.status <> 'cancelled') AS order_count,
            COALESCE(SUM(o.total_amount) FILTER (
              WHERE o.status IN ('paid','ready','completed')
            ), 0) AS total_spend,
            MAX(o.created_at) FILTER (WHERE o.status <> 'cancelled') AS last_order_at
     FROM customers c
     LEFT JOIN orders o ON o.customer_id = c.id
     GROUP BY c.id
     ORDER BY c.created_at DESC`
  );

  return (
    <div>
      <h1 className="font-display text-3xl text-ink">Customers</h1>
      <p className="mt-2 text-sm text-ink/60">
        Customers are added and updated when you record an order.
      </p>
      {customers.length === 0 ? (
        <p className="mt-6 rounded-lg border border-paper-line bg-white p-5 text-sm text-ink/60">
          No customer records yet.
        </p>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-lg border border-paper-line bg-white">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-paper-line text-xs uppercase tracking-wide text-ink/50">
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">Orders</th>
                <th className="px-4 py-3 font-medium">Paid spend</th>
                <th className="px-4 py-3 font-medium">Last order</th>
                <th className="px-4 py-3 font-medium">Customer since</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((customer) => (
                <tr key={customer.id} className="border-b border-paper-line last:border-0">
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/customers/${customer.id}`}
                      className="font-medium text-ink hover:text-orange-deep hover:underline"
                    >
                      {customer.name}
                    </Link>
                    <a href={`tel:${customer.phone}`} className="text-xs text-ink/55 hover:text-orange-deep">
                      {customer.phone}
                    </a>
                    {customer.email ? (
                      <p className="text-xs text-ink/45">{customer.email}</p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-ink/75">{Number(customer.order_count)}</td>
                  <td className="px-4 py-3 font-tag text-ink/75">
                    GHS {Number(customer.total_spend).toFixed(2)}
                  </td>
                  <td className="px-4 py-3 text-ink/60">{formatDate(customer.last_order_at)}</td>
                  <td className="px-4 py-3 text-ink/60">{formatDate(customer.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
