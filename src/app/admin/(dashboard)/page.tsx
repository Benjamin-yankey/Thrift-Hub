import Image from "next/image";
import Link from "next/link";
import { query } from "@/lib/db";
import {
  isUploadedMediaUrl,
  STATUS_LABEL,
  type ProductStatus,
} from "@/lib/site";
import type { ProductRow } from "@/lib/products";
import {
  moveProduct,
  setFeatured,
} from "@/app/admin/actions";
import DeleteProductButton from "@/components/admin/DeleteProductButton";
import FormSubmitButton from "@/components/admin/FormSubmitButton";

export const dynamic = "force-dynamic";

type SalesSummary = {
  order_count: string;
  pending_count: string;
  paid_order_count: string;
  lifetime_revenue: string;
  recent_revenue: string;
};

type BestSeller = {
  product_name: string;
  units_sold: string;
  revenue: string;
};

async function getAllProducts(): Promise<ProductRow[]> {
  const data = await query<ProductRow>(
    `SELECT id, slug, name, category, price, currency, sizes, inventory, low_stock_threshold, description, images, image_alt, material, video_url, status, featured, sort_order, created_at, updated_at
     FROM products
     ORDER BY sort_order ASC`
  );
  return data;
}

const STATUS_BADGE: Record<ProductStatus, string> = {
  new: "bg-teal/20 text-teal-deep",
  "low-stock": "bg-orange/20 text-orange-deep",
  "last-one": "bg-orange-outline/20 text-orange-deep",
  "sold-out": "bg-ink/10 text-ink/70",
  "coming-soon": "bg-gold/20 text-ink",
};

function getStockCount(product: ProductRow) {
  return Object.values(product.inventory ?? {}).reduce(
    (total, quantity) => total + Number(quantity || 0),
    0
  );
}

function getStockStatus(product: ProductRow): ProductStatus {
  if (product.status === "coming-soon") return product.status;
  const stockCount = getStockCount(product);
  if (stockCount === 0) return "sold-out";
  if (product.status !== "new") return product.status;
  if (stockCount === 1) return "last-one";
  if (stockCount <= Number(product.low_stock_threshold ?? 1)) return "low-stock";
  return "new";
}

