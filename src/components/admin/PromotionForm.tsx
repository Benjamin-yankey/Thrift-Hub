"use client";

import { useActionState } from "react";
import { createPromotion } from "@/app/admin/business-actions";
import { INITIAL_BUSINESS_ACTION_STATE } from "@/lib/business";
import FormSubmitButton from "@/components/admin/FormSubmitButton";

export default function PromotionForm({
  products,
}: {
  products: Array<{ id: string; name: string; price: number }>;
}) {
  const [state, formAction] = useActionState(
    createPromotion,
    INITIAL_BUSINESS_ACTION_STATE
  );

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
          Promotion name
          <input
            name="title"
            required
            placeholder="Weekend rack sale"
            className="rounded-md border border-paper-line bg-white px-3 py-2 font-normal outline-none focus:border-orange-deep"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
          Product
          <select
            name="product_id"
            required
            defaultValue=""
            className="rounded-md border border-paper-line bg-white px-3 py-2 font-normal outline-none focus:border-orange-deep"
          >
            <option value="" disabled>Choose a product</option>
            {products.map((product) => (
              <option key={product.id} value={product.id}>
                {product.name} · GHS {product.price}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
          Sale price (GHS)
          <input
            name="sale_price"
            type="number"
            min="0"
            step="0.01"
            required
            className="rounded-md border border-paper-line bg-white px-3 py-2 font-normal outline-none focus:border-orange-deep"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
          Starts (Ghana time)
          <input
            name="starts_at"
            type="datetime-local"
            required
            className="rounded-md border border-paper-line bg-white px-3 py-2 font-normal outline-none focus:border-orange-deep"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
          Ends (Ghana time)
          <input
            name="ends_at"
            type="datetime-local"
            required
            className="rounded-md border border-paper-line bg-white px-3 py-2 font-normal outline-none focus:border-orange-deep"
          />
        </label>
      </div>
      {state.status === "error" ? (
        <p role="alert" className="text-sm text-red-700">{state.message}</p>
      ) : null}
      <div>
        <FormSubmitButton
          disabled={products.length === 0}
          className="rounded-md bg-orange-deep px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
        >
          Schedule promotion
        </FormSubmitButton>
      </div>
    </form>
  );
}
