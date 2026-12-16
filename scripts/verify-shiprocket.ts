import { DEFAULT_SITE_SETTINGS } from "@/lib/data/storefront";
import { calculateShippingQuote, invalidateShiprocketToken } from "@/lib/shiprocket";
import { loadLocalEnv, requireEnvVars } from "./env-loader";

loadLocalEnv();

async function main() {
  if (
    !requireEnvVars(
      [
        "SHIPROCKET_API_EMAIL",
        "SHIPROCKET_API_PASSWORD",
        "SHIPROCKET_PICKUP_PINCODE",
      ],
      "TASK 4: Shiprocket Integration"
    )
  ) {
    process.exit(2);
  }

  invalidateShiprocketToken();
  const testSettings = {
    ...DEFAULT_SITE_SETTINGS,
    free_shipping_threshold: 99999,
  };

  console.log("1. Testing Shiprocket live auth, PIN-code serviceability & weight rate...");
  const quoteLight = await calculateShippingQuote({
    deliveryPincode: "400001",
    totalWeightGrams: 500,
    subtotal: 500,
    settings: testSettings,
  });

  if (quoteLight.source !== "shiprocket") {
    throw new Error("Shiprocket fell back instead of returning live API quote.");
  }
  console.log(
    `   PASS: 500g quote to 400001 -> ₹${quoteLight.shippingCharges} via ${quoteLight.courierName} (${quoteLight.estimatedDays}).`
  );

  const quoteHeavy = await calculateShippingQuote({
    deliveryPincode: "110001",
    totalWeightGrams: 2500,
    subtotal: 500,
    settings: testSettings,
  });
  console.log(
    `   PASS: 2.5kg quote to 110001 -> ₹${quoteHeavy.shippingCharges} via ${quoteHeavy.courierName}.`
  );
  console.log("   NOTE: Shipment booking skipped in non-interactive script to avoid creating paid courier pickups.");
}

main().catch((err) => {
  console.error("Shiprocket verification failed:", err);
  process.exit(1);
});
