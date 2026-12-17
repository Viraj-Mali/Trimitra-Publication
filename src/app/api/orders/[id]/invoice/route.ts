import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthSession } from "@/lib/auth/session";
import { getSiteSettings } from "@/lib/data/storefront";
import { isSupabaseAdminConfigured } from "@/lib/env";
import { generateOrderInvoicePdf } from "@/lib/invoice";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { Order } from "@/types/database";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAuthSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Server configuration missing" }, { status: 503 });
  }

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "Invalid order ID" }, { status: 400 });
  }
  const admin = createAdminSupabaseClient();

  const { data: order, error } = await admin
    .from("orders")
    .select("*, order_items(*)")
    .eq("id", id)
    .maybeSingle();

  if (error || !order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  // Enforce Broken Object-Level Authorization (BOLA) check
  if (order.user_id !== session.userId && !session.isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Only allow customers to generate invoices for paid orders
  if (!session.isAdmin && order.payment_status !== "paid") {
    return NextResponse.json(
      { error: "Invoice is only available for paid orders." },
      { status: 403 }
    );
  }

  const settings = await getSiteSettings();
  const pdfBytes = await generateOrderInvoicePdf(order as Order, settings);

  return new NextResponse(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="Invoice-${order.order_number}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
