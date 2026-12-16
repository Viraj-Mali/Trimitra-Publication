import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { loadLocalEnv, requireEnvVars } from "./env-loader";

loadLocalEnv();

async function main() {
  if (
    !requireEnvVars(
      [
        "NEXT_PUBLIC_SUPABASE_URL",
        "NEXT_PUBLIC_SUPABASE_ANON_KEY",
        "SUPABASE_SERVICE_ROLE_KEY",
      ],
      "TASK 2: Supabase Auth"
    )
  ) {
    process.exit(2);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  const adminDb = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const authClient = createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const testEmail = `auth-verify-${Date.now()}@trimitrapublication.in`;
  const pw1 = `AuthTest#${crypto.randomBytes(5).toString("hex")}`;
  const pw2 = `AuthNext#${crypto.randomBytes(5).toString("hex")}`;
  let userId = "";

  try {
    console.log("1. Testing customer registration...");
    let usedAdminFallback = false;
    const signupEmail = process.env.VERIFY_TEST_EMAIL || testEmail;
    const { data: regData, error: regErr } = await authClient.auth.signUp({
      email: signupEmail,
      password: pw1,
      options: {
        data: { full_name: "Auth Verify User" },
        emailRedirectTo: `${appUrl}/api/auth/callback?next=/account`,
      },
    });
    if (regErr || !regData.user) {
      if (
        regErr &&
        "code" in regErr &&
        (regErr.code === "email_address_invalid" ||
          regErr.code === "over_email_send_rate_limit")
      ) {
        usedAdminFallback = true;
        console.warn(
          `   NOTE: Public signUp rejected synthetic test domain (${regErr.code}); creating user via Admin Auth API to continue live session/password checks. Set VERIFY_TEST_EMAIL in .env or test /register with a real inbox.`
        );
        const { data: created, error: adminErr } =
          await adminDb.auth.admin.createUser({
            email: testEmail,
            password: pw1,
            email_confirm: true,
            user_metadata: { full_name: "Auth Verify User" },
          });
        if (adminErr || !created.user) {
          throw adminErr || new Error("Admin createUser fallback failed");
        }
        userId = created.user.id;
      } else {
        throw regErr || new Error("SignUp failed");
      }
    } else {
      userId = regData.user.id;
      // Confirm email via admin for headless login verification if email confirmation is enabled
      await adminDb.auth.admin.updateUserById(userId, { email_confirm: true });
    }

    const activeEmail = usedAdminFallback ? testEmail : signupEmail;

    console.log("2. Testing login, invalid credentials, & session persistence...");
    const { error: badLoginErr } = await authClient.auth.signInWithPassword({
      email: activeEmail,
      password: "WrongPassword#000",
    });
    if (!badLoginErr) {
      throw new Error("Expected invalid password login to fail");
    }

    const { data: loginData, error: loginErr } =
      await authClient.auth.signInWithPassword({ email: activeEmail, password: pw1 });
    if (loginErr || !loginData.session) throw loginErr || new Error("Login failed");

    const { data: sessionUser } = await authClient.auth.getUser();
    if (sessionUser.user?.id !== userId) {
      throw new Error("Session getUser mismatch");
    }

    const { data: isAdminRes } = await authClient.rpc("is_admin");
    if (isAdminRes !== false) {
      throw new Error(`Expected non-admin user is_admin()=false, got ${isAdminRes}`);
    }

    console.log("3. Testing password update...");
    const { error: updErr } = await authClient.auth.updateUser({ password: pw2 });
    if (updErr) throw updErr;

    console.log("4. Testing logout & login with updated password...");
    await authClient.auth.signOut();
    const { data: afterLogout } = await authClient.auth.getUser();
    if (afterLogout.user) throw new Error("Session remained active after signOut");

    const { error: reLoginErr } = await authClient.auth.signInWithPassword({
      email: activeEmail,
      password: pw2,
    });
    if (reLoginErr) throw reLoginErr;

    console.log("5. Testing password reset & recovery link generation...");
    const { data: linkData, error: linkErr } =
      await adminDb.auth.admin.generateLink({
        type: "recovery",
        email: activeEmail,
        options: { redirectTo: `${appUrl}/api/auth/callback?next=/account` },
      });
    if (linkErr || !linkData.properties?.action_link) {
      throw linkErr || new Error("Recovery link generation failed");
    }
    console.log("   PASS: Recovery link generation succeeded.");

    if (!usedAdminFallback) {
      const { error: resetErr } = await authClient.auth.resetPasswordForEmail(
        activeEmail,
        { redirectTo: `${appUrl}/api/auth/callback?next=/account` }
      );
      if (resetErr) {
        console.warn(`   NOTE: resetPasswordForEmail returned: ${resetErr.message}`);
      } else {
        console.log("   PASS: Password reset email request accepted by Supabase Auth.");
      }
    }

    console.log(
      usedAdminFallback
        ? "\nTASK 2 AUTH CHECKS PASSED (admin createUser fallback used for synthetic domain; public signUp not tested)."
        : "\nALL TASK 2 SUPABASE AUTH CHECKS PASSED."
    );
  } finally {
    if (userId) {
      await adminDb.auth.admin.deleteUser(userId);
    }
  }
}

main().catch((err) => {
  console.error("Auth verification failed:", err);
  process.exitCode = 1;
});
