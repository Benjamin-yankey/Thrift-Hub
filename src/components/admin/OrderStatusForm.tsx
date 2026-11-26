"use client";

import { useActionState } from "react";
import { updateOrderStatus } from "@/app/admin/business-actions";
import {
  INITIAL_BUSINESS_ACTION_STATE,
  ORDER_STATUSES,
  ORDER_STATUS_LABEL,
  type OrderStatus,
} from "@/lib/business";
import FormSubmitButton from "@/components/admin/FormSubmitButton";

export default function OrderStatusForm({
  orderId,
  status,
}: {
  orderId: string;
  status: OrderStatus;
}) {
  const action = updateOrderStatus.bind(null, orderId);
  const [state, formAction] = useActionState(
    action,
    INITIAL_BUSINESS_ACTION_STATE
  );

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <select
        name="status"
        defaultValue={status}
        aria-label="Order status"
        className="rounded-md border border-paper-line bg-white px-2.5 py-1.5 text-xs text-ink outline-none focus:border-orange-deep"
      >
        {ORDER_STATUSES.map((value) => (
          <option key={value} value={value}>
            {ORDER_STATUS_LABEL[value]}
          </option>
        ))}
      </select>
      <FormSubmitButton className="rounded-md border border-paper-line px-2.5 py-1.5 text-xs text-ink hover:bg-paper-dim">
        Save
      </FormSubmitButton>
      {state.message ? (
        <span
          role={state.status === "error" ? "alert" : "status"}
          className={`text-xs ${state.status === "error" ? "text-red-700" : "text-teal-deep"}`}
        >
          {state.message}
        </span>
      ) : null}
    </form>
  );
}
