import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthSession } from "@/lib/auth/session";
import { isSupabaseAdminConfigured } from "@/lib/env";
import { verifySameOrigin } from "@/lib/security/csrf";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const rtoInspectionSchema = z.object({
  order_id: z.string().uuid(),
  stage: z.enum([
    "physically_received",
    "inspected",
    "approved_for_resale",
    "rejected_damaged",
  ]),
  inspector_notes: z.string().trim().max(500).optional(),
});

export async function PATCH(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }
  const session = await getAuthSession();
  if (!session?.isAdmin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = rtoInspectionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid inspection payload" }, { status: 400 });
  }

  const admin = createAdminSupabaseClient();
  const { data: inspection } = await admin
    .from("rto_inspections")
    .select("*")
    .eq("order_id", parsed.data.order_id)
    .maybeSingle();

  if (!inspection) {
    return NextResponse.json(
      { error: "RTO inspection record not found for this order." },
      { status: 404 }
    );
  }

  if (
    inspection.stage === "inventory_restored" ||
    inspection.stage === "rejected_damaged"
  ) {
    return NextResponse.json(
      { error: `RTO inspection is already finalized (${inspection.stage}).` },
      { status: 409 }
    );
  }

  const notes = parsed.data.inspector_notes
    ? sanitizePlainText(parsed.data.inspector_notes, 500)
    : inspection.inspector_notes;

  if (parsed.data.stage === "approved_for_resale") {
    if (inspection.stock_restored) {
      return NextResponse.json(
        { error: "Inventory has already been restored for this RTO order." },
        { status: 409 }
      );
    }

    // Atomically claim stock_restored=false -> true before calling restore_stock_for_order
    const { data: claimed, error: claimErr } = await admin
      .from("rto_inspections")
      .update({
        stage: "inventory_restored",
        stock_restored: true,
        inspector_notes: notes,
        inspected_by: session.userId,
      })
      .eq("id", inspection.id)
      .eq("stock_restored", false)
      .select("id")
      .maybeSingle();

    if (claimErr || !claimed) {
      return NextResponse.json(
        { error: "Inventory restoration already completed or conflicted." },
        { status: 409 }
      );
    }

    await admin.rpc("restore_stock_for_order", {
      p_order_id: parsed.data.order_id,
    });

    await admin.from("order_status_history").insert({
      order_id: parsed.data.order_id,
      status: "returned",
      note: "Returned package physically received, inspected, approved for resale, and stock restored.",
      changed_by: session.userId,
    });

    return NextResponse.json({
      ok: true,
      stage: "inventory_restored",
      stock_restored: true,
    });
  }

  const { error: updErr } = await admin
    .from("rto_inspections")
    .update({
      stage: parsed.data.stage,
      inspector_notes: notes,
      inspected_by: session.userId,
    })
    .eq("id", inspection.id);

  if (updErr) {
    return NextResponse.json({ error: updErr.message }, { status: 400 });
  }

  return NextResponse.json({
    ok: true,
    stage: parsed.data.stage,
    stock_restored: false,
  });
}
