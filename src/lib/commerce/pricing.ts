import type { Coupon } from "@/types/database";

export interface CouponValidationResult {
  valid: boolean;
  discountAmount: number;
  reason?: string;
}

export function evaluateCouponDiscount(
  coupon: Coupon,
  subtotal: number,
  now = new Date()
): CouponValidationResult {
  if (!coupon.is_active) {
    return { valid: false, discountAmount: 0, reason: "This coupon is inactive." };
  }

  if (coupon.valid_from && new Date(coupon.valid_from) > now) {
    return { valid: false, discountAmount: 0, reason: "This coupon is not active yet." };
  }

  if (coupon.valid_until && new Date(coupon.valid_until) < now) {
    return { valid: false, discountAmount: 0, reason: "This coupon has expired." };
  }

  if (
    coupon.usage_limit !== null &&
    coupon.used_count >= coupon.usage_limit
  ) {
    return {
      valid: false,
      discountAmount: 0,
      reason: "This coupon has reached its usage limit.",
    };
  }

  if (subtotal < Number(coupon.min_order_amount)) {
    return {
      valid: false,
      discountAmount: 0,
      reason: `Minimum order amount of ₹${coupon.min_order_amount} required.`,
    };
  }

  let discount = 0;
  if (coupon.discount_type === "percentage") {
    discount = (subtotal * Number(coupon.discount_value)) / 100;
    if (
      coupon.max_discount_amount !== null &&
      Number(coupon.max_discount_amount) > 0
    ) {
      discount = Math.min(discount, Number(coupon.max_discount_amount));
    }
  } else {
    discount = Number(coupon.discount_value);
  }

  discount = Math.min(subtotal, Math.max(0, Math.round(discount * 100) / 100));

  return { valid: true, discountAmount: discount };
}

export function computeOrderTotals(params: {
  subtotal: number;
  discountAmount: number;
  shippingCharges: number;
  gstRatePercent: number;
}) {
  const taxableAmount = Math.max(0, params.subtotal - params.discountAmount);
  const taxAmount =
    params.gstRatePercent > 0
      ? Math.round(((taxableAmount * params.gstRatePercent) / 100) * 100) / 100
      : 0;
  const totalAmount =
    Math.round((taxableAmount + params.shippingCharges + taxAmount) * 100) / 100;

  return {
    subtotal: Math.round(params.subtotal * 100) / 100,
    discountAmount: Math.round(params.discountAmount * 100) / 100,
    shippingCharges: Math.round(params.shippingCharges * 100) / 100,
    taxAmount,
    totalAmount,
  };
}
