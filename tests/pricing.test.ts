import { describe, expect, it } from "vitest";
import {
  computeOrderTotals,
  evaluateCouponDiscount,
} from "@/lib/commerce/pricing";
import {
  calculateDiscountPercent,
  formatINR,
  formatWeight,
  slugify,
} from "@/lib/utils/format";
import type { Coupon } from "@/types/database";

const baseCoupon: Coupon = {
  id: "11111111-1111-1111-1111-111111111111",
  code: "BAMS10",
  description: "10% off",
  discount_type: "percentage",
  discount_value: 10,
  min_order_amount: 500,
  max_discount_amount: 150,
  usage_limit: 100,
  used_count: 5,
  valid_from: null,
  valid_until: null,
  is_active: true,
  created_at: new Date().toISOString(),
};

describe("Formatting & Pricing Utilities", () => {
  it("calculates discount percentages safely", () => {
    expect(calculateDiscountPercent(500, 400)).toBe(20);
    expect(calculateDiscountPercent(500, 500)).toBe(0);
    expect(calculateDiscountPercent(0, 100)).toBe(0);
  });

  it("formats INR and weights cleanly", () => {
    expect(formatINR(500)).toContain("500");
    expect(formatWeight(450)).toBe("450 g");
    expect(formatWeight(1500)).toBe("1.5 kg");
  });

  it("slugifies multilingual titles cleanly", () => {
    expect(slugify("Charaka Samhita - Part 1!")).toBe("charaka-samhita-part-1");
  });
});

describe("Coupon & Order Total Engine", () => {
  it("applies percentage coupon with max discount cap", () => {
    const res = evaluateCouponDiscount(baseCoupon, 2000);
    expect(res.valid).toBe(true);
    expect(res.discountAmount).toBe(150);
  });

  it("rejects coupon below minimum order amount", () => {
    const res = evaluateCouponDiscount(baseCoupon, 350);
    expect(res.valid).toBe(false);
    expect(res.discountAmount).toBe(0);
  });

  it("rejects expired or exhausted coupons", () => {
    const expired = {
      ...baseCoupon,
      valid_until: "2020-01-01T00:00:00.000Z",
    };
    expect(evaluateCouponDiscount(expired, 1000).valid).toBe(false);

    const exhausted = { ...baseCoupon, usage_limit: 5, used_count: 5 };
    expect(evaluateCouponDiscount(exhausted, 1000).valid).toBe(false);
  });

  it("computes order totals with GST and shipping accurately", () => {
    const totals = computeOrderTotals({
      subtotal: 1000,
      discountAmount: 100,
      shippingCharges: 50,
      gstRatePercent: 0,
    });
    expect(totals.subtotal).toBe(1000);
    expect(totals.discountAmount).toBe(100);
    expect(totals.shippingCharges).toBe(50);
    expect(totals.taxAmount).toBe(0);
    expect(totals.totalAmount).toBe(950);
  });
});
