import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { loadLocalEnv, requireEnvVars } from "./env-loader";

loadLocalEnv();

const REQUIRED_TABLES = [
  "users",
  "admins",
  "categories",
  "books",
  "book_images",
  "inventory",
  "combos",
  "combo_items",
  "addresses",
  "wishlists",
  "reviews",
  "coupons",
  "orders",
  "order_items",
  "order_status_history",
  "payments",
  "shipments",
  "return_requests",
  "contact_inquiries",
  "site_settings",
  "webhook_events",
  "rate_limits",
  "email_logs",
];

async function main() {
  if (
    !requireEnvVars(
      [
        "NEXT_PUBLIC_SUPABASE_URL",
        "NEXT_PUBLIC_SUPABASE_ANON_KEY",
        "SUPABASE_SERVICE_ROLE_KEY",
      ],
      "TASK 1: Supabase Live DB"
    )
  ) {
    process.exit(2);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

  const adminDb = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const tag = `verify-${Date.now()}`;
  let custAId = "";
  let custBId = "";
  let adminId = "";
  let testBookId = "";
  let order1Id = "";
  let order2Id = "";

  try {
    console.log("1. Verifying all required tables exist...");
    for (const table of REQUIRED_TABLES) {
      const { error } = await adminDb.from(table).select("*").limit(1);
      if (error) {
        throw new Error(`Table check failed for "${table}": ${error.message}`);
      }
    }
    console.log(`   PASS: All ${REQUIRED_TABLES.length} tables reachable.`);

    console.log("2. Verifying storage buckets (book-covers, sample-pdfs)...");
    const { data: buckets, error: bucketErr } = await adminDb.storage.listBuckets();
    if (bucketErr) throw bucketErr;
    const bucketNames = new Set((buckets ?? []).map((b) => b.name));
    if (!bucketNames.has("book-covers") || !bucketNames.has("sample-pdfs")) {
      throw new Error("Missing required storage buckets book-covers or sample-pdfs.");
    }
    console.log("   PASS: Both storage buckets exist.");

    console.log("3. Creating isolated test users (Customer A, Customer B, Admin)...");
    const pw = `Verify#${crypto.randomBytes(6).toString("hex")}`;
    const emailA = `${tag}-a@example.com`;
    const emailB = `${tag}-b@example.com`;
    const emailAdmin = `${tag}-admin@example.com`;

    const resA = await adminDb.auth.admin.createUser({
      email: emailA,
      password: pw,
      email_confirm: true,
      user_metadata: { full_name: "Test Customer A" },
    });
    if (resA.error || !resA.data.user) throw resA.error;
    custAId = resA.data.user.id;

    const resB = await adminDb.auth.admin.createUser({
      email: emailB,
      password: pw,
      email_confirm: true,
      user_metadata: { full_name: "Test Customer B" },
    });
    if (resB.error || !resB.data.user) throw resB.error;
    custBId = resB.data.user.id;

    const resAdm = await adminDb.auth.admin.createUser({
      email: emailAdmin,
      password: pw,
      email_confirm: true,
      user_metadata: { full_name: "Test Verify Admin" },
    });
    if (resAdm.error || !resAdm.data.user) throw resAdm.error;
    adminId = resAdm.data.user.id;

    await adminDb.from("admins").insert({
      id: adminId,
      full_name: "Test Verify Admin",
      email: emailAdmin,
      role: "super_admin",
      is_active: true,
    });

    const clientA = createClient(url, anonKey);
    const clientB = createClient(url, anonKey);
    const clientAdmin = createClient(url, anonKey);

    await clientA.auth.signInWithPassword({ email: emailA, password: pw });
    await clientB.auth.signInWithPassword({ email: emailB, password: pw });
    await clientAdmin.auth.signInWithPassword({ email: emailAdmin, password: pw });

    console.log("4. Verifying RLS customer-to-customer isolation & admin RBAC...");
    const { data: addrB, error: addrErr } = await clientB
      .from("addresses")
      .insert({
        user_id: custBId,
        full_name: "Customer B",
        phone: "9876543211",
        email: emailB,
        address_line1: "100 Secret Street",
        city: "Pune",
        state: "Maharashtra",
        pin_code: "411001",
      })
      .select("id")
      .single();
    if (addrErr || !addrB) throw addrErr;

    const { data: crossRead } = await clientA
      .from("addresses")
      .select("*")
      .eq("id", addrB.id);
    if ((crossRead ?? []).length > 0) {
      throw new Error("RLS FAILURE: Customer A could read Customer B address!");
    }

    const { error: bookWriteByCustomer } = await clientA.from("books").insert({
      title: "Unauthorized Book",
      slug: `${tag}-unauth`,
      description: "Should fail RLS",
      mrp: 100,
      selling_price: 90,
      weight_grams: 200,
    });
    if (!bookWriteByCustomer) {
      throw new Error("RLS FAILURE: Customer A was able to insert into books!");
    }
    console.log("   PASS: Customer isolation and non-admin write blocks enforced.");

    console.log("5. Verifying atomic stock reservation & concurrency on last 1 copy...");
    const { data: createdBook, error: bkErr } = await clientAdmin
      .from("books")
      .insert({
        title: `Verify Book ${tag}`,
        slug: `verify-book-${tag}`,
        author_name: "Verify Author",
        description: "Temporary book for concurrency verification",
        language: "English",
        page_count: 100,
        mrp: 500,
        selling_price: 450,
        weight_grams: 400,
        is_active: true,
      })
      .select("id")
      .single();
    if (bkErr || !createdBook) throw bkErr;
    testBookId = createdBook.id;

    await adminDb.from("inventory").insert({
      book_id: testBookId,
      available_stock: 1,
      reserved_stock: 0,
      low_stock_threshold: 1,
    });

    const makePendingOrder = async (userId: string) => {
      const { data: ord, error: oErr } = await adminDb
        .from("orders")
        .insert({
          user_id: userId,
          status: "new_order",
          payment_status: "pending",
          subtotal: 450,
          shipping_charges: 50,
          total_amount: 500,
          shipping_address_snapshot: {
            full_name: "Verify User",
            phone: "9876543210",
            email: emailA,
            address_line1: "Pune",
            city: "Pune",
            state: "Maharashtra",
            pin_code: "411001",
          },
        })
        .select("id")
        .single();
      if (oErr || !ord) throw oErr;
      await adminDb.from("order_items").insert({
        order_id: ord.id,
        book_id: testBookId,
        title_snapshot: "Verify Book",
        unit_price: 450,
        quantity: 1,
        weight_grams_snapshot: 400,
        line_total: 450,
      });
      return ord.id;
    };

    order1Id = await makePendingOrder(custAId);
    order2Id = await makePendingOrder(custBId);

    const [res1, res2] = await Promise.all([
      adminDb.rpc("reserve_stock_for_order", { p_order_id: order1Id, p_ttl_minutes: 15 }),
      adminDb.rpc("reserve_stock_for_order", { p_order_id: order2Id, p_ttl_minutes: 15 }),
    ]);

    const okCount = [res1, res2].filter((r) => !r.error).length;
    if (okCount !== 1) {
      throw new Error(`Concurrency check failed: expected exactly 1 reservation, got ${okCount}`);
    }
    const winnerId = !res1.error ? order1Id : order2Id;

    await adminDb.from("payments").insert({
      order_id: winnerId,
      gateway: "razorpay",
      razorpay_order_id: `order_${tag}`,
      amount: 500,
      currency: "INR",
      status: "pending",
    });

    const { error: finErr } = await adminDb.rpc("finalize_paid_order", {
      p_order_id: winnerId,
      p_razorpay_order_id: `order_${tag}`,
      p_razorpay_payment_id: `pay_${tag}`,
      p_razorpay_signature: "sig_verify",
      p_method: "upi",
    });
    if (finErr) throw finErr;

    const { data: invAfter } = await adminDb
      .from("inventory")
      .select("available_stock, reserved_stock")
      .eq("book_id", testBookId)
      .single();

    if (invAfter?.available_stock !== 0 || invAfter?.reserved_stock !== 0) {
      throw new Error(`Unexpected inventory state: ${JSON.stringify(invAfter)}`);
    }
    console.log("   PASS: Concurrent reservation + atomic finalize_paid_order verified.");

    console.log("6. Verifying distributed check_rate_limit RPC...");
    const rlKey = `verify-rl-${tag}`;
    const rl1 = await adminDb.rpc("check_rate_limit", { p_key: rlKey, p_limit: 1, p_window_ms: 10000 });
    const rl2 = await adminDb.rpc("check_rate_limit", { p_key: rlKey, p_limit: 1, p_window_ms: 10000 });
    if (rl1.data?.allowed !== true || rl2.data?.allowed !== false) {
      throw new Error("check_rate_limit RPC failed enforcement check.");
    }
    await adminDb.from("rate_limits").delete().eq("key", rlKey);
    console.log("   PASS: Distributed rate limit RPC verified.");

    console.log("\nALL TASK 1 LIVE SUPABASE CHECKS PASSED.");
  } finally {
    if (order1Id) await adminDb.from("orders").delete().eq("id", order1Id);
    if (order2Id) await adminDb.from("orders").delete().eq("id", order2Id);
    if (testBookId) await adminDb.from("books").delete().eq("id", testBookId);
    if (adminId) await adminDb.from("admins").delete().eq("id", adminId);
    if (custAId) await adminDb.auth.admin.deleteUser(custAId);
    if (custBId) await adminDb.auth.admin.deleteUser(custBId);
    if (adminId) await adminDb.auth.admin.deleteUser(adminId);
  }
}

main().catch((err) => {
  console.error("Verification failed:", err);
  process.exit(1);
});
