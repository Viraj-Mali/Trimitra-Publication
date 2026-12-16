import { getServerEnv, isShiprocketConfigured } from "@/lib/env";
import { logEvent } from "@/lib/utils/logger";
import type { Order, SiteSettings } from "@/types/database";

const SHIPROCKET_BASE = "https://apiv2.shiprocket.in/v1/external";

let cachedToken: { token: string; expiresAt: number } | null = null;

export function invalidateShiprocketToken() {
  cachedToken = null;
}

async function getShiprocketToken(forceRefresh = false): Promise<string> {
  if (!forceRefresh && cachedToken && cachedToken.expiresAt > Date.now() + 60_000) {
    return cachedToken.token;
  }

  const { shiprocketEmail, shiprocketPassword } = getServerEnv();
  if (!shiprocketEmail || !shiprocketPassword) {
    throw new Error("Shiprocket credentials are not configured.");
  }

  const res = await fetch(`${SHIPROCKET_BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: shiprocketEmail,
      password: shiprocketPassword,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) {
    throw new Error(`Shiprocket authentication failed (${res.status})`);
  }

  const json = (await res.json()) as { token?: string };
  if (!json.token) {
    throw new Error("Shiprocket login response missing token");
  }

  cachedToken = {
    token: json.token,
    expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000,
  };
  return json.token;
}

async function shiprocketFetch(
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  let token = await getShiprocketToken();
  const makeRequest = (authToken: string) =>
    fetch(`${SHIPROCKET_BASE}${path}`, {
      ...init,
      headers: {
        ...(init.headers || {}),
        Authorization: `Bearer ${authToken}`,
      },
      signal: AbortSignal.timeout(12_000),
    });

  let res = await makeRequest(token);
  if (res.status === 401) {
    invalidateShiprocketToken();
    token = await getShiprocketToken(true);
    res = await makeRequest(token);
  }
  return res;
}

export interface ShippingQuote {
  shippingCharges: number;
  serviceable: boolean;
  courierName: string;
  estimatedDays: string | null;
  source: "shiprocket" | "fallback";
}

export async function calculateShippingQuote(params: {
  deliveryPincode: string;
  totalWeightGrams: number;
  subtotal: number;
  settings: SiteSettings;
}): Promise<ShippingQuote> {
  const { deliveryPincode, totalWeightGrams, subtotal, settings } = params;

  const fallbackAmount =
    settings.free_shipping_threshold > 0 &&
    subtotal >= settings.free_shipping_threshold
      ? 0
      : settings.flat_shipping_fee;

  if (!isShiprocketConfigured()) {
    return {
      shippingCharges: fallbackAmount,
      serviceable: true,
      courierName: "Standard Courier",
      estimatedDays: "4-7 business days",
      source: "fallback",
    };
  }

  try {
    const { shiprocketPickupPincode } = getServerEnv();
    const weightKg = Math.max(0.25, Number((totalWeightGrams / 1000).toFixed(2)));

    const qs = new URLSearchParams({
      pickup_postcode: shiprocketPickupPincode,
      delivery_postcode: deliveryPincode,
      weight: String(weightKg),
      cod: "0",
    });

    const res = await shiprocketFetch(`/courier/serviceability/?${qs.toString()}`);

    if (!res.ok) {
      throw new Error(`Shiprocket serviceability HTTP ${res.status}`);
    }

    const data = (await res.json()) as {
      data?: {
        available_courier_companies?: Array<{
          courier_name: string;
          rate: number;
          etd?: string;
        }>;
      };
    };

    const couriers = data.data?.available_courier_companies ?? [];
    if (couriers.length === 0) {
      return {
        shippingCharges: fallbackAmount,
        serviceable: false,
        courierName: "Unavailable",
        estimatedDays: null,
        source: "shiprocket",
      };
    }

    const best = [...couriers].sort((a, b) => a.rate - b.rate)[0];
    const rate =
      settings.free_shipping_threshold > 0 &&
      subtotal >= settings.free_shipping_threshold
        ? 0
        : Math.ceil(Number(best.rate || fallbackAmount));

    return {
      shippingCharges: rate,
      serviceable: true,
      courierName: best.courier_name,
      estimatedDays: best.etd || "3-6 business days",
      source: "shiprocket",
    };
  } catch (err) {
    logEvent("warn", "shiprocket.rate_fallback", {
      error: err instanceof Error ? err.message : "unknown",
    });
    return {
      shippingCharges: fallbackAmount,
      serviceable: true,
      courierName: "Standard Courier",
      estimatedDays: "4-7 business days",
      source: "fallback",
    };
  }
}

export interface BookedShipmentResult {
  shiprocketOrderId: string;
  shiprocketShipmentId: string;
  courierName: string | null;
  awbNumber: string | null;
  trackingUrl: string | null;
  shippingLabelUrl: string | null;
  awbError?: string | null;
}

export async function bookShiprocketCourier(
  order: Order
): Promise<BookedShipmentResult> {
  if (!isShiprocketConfigured()) {
    throw new Error(
      "Shiprocket credentials are not configured. Set SHIPROCKET_API_EMAIL and SHIPROCKET_API_PASSWORD."
    );
  }

  const { shiprocketPickupLocation } = getServerEnv();
  const addr = order.shipping_address_snapshot;
  const items = order.order_items ?? [];

  const totalWeightKg = Math.max(
    0.25,
    Number(
      (
        items.reduce((sum, i) => sum + i.weight_grams_snapshot * i.quantity, 0) /
        1000
      ).toFixed(2)
    )
  );

  const createOrderRes = await shiprocketFetch("/orders/create/adhoc", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      order_id: order.order_number,
      order_date: new Date(order.created_at)
        .toISOString()
        .slice(0, 16)
        .replace("T", " "),
      pickup_location: shiprocketPickupLocation,
      billing_customer_name: addr.full_name,
      billing_last_name: "",
      billing_address: addr.address_line1,
      billing_address_2: addr.address_line2 || "",
      billing_city: addr.city,
      billing_pincode: addr.pin_code,
      billing_state: addr.state,
      billing_country: "India",
      billing_email: addr.email,
      billing_phone: addr.phone,
      shipping_is_billing: true,
      order_items: items.map((item) => ({
        name: item.title_snapshot.slice(0, 100),
        sku: (item.book_id || item.combo_id || item.id).slice(0, 40),
        units: item.quantity,
        selling_price: item.unit_price,
      })),
      payment_method: "Prepaid",
      sub_total: Number(order.total_amount),
      length: 25,
      breadth: 18,
      height: 5,
      weight: totalWeightKg,
    }),
  });

  if (!createOrderRes.ok) {
    const text = await createOrderRes.text();
    throw new Error(`Shiprocket order creation failed: ${text}`);
  }

  const created = (await createOrderRes.json()) as {
    order_id?: number;
    shipment_id?: number;
  };

  if (!created.order_id || !created.shipment_id) {
    throw new Error("Shiprocket did not return order_id or shipment_id");
  }

  let awbNumber: string | null = null;
  let courierName: string | null = null;
  let trackingUrl: string | null = null;
  let shippingLabelUrl: string | null = null;
  let awbError: string | null = null;

  const awbRes = await shiprocketFetch("/courier/assign/awb", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ shipment_id: created.shipment_id }),
  });

  if (awbRes.ok) {
    const awbJson = (await awbRes.json()) as {
      awb_assign_status?: number;
      response?: {
        data?: {
          awb_code?: string;
          courier_name?: string;
        };
      };
    };
    awbNumber = awbJson.response?.data?.awb_code || null;
    courierName = awbJson.response?.data?.courier_name || null;
    if (awbNumber) {
      trackingUrl = `https://shiprocket.co/tracking/${encodeURIComponent(awbNumber)}`;
    } else {
      awbError = "AWB not assigned yet by Shiprocket";
    }
  } else {
    awbError = `Shiprocket AWB assignment HTTP ${awbRes.status}`;
  }

  if (awbNumber) {
    const labelRes = await shiprocketFetch("/courier/generate/label", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shipment_id: [created.shipment_id] }),
    });

    if (labelRes.ok) {
      const labelJson = (await labelRes.json()) as { label_url?: string };
      shippingLabelUrl = labelJson.label_url || null;
    }
  }

  return {
    shiprocketOrderId: String(created.order_id),
    shiprocketShipmentId: String(created.shipment_id),
    courierName,
    awbNumber,
    trackingUrl,
    shippingLabelUrl,
    awbError,
  };
}

export async function cancelShiprocketOrder(
  shiprocketOrderId: string
): Promise<boolean> {
  if (!isShiprocketConfigured() || !shiprocketOrderId) return false;
  try {
    const res = await shiprocketFetch("/orders/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: [Number(shiprocketOrderId)] }),
    });
    return res.ok;
  } catch (err) {
    logEvent("warn", "shiprocket.cancel_failed", {
      shiprocketOrderId,
      error: err instanceof Error ? err.message : "unknown",
    });
    return false;
  }
}
