import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth/session";
import { verifySameOrigin } from "@/lib/security/csrf";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { addressSchema } from "@/lib/validations/schemas";

export async function GET() {
  const session = await getAuthSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("addresses")
    .select("*")
    .eq("user_id", session.userId)
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: "Failed to load addresses" }, { status: 500 });
  }

  return NextResponse.json({ addresses: data ?? [] });
}

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }
  const session = await getAuthSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = addressSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid address details" },
      { status: 400 }
    );
  }

  const supabase = await createServerSupabaseClient();

  if (parsed.data.is_default) {
    await supabase
      .from("addresses")
      .update({ is_default: false })
      .eq("user_id", session.userId);
  }

  const { data, error } = await supabase
    .from("addresses")
    .insert({
      user_id: session.userId,
      full_name: sanitizePlainText(parsed.data.full_name, 100),
      phone: parsed.data.phone,
      email: parsed.data.email.toLowerCase(),
      address_line1: sanitizePlainText(parsed.data.address_line1, 250),
      address_line2: parsed.data.address_line2
        ? sanitizePlainText(parsed.data.address_line2, 200)
        : null,
      city: sanitizePlainText(parsed.data.city, 100),
      state: sanitizePlainText(parsed.data.state, 100),
      pin_code: parsed.data.pin_code,
      is_default: Boolean(parsed.data.is_default),
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: "Failed to save address" }, { status: 500 });
  }

  return NextResponse.json({ address: data }, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }
  const session = await getAuthSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const id = new URL(request.url).searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Address id required" }, { status: 400 });
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase
    .from("addresses")
    .delete()
    .eq("id", id)
    .eq("user_id", session.userId);

  if (error) {
    return NextResponse.json({ error: "Failed to delete address" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
