import { NextRequest, NextResponse } from "next/server";
import { isSupabaseAdminConfigured } from "@/lib/env";
import { verifySameOrigin } from "@/lib/security/csrf";
import { checkDistributedRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { contactSchema } from "@/lib/validations/schemas";

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }

  const rl = await checkDistributedRateLimit(`contact:${getClientIp(request)}`, 5, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many messages sent. Please try again in a minute." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = contactSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid contact form input" },
      { status: 400 }
    );
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: "Contact database is not configured yet. Please email or WhatsApp us directly." },
      { status: 503 }
    );
  }

  const admin = createAdminSupabaseClient();
  const { error } = await admin.from("contact_inquiries").insert({
    name: sanitizePlainText(parsed.data.name, 100),
    email: parsed.data.email.toLowerCase(),
    phone: parsed.data.phone || null,
    subject: sanitizePlainText(parsed.data.subject, 160),
    message: sanitizePlainText(parsed.data.message, 2500),
    status: "new",
  });

  if (error) {
    return NextResponse.json(
      { error: "Could not save your inquiry. Please try again." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true }, { status: 201 });
}
