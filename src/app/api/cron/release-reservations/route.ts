import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { isSupabaseAdminConfigured } from "@/lib/env";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { logEvent } from "@/lib/utils/logger";

function verifyBearerSecret(authHeader: string | null, secret: string): boolean {
  if (!authHeader || !secret) return false;
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(authHeader, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET || "";
  if (!cronSecret) {
    return NextResponse.json(
      { error: "CRON_SECRET is not configured" },
      { status: 503 }
    );
  }

  if (!verifyBearerSecret(request.headers.get("authorization"), cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const admin = createAdminSupabaseClient();
  const { data, error } = await admin.rpc("release_expired_reservations");

  if (error) {
    logEvent("error", "cron.release_reservations_failed", {
      error: error.message,
    });
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  logEvent("info", "cron.release_reservations_ok", {
    releasedCount: Number(data ?? 0),
  });
  return NextResponse.json({ ok: true, released: Number(data ?? 0) });
}
