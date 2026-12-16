import type { OrderStatus, PaymentStatus } from "@/types/database";

const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; classes: string }
> = {
  new_order: {
    label: "New Order",
    classes: "bg-amber-100 text-amber-900 border-amber-300",
  },
  confirmed: {
    label: "Confirmed",
    classes: "bg-sky-100 text-sky-900 border-sky-300",
  },
  processing: {
    label: "Processing",
    classes: "bg-indigo-100 text-indigo-900 border-indigo-300",
  },
  shipped: {
    label: "Shipped",
    classes: "bg-blue-100 text-blue-900 border-blue-300",
  },
  in_transit: {
    label: "In Transit",
    classes: "bg-cyan-100 text-cyan-900 border-cyan-300",
  },
  delivered: {
    label: "Delivered",
    classes: "bg-emerald-100 text-emerald-900 border-emerald-300",
  },
  cancelled: {
    label: "Cancelled",
    classes: "bg-rose-100 text-rose-900 border-rose-300",
  },
  returned: {
    label: "Returned",
    classes: "bg-slate-200 text-slate-900 border-slate-300",
  },
};

const PAYMENT_STATUS_META: Record<
  PaymentStatus,
  { label: string; classes: string }
> = {
  pending: {
    label: "Pending",
    classes: "bg-amber-100 text-amber-900 border-amber-300",
  },
  paid: {
    label: "Paid",
    classes: "bg-emerald-100 text-emerald-900 border-emerald-300",
  },
  failed: {
    label: "Failed",
    classes: "bg-rose-100 text-rose-900 border-rose-300",
  },
  refunded: {
    label: "Refunded",
    classes: "bg-slate-200 text-slate-900 border-slate-300",
  },
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const meta = ORDER_STATUS_META[status] ?? ORDER_STATUS_META.new_order;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.classes}`}
    >
      {meta.label}
    </span>
  );
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const meta = PAYMENT_STATUS_META[status] ?? PAYMENT_STATUS_META.pending;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.classes}`}
    >
      {meta.label}
    </span>
  );
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  new_order: "New Order",
  confirmed: "Confirmed",
  processing: "Processing",
  shipped: "Shipped",
  in_transit: "In Transit",
  delivered: "Delivered",
  cancelled: "Cancelled",
  returned: "Returned",
};
