import { deactivatePromotion } from "@/app/admin/business-actions";
import FormSubmitButton from "@/components/admin/FormSubmitButton";
import PromotionForm from "@/components/admin/PromotionForm";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

type ProductChoice = { id: string; name: string; price: number | string };
type PromotionRow = {
  id: string;
  product_name: string;
  title: string;
  sale_price: number | string;
  starts_at: string;
  ends_at: string;
  active: boolean;
};

function formatDate(value: string) {
  return new Date(value).toLocaleString("en-GH", {
    timeZone: "Africa/Accra",
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default async function AdminPromotionsPage() {
  const [products, promotions] = await Promise.all([
    query<ProductChoice>("SELECT id, name, price FROM products ORDER BY name ASC"),
    query<PromotionRow>(
      `SELECT p.id, p.title, p.sale_price, p.starts_at, p.ends_at, p.active,
              product.name AS product_name
       FROM promotions p JOIN products product ON product.id = p.product_id
       ORDER BY p.starts_at DESC LIMIT 100`
    ),
  ]);

  const now = Date.now();

  return (
    <div>
      <h1 className="font-display text-3xl text-ink">Promotions</h1>
      <p className="mt-2 text-sm text-ink/60">
        Schedule sale prices by product. Live prices appear on the shop and product pages.
      </p>

      <section className="mt-6 rounded-lg border border-paper-line bg-white p-5 sm:p-6">
        <h2 className="font-display text-xl text-ink">Schedule a sale</h2>
        <p className="mb-5 mt-1 text-sm text-ink/55">
          Times use Ghana time. A product can have only one active promotion in a given time range.
        </p>
        <PromotionForm
          products={products.map((product) => ({
            ...product,
            price: Number(product.price),
          }))}
        />
      </section>

      <section className="mt-10">
        <h2 className="font-display text-2xl text-ink">Scheduled and past promotions</h2>
        {promotions.length === 0 ? (
          <p className="mt-4 rounded-lg border border-paper-line bg-white p-5 text-sm text-ink/60">
            No promotions yet.
          </p>
        ) : (
          <div className="mt-4 flex flex-col gap-3">
            {promotions.map((promotion) => {
              const starts = new Date(promotion.starts_at).getTime();
              const ends = new Date(promotion.ends_at).getTime();
              const label = !promotion.active
                ? "Paused"
                : starts > now
                  ? "Scheduled"
                  : ends <= now
                    ? "Expired"
                    : "Live";
              return (
                <article key={promotion.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-paper-line bg-white p-4">
                  <div>
                    <p className="font-medium text-ink">{promotion.title} · {promotion.product_name}</p>
                    <p className="mt-1 font-tag text-sm text-orange-deep">
                      GHS {Number(promotion.sale_price).toFixed(2)}
                    </p>
                    <p className="mt-1 text-xs text-ink/50">
                      {formatDate(promotion.starts_at)} – {formatDate(promotion.ends_at)} · Ghana time
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${label === "Live" ? "bg-teal/15 text-teal-deep" : "bg-paper-dim text-ink/60"}`}>
                      {label}
                    </span>
                    {promotion.active ? (
                      <form action={deactivatePromotion.bind(null, promotion.id)}>
                        <FormSubmitButton className="rounded-md border border-paper-line px-3 py-1.5 text-xs text-ink/70 hover:bg-paper-dim">
                          Pause
                        </FormSubmitButton>
                      </form>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
