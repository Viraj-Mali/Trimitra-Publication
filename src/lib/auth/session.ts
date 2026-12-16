import { redirect } from "next/navigation";
import { isSupabaseAdminConfigured, isSupabaseConfigured } from "@/lib/env";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export interface AuthSessionContext {
  userId: string;
  email: string;
  isAdmin: boolean;
  adminRole: string | null;
}

/**
 * Safely retrieves the authenticated Supabase user + verified admin status from `admins` table.
 * Returns null when unauthenticated or Supabase is not configured.
 */
export async function getAuthSession(): Promise<AuthSessionContext | null> {
  if (!isSupabaseConfigured()) return null;

  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user || !user.email) {
      return null;
    }

    let isAdmin = false;
    let adminRole: string | null = null;

    // Check admins table using admin client when available, falling back to RLS-scoped user read
    if (isSupabaseAdminConfigured()) {
      const adminClient = createAdminSupabaseClient();
      const { data: adminRow } = await adminClient
        .from("admins")
        .select("role, is_active")
        .eq("id", user.id)
        .eq("is_active", true)
        .maybeSingle();

      if (adminRow) {
        isAdmin = true;
        adminRole = adminRow.role;
      }
    } else {
      const { data: adminRow } = await supabase
        .from("admins")
        .select("role, is_active")
        .eq("id", user.id)
        .eq("is_active", true)
        .maybeSingle();

      if (adminRow) {
        isAdmin = true;
        adminRole = adminRow.role;
      }
    }

    return {
      userId: user.id,
      email: user.email,
      isAdmin,
      adminRole,
    };
  } catch {
    return null;
  }
}

export async function requireCustomerSession(redirectTo = "/account") {
  const session = await getAuthSession();
  if (!session) {
    redirect(`/login?redirect=${encodeURIComponent(redirectTo)}`);
  }
  return session;
}

export async function requireAdminSession() {
  const session = await getAuthSession();
  if (!session) {
    redirect("/login?redirect=/admin");
  }
  if (!session.isAdmin) {
    redirect("/?error=unauthorized");
  }
  return session;
}
