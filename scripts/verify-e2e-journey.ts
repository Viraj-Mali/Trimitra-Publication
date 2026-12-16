import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { createRazorpayOrder } from "@/lib/razorpay";
import { loadLocalEnv, requireEnvVars } from "./env-loader";

loadLocalEnv();

async function main() {
  if (
    !requireEnvVars(
      [
        "NEXT_PUBLIC_SUPABASE_URL",
        "NEXT_PUBLIC_SUPABASE_ANON_KEY",
        "SUPABASE_SERVICE_ROLE_KEY",
        "NEXT_PUBLIC_RAZORPAY_KEY_ID",
        "RAZORPAY_KEY_SECRET",
      ],
      "TASK 6: Complete Customer & Admin Journey"
    )
  ) {
    process.exit(2);
  }

  if (!process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID!.startsWith("rzp_test_")) {
    console.error("[SAFETY BLOCK] Refusing journey test with non-test Razorpay key.");
    process.exit(1);
  }

  const adminDb = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );

  const tag = `journey-${Date.now()}`;
  const pw = `Journey#${crypto.randomBytes(5).toString("hex")}`;
  let custId = "";
  let bookId = "";
  let couponId = "";
  let orderId = "";

  try {
    console.log("1. Creating test customer & sample book + coupon...");
    const { data: usr, error: uErr } = await adminDb.auth.admin.createUser({
      email: `${tag}@example.com`,
      password: pw,
      email_confirm: true,
      user_metadata: { full_name: "Journey Student" },
    });
    if (uErr || !usr.user) throw uErr;
    custId = usr.user.id;

    const { data: book, error: bErr } = await adminDb
      .from("books")
      .insert({
        title: `Journey Samhita ${tag}`,
        slug: `journey-samhita-${tag}`,
        author_name: "Test Author",
        description: "End-to-end journey verification book",
        language: "English",
        page_count: 300,
        mrp: 600,
        selling_price: 500,
        discount_percent: 17,
        weight_grams: 450,
        is_active: true,
      })
      .select("id")
      .single();
    if (bErr || !book) throw bErr;
    bookId = book.id;

    await adminDb.from("inventory").insert({
      book_id: bookId,
      available_stock: 5,
      reserved_stock: 0,
      low_stock_threshold: 2,
    });

    const { data: coupon, error: cErr } = await adminDb
      .from("coupons")
      .insert({
        code: `JRN${Date.now().toString().slice(-5)}`,
        discount_type: "fixed",
        discount_value: 50,
        min_order_amount: 400,
        is_active: true,
      })
      .select("id")
      .single();
    if (cErr || !coupon) throw cErr;
    couponId = coupon.id;

    console.log("2. Creating order, reserving stock, and creating Razorpay test order...");
    const { data: order, error: oErr } = await adminDb
      .from("orders")
      .insert({
        user_id: custId,
        status: "new_order",
        payment_status: "pending",
        subtotal: 500,
        discount_amount: 50,
        shipping_charges: 50,
        tax_amount: 0,
        total_amount: 500,
        coupon_id: couponId,
        shipping_address_snapshot: {
          full_name: "Journey Student",
          phone: "9876543210",
          email: `${tag}@example.com`,
          address_line1: "100 University Road",
          city: "Pune",
          state: "Maharashtra",
          pin_code: "411007",
        },
      })
      .select("id, order_number, total_amount")
      .single();
    if (oErr || !order) throw oErr;
    orderId = order.id;

    await adminDb.from("order_items").insert({
      order_id: orderId,
      book_id: bookId,
      title_snapshot: `Journey Samhita ${tag}`,
      unit_price: 500,
      quantity: 1,
      weight_grams_snapshot: 450,
      line_total: 500,
    });

    const { error: resErr } = await adminDb.rpc("reserve_stock_for_order", {
      p_order_id: orderId,
      p_ttl_minutes: 15,
    });
    if (resErr) throw resErr;

    const rzpOrder = await createRazorpayOrder({
      amountInRupees: Number(order.total_amount),
      receipt: order.order_number,
    });

    await adminDb.from("payments").insert({
      order_id: orderId,
      gateway: "razorpay",
      razorpay_order_id: rzpOrder.id,
      amount: Number(order.total_amount),
      currency: "INR",
      status: "pending",
    });

    console.log("3. Finalizing payment & verifying stock deduction (5 -> 4)...");
    const fakePayId = `pay_jrn_${Date.now()}`;
    const sig = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
      .update(`${rzpOrder.id}|${fakePayId}`)
      .digest("hex");

    const { error: finErr } = await adminDb.rpc("finalize_paid_order", {
      p_order_id: orderId,
      p_razorpay_order_id: rzpOrder.id,
      p_razorpay_payment_id: fakePayId,
      p_razorpay_signature: sig,
      p_method: "upi",
    });
    if (finErr) throw finErr;

    const { data: inv } = await adminDb
      .from("inventory")
      .select("available_stock, reserved_stock")
      .eq("book_id", bookId)
      .single();
    if (inv?.available_stock !== 4 || inv?.reserved_stock !== 0) {
      throw new Error(`Stock deduction mismatch: ${JSON.stringify(inv)}`);
    }

    console.log("4. Verifying admin confirm & return stock restoration...");
    await adminDb
      .from("orders")
      .update({ status: "confirmed" })
      .eq("id", orderId);

    await adminDb.rpc("restore_stock_for_order", { p_order_id: orderId });
    const { data: invRestored } = await adminDb
      .from("inventory")
      .select("available_stock")
      .eq("book_id", bookId)
      .single();
    if (invRestored?.available_stock !== 5) {
      throw new Error(`Stock restoration mismatch: ${JSON.stringify(invRestored)}`);
    }

    console.log("\nALL TASK 6 LIVE DB + RAZORPAY SANDBOX JOURNEY CHECKS PASSED.");
  } finally {
    if (orderId) await adminDb.from("orders").delete().eq("id", orderId);
    if (couponId) await adminDb.from("coupons").delete().eq("id", couponId);
    if (bookId) await adminDb.from("books").delete().eq("id", bookId);
    if (custId) await adminDb.auth.admin.deleteUser(custId);
  }
}

main().catch((err) => {
  console.error("Journey verification failed:", err);
  process.exit(1);
});
