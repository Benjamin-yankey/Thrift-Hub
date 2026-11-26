"use client";

import { useActionState } from "react";
import { createOrder } from "@/app/admin/business-actions";
import {
  INITIAL_BUSINESS_ACTION_STATE,
} from "@/lib/business";
import FormSubmitButton from "@/components/admin/FormSubmitButton";

export default function AdminOrderForm({
  products,
}: {
  products: Array<{
    id: string;
    name: string;
    price: number;
    sizes: string[];
    inventory: Record<string, number>;
  }>;
}) {
  const [state, formAction] = useActionState(
    createOrder,
    INITIAL_BUSINESS_ACTION_STATE
  );
  const stockedOptions = products.flatMap((product) =>
    product.sizes
      .filter((size) => Number(product.inventory?.[size] ?? 0) > 0)
      .map((size) => ({
        value: `${product.id}::${size}`,
        label: `${product.name} · ${size} (${product.inventory[size]} in stock)`,
      }))
  );

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
          Customer name
          <input
            name="customer_name"
            required
            autoComplete="name"
            className="rounded-md border border-paper-line bg-white px-3 py-2 font-normal outline-none focus:border-orange-deep"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
          Phone / WhatsApp
          <input
            name="phone"
            required
            autoComplete="tel"
            type="tel"
            className="rounded-md border border-paper-line bg-white px-3 py-2 font-normal outline-none focus:border-orange-deep"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
          Email (optional)
          <input
            name="email"
            type="email"
            autoComplete="email"
            className="rounded-md border border-paper-line bg-white px-3 py-2 font-normal outline-none focus:border-orange-deep"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
          Product and size
          <select
            name="product_size"
            required
            defaultValue=""
            disabled={stockedOptions.length === 0}
            className="rounded-md border border-paper-line bg-white px-3 py-2 font-normal outline-none focus:border-orange-deep disabled:opacity-50"
          >
            <option value="" disabled>
              {stockedOptions.length ? "Choose a product and size" : "No stock available"}
            </option>
            {stockedOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
          Quantity
          <input
            name="quantity"
            type="number"
            min="1"
            step="1"
            defaultValue="1"
            required
            className="rounded-md border border-paper-line bg-white px-3 py-2 font-normal outline-none focus:border-orange-deep"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink sm:col-span-2">
          Notes (optional)
          <textarea
            name="notes"
            rows={2}
            className="rounded-md border border-paper-line bg-white px-3 py-2 font-normal outline-none focus:border-orange-deep"
          />
        </label>
      </div>
      {state.status === "error" ? (
        <p role="alert" className="text-sm text-red-700">{state.message}</p>
      ) : null}
      <div>
        <FormSubmitButton
          disabled={stockedOptions.length === 0}
          className="rounded-md bg-orange-deep px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
        >
          Save pending order
        </FormSubmitButton>
      </div>
    </form>
  );
}
