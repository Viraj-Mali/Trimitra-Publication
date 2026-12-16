import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth/session";
import { isSupabaseAdminConfigured } from "@/lib/env";
import { verifySameOrigin } from "@/lib/security/csrf";
import { sanitizeStorageFilename } from "@/lib/security/sanitize";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

function hasValidMagicBytes(bytes: Uint8Array, mime: string): boolean {
  if (bytes.length < 4) return false;
  if (mime === "application/pdf") {
    return (
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46
    ); // %PDF
  }
  if (mime === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mime === "image/png") {
    return (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    );
  }
  if (mime === "image/webp" && bytes.length >= 12) {
    return (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }
  return false;
}

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }

  const session = await getAuthSession();
  if (!session?.isAdmin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Storage unavailable" }, { status: 503 });
  }

  const formData = await request.formData();
  const file = formData.get("file");
  const kind = formData.get("kind");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
  }

  const isPdf = kind === "sample-pdf";
  const bucket = isPdf ? "sample-pdfs" : "book-covers";
  const maxBytes = isPdf ? 15 * 1024 * 1024 : 5 * 1024 * 1024;
  const allowedMimes = isPdf
    ? ["application/pdf"]
    : ["image/jpeg", "image/png", "image/webp"];

  if (!allowedMimes.includes(file.type)) {
    return NextResponse.json(
      { error: `Unsupported file type: ${file.type}` },
      { status: 400 }
    );
  }

  if (file.size > maxBytes) {
    return NextResponse.json(
      { error: `File exceeds ${isPdf ? "15 MB" : "5 MB"} limit.` },
      { status: 400 }
    );
  }

  const arrayBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);

  if (!hasValidMagicBytes(bytes, file.type)) {
    return NextResponse.json(
      { error: "File contents do not match the declared file type." },
      { status: 400 }
    );
  }

  const safeName = sanitizeStorageFilename(file.name);
  const path = `${Date.now()}-${safeName}`;

  const admin = createAdminSupabaseClient();
  const { error: uploadErr } = await admin.storage
    .from(bucket)
    .upload(path, bytes, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadErr) {
    return NextResponse.json({ error: uploadErr.message }, { status: 500 });
  }

  const { data: urlData } = admin.storage.from(bucket).getPublicUrl(path);
  return NextResponse.json({ url: urlData.publicUrl, path });
}