export default async function AdminProductsPage() {
  const [products, summary, bestSellers, customerCount] = await Promise.all([
    getAllProducts(),
    query<SalesSummary>(
      `SELECT
         COUNT(*) FILTER (WHERE status <> 'cancelled') AS order_count,
         COUNT(*) FILTER (WHERE status = 'pending') AS pending_count,
         COUNT(*) FILTER (WHERE status IN ('paid','ready','completed')) AS paid_order_count,
         COALESCE(SUM(total_amount) FILTER (
           WHERE status IN ('paid','ready','completed')
         ), 0) AS lifetime_revenue,
         COALESCE(SUM(total_amount) FILTER (
           WHERE status IN ('paid','ready','completed')
             AND created_at >= now() - interval '30 days'
         ), 0) AS recent_revenue
       FROM orders`
    ).then((rows) => rows[0]),
    query<BestSeller>(
      `SELECT product_name,
              SUM(quantity) FILTER (WHERE status IN ('paid','ready','completed')) AS units_sold,
              SUM(total_amount) FILTER (WHERE status IN ('paid','ready','completed')) AS revenue
       FROM orders
       GROUP BY product_name
       HAVING COALESCE(SUM(quantity) FILTER (
         WHERE status IN ('paid','ready','completed')
       ), 0) > 0
       ORDER BY units_sold DESC
       LIMIT 5`
    ),
    query<{ count: string }>("SELECT COUNT(*) AS count FROM customers").then(
      (rows) => Number(rows[0]?.count ?? 0)
    ),
  ]);
  const sales = summary ?? {
    order_count: "0",
    pending_count: "0",
    paid_order_count: "0",
    lifetime_revenue: "0",
    recent_revenue: "0",
  };
  const stockAlerts = products.flatMap((product) => {
    const threshold = Number(product.low_stock_threshold ?? 1);
    return Object.entries(product.inventory ?? {})
      .filter(([, quantity]) => Number(quantity) <= threshold)
      .map(([size, quantity]) => ({
        id: `${product.id}-${size}`,
        product: product.name,
        size,
        quantity: Number(quantity),
      }));
  });

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="font-display text-3xl text-ink">Products</h1>
        <Link
          href="/admin/products/new"
          className="rounded-md bg-orange-deep px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
        >
          + Add product
        </Link>
      </div>

      <section className="mt-6">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Paid revenue · 30 days", value: `GHS ${Number(sales.recent_revenue).toFixed(2)}` },
            { label: "Paid revenue · all time", value: `GHS ${Number(sales.lifetime_revenue).toFixed(2)}` },
            { label: "Orders · paid / pending", value: `${Number(sales.paid_order_count)} paid · ${Number(sales.pending_count)} pending` },
            { label: "Customers", value: String(customerCount) },
          ].map((metric) => (
            <div key={metric.label} className="rounded-lg border border-paper-line bg-white p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-ink/45">{metric.label}</p>
              <p className="mt-2 font-tag text-lg font-bold text-ink">{metric.value}</p>
            </div>
          ))}
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className="rounded-lg border border-paper-line bg-white p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-xl text-ink">Stock alerts</h2>
              <Link href="/admin" className="text-xs text-orange-deep hover:underline">Manage products</Link>
            </div>
            {stockAlerts.length ? (
              <ul className="mt-3 flex flex-col divide-y divide-paper-line">
                {stockAlerts.slice(0, 8).map((alert) => (
                  <li key={alert.id} className="flex justify-between gap-3 py-2 text-sm">
                    <span className="text-ink/75">{alert.product} · {alert.size}</span>
                    <span className={`font-medium ${alert.quantity === 0 ? "text-red-700" : "text-orange-deep"}`}>
                      {alert.quantity === 0 ? "Out of stock" : `${alert.quantity} left`}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-ink/50">No low stock alerts.</p>
            )}
          </div>

          <div className="rounded-lg border border-paper-line bg-white p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-xl text-ink">Top sellers</h2>
              <Link href="/admin/orders" className="text-xs text-orange-deep hover:underline">View orders</Link>
            </div>
            {bestSellers.length ? (
              <ol className="mt-3 flex flex-col divide-y divide-paper-line">
                {bestSellers.map((seller, index) => (
                  <li key={seller.product_name} className="flex justify-between gap-3 py-2 text-sm">
                    <span className="text-ink/75">{index + 1}. {seller.product_name} · {Number(seller.units_sold)} sold</span>
                    <span className="font-tag text-ink/60">GHS {Number(seller.revenue).toFixed(2)}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-3 text-sm text-ink/50">Paid orders will appear here.</p>
            )}
          </div>
        </div>
      </section>

      {products.length === 0 ? (
        <p className="mt-8 text-sm text-ink/60">
          No products yet. Add your first one.
        </p>
      ) : (
        <>
        {/* Mobile: one card per product, everything stacked — no sideways scrolling. */}
        <div className="mt-6 flex flex-col gap-3 sm:hidden">
          {products.map((product, index) => (
            <div
              key={product.id}
              className="rounded-lg border border-paper-line bg-white p-4"
            >
              <div className="flex items-center gap-3">
                <div className="relative h-14 w-14 flex-none overflow-hidden rounded bg-cloud">
                  {product.images[0] ? (
                    <Image
                      src={product.images[0]}
                      alt=""
                      unoptimized={isUploadedMediaUrl(product.images[0])}
                      fill
                      sizes="56px"
                      className="object-cover"
                    />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-ink">
                    {product.name}
                  </p>
                  <p className="truncate text-xs text-ink/40">
                    {product.slug}
                  </p>
                  <p className="mt-0.5 text-xs text-ink/60">
                    {product.category} · {product.currency} {product.price} · Stock {getStockCount(product)}
                  </p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_BADGE[getStockStatus(product)]}`}
                >
                  {STATUS_LABEL[getStockStatus(product)]}
                </span>
                <form
                  action={setFeatured.bind(
                    null,
                    product.id,
                    !product.featured
                  )}
                >
                  <FormSubmitButton
                    className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                      product.featured
                        ? "bg-teal text-ink"
                        : "bg-paper-dim text-ink/50"
                    }`}
                  >
                    {product.featured ? "Featured" : "Not featured"}
                  </FormSubmitButton>
                </form>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-paper-line pt-3">
                <div className="flex items-center gap-1">
                  <form action={moveProduct.bind(null, product.id, "up")}>
                    <FormSubmitButton
                      disabled={index === 0}
                      aria-label="Move up"
                      className="rounded border border-paper-line px-1.5 py-0.5 text-ink/70 hover:bg-paper disabled:opacity-30"
                    >
                      ↑
                    </FormSubmitButton>
                  </form>
                  <form action={moveProduct.bind(null, product.id, "down")}>
                    <FormSubmitButton
                      disabled={index === products.length - 1}
                      aria-label="Move down"
                      className="rounded border border-paper-line px-1.5 py-0.5 text-ink/70 hover:bg-paper disabled:opacity-30"
                    >
                      ↓
                    </FormSubmitButton>
                  </form>
                  <span className="ml-1 text-xs text-ink/40">
                    {product.sort_order}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <Link
                    href={`/admin/products/${product.id}/edit`}
                    className="text-sm text-orange-deep hover:underline"
                  >
                    Edit
                  </Link>
                  <DeleteProductButton
                    id={product.id}
                    name={product.name}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop/tablet: the full table. */}
        <div className="mt-6 hidden overflow-x-auto rounded-lg border border-paper-line bg-white sm:block">
          <table className="w-full min-w-[920px] text-left text-sm">
            <thead>
              <tr className="border-b border-paper-line text-xs uppercase tracking-wide text-ink/50">
                <th className="px-4 py-3 font-medium">Order</th>
                <th className="px-4 py-3 font-medium">Image</th>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Category</th>
                <th className="px-4 py-3 font-medium">Price</th>
                <th className="px-4 py-3 font-medium">Stock</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Featured</th>
                <th className="px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {products.map((product, index) => (
                <tr
                  key={product.id}
                  className="border-b border-paper-line last:border-0"
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <form action={moveProduct.bind(null, product.id, "up")}>
                        <FormSubmitButton
                          disabled={index === 0}
                          aria-label="Move up"
                          className="rounded border border-paper-line px-1.5 py-0.5 text-ink/70 hover:bg-paper disabled:opacity-30"
                        >
                          ↑
                        </FormSubmitButton>
                      </form>
                      <form
                        action={moveProduct.bind(null, product.id, "down")}
                      >
                        <FormSubmitButton
                          disabled={index === products.length - 1}
                          aria-label="Move down"
                          className="rounded border border-paper-line px-1.5 py-0.5 text-ink/70 hover:bg-paper disabled:opacity-30"
                        >
                          ↓
                        </FormSubmitButton>
                      </form>
                      <span className="ml-1 text-xs text-ink/40">
                        {product.sort_order}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="relative h-12 w-12 overflow-hidden rounded bg-cloud">
                      {product.images[0] ? (
                        <Image
                          src={product.images[0]}
                          alt=""
                          unoptimized={isUploadedMediaUrl(product.images[0])}
                          fill
                          sizes="48px"
                          className="object-cover"
                        />
                      ) : null}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-medium text-ink">
                    {product.name}
                    <div className="text-xs text-ink/40">{product.slug}</div>
                  </td>
                  <td className="px-4 py-3 text-ink/70">
                    {product.category}
                  </td>
                  <td className="px-4 py-3 text-ink/70">
                    {product.currency} {product.price}
                  </td>
                  <td className="px-4 py-3 text-ink/70">
                    {getStockCount(product)} total
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_BADGE[getStockStatus(product)]}`}
                    >
                      {STATUS_LABEL[getStockStatus(product)]}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <form
                      action={setFeatured.bind(
                        null,
                        product.id,
                        !product.featured
                      )}
                    >
                      <FormSubmitButton
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                          product.featured
                            ? "bg-teal text-ink"
                            : "bg-paper-dim text-ink/50"
                        }`}
                      >
                        {product.featured ? "Featured" : "Not featured"}
                      </FormSubmitButton>
                    </form>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Link
                        href={`/admin/products/${product.id}/edit`}
                        className="text-orange-deep hover:underline"
                      >
                        Edit
                      </Link>
                      <DeleteProductButton
                        id={product.id}
                        name={product.name}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
    </div>
  );
}
