export const ORDER_STATUSES = [
  "pending",
  "paid",
  "ready",
  "completed",
  "cancelled",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type BusinessActionState = {
  status: "idle" | "error" | "success";
  message: string;
};

export const INITIAL_BUSINESS_ACTION_STATE: BusinessActionState = {
  status: "idle",
  message: "",
};

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "Pending",
  paid: "Paid",
  ready: "Ready for pickup",
  completed: "Completed",
  cancelled: "Cancelled",
};
