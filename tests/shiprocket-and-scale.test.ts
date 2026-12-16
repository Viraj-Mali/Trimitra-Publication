import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SITE_SETTINGS } from "@/lib/data/storefront";
import {
  calculateShippingQuote,
  invalidateShiprocketToken,
} from "@/lib/shiprocket";

describe("Shiprocket Integration & Fallback Behavior", () => {
  const origEmail = process.env.SHIPROCKET_API_EMAIL;
  const origPass = process.env.SHIPROCKET_API_PASSWORD;

  beforeEach(() => {
    invalidateShiprocketToken();
  });

  afterEach(() => {
    process.env.SHIPROCKET_API_EMAIL = origEmail;
    process.env.SHIPROCKET_API_PASSWORD = origPass;
    vi.unstubAllGlobals();
  });

  it("uses configurable fallback shipping when Shiprocket credentials are unset", async () => {
    delete process.env.SHIPROCKET_API_EMAIL;
    delete process.env.SHIPROCKET_API_PASSWORD;

    const paidShipping = await calculateShippingQuote({
      deliveryPincode: "411030",
      totalWeightGrams: 500,
      subtotal: 450,
      settings: DEFAULT_SITE_SETTINGS,
    });
    expect(paidShipping.source).toBe("fallback");
    expect(paidShipping.shippingCharges).toBe(50);
    expect(paidShipping.serviceable).toBe(true);

    const freeShipping = await calculateShippingQuote({
      deliveryPincode: "411030",
      totalWeightGrams: 1500,
      subtotal: 1200,
      settings: DEFAULT_SITE_SETTINGS,
    });
    expect(freeShipping.shippingCharges).toBe(0);
  });

  it("refreshes Shiprocket token on 401 and picks cheapest courier", async () => {
    process.env.SHIPROCKET_API_EMAIL = "sr@example.com";
    process.env.SHIPROCKET_API_PASSWORD = "sr-password";

    let authCalls = 0;
    let serviceabilityCalls = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("/auth/login")) {
          authCalls += 1;
          return new Response(JSON.stringify({ token: `tok-${authCalls}` }), {
            status: 200,
          });
        }
        if (url.includes("/courier/serviceability/")) {
          serviceabilityCalls += 1;
          if (serviceabilityCalls === 1) {
            return new Response("Unauthorized", { status: 401 });
          }
          return new Response(
            JSON.stringify({
              data: {
                available_courier_companies: [
                  { courier_name: "ExpressAir", rate: 95, etd: "2 days" },
                  { courier_name: "Delhivery Surface", rate: 62.4, etd: "4 days" },
                ],
              },
            }),
            { status: 200 }
          );
        }
        return new Response("Not Found", { status: 404 });
      })
    );

    const quote = await calculateShippingQuote({
      deliveryPincode: "400001",
      totalWeightGrams: 900,
      subtotal: 600,
      settings: DEFAULT_SITE_SETTINGS,
    });

    expect(authCalls).toBe(2);
    expect(quote.source).toBe("shiprocket");
    expect(quote.courierName).toBe("Delhivery Surface");
    expect(quote.shippingCharges).toBe(63);
  });

  it("gracefully falls back when Shiprocket upstream throws network errors", async () => {
    process.env.SHIPROCKET_API_EMAIL = "sr@example.com";
    process.env.SHIPROCKET_API_PASSWORD = "sr-password";

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("Network timeout");
      })
    );

    const quote = await calculateShippingQuote({
      deliveryPincode: "411001",
      totalWeightGrams: 500,
      subtotal: 500,
      settings: DEFAULT_SITE_SETTINGS,
    });

    expect(quote.source).toBe("fallback");
    expect(quote.serviceable).toBe(true);
    expect(quote.shippingCharges).toBe(50);
  });
});

describe("Scale Simulation: 1,000-Book Catalog Filter & Pagination", () => {
  it("filters, sorts, and paginates 1,000 books in under 25ms", () => {
    const dataset = Array.from({ length: 1000 }, (_, i) => ({
      id: `book-${i}`,
      title: `Ayurveda Textbook Vol ${i}`,
      category: i % 2 === 0 ? "samhita" : "dravyaguna",
      language: i % 3 === 0 ? "Marathi" : "English",
      selling_price: 200 + (i % 50) * 15,
    }));

    const t0 = performance.now();
    const filtered = dataset
      .filter((b) => b.category === "samhita" && b.language === "English")
      .sort((a, b) => a.selling_price - b.selling_price);
    const page2 = filtered.slice(12, 24);
    const elapsedMs = performance.now() - t0;

    expect(page2.length).toBe(12);
    expect(elapsedMs).toBeLessThan(25);
  });
});
