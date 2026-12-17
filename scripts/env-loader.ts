import fs from "node:fs";
import path from "node:path";

export function loadLocalEnv(options?: { staging?: boolean }) {
  if (typeof process.loadEnvFile !== "function") return;
  const useStaging =
    options?.staging ||
    process.env.STAGING_ENV === "1" ||
    process.argv.includes("--staging");
  const files = useStaging
    ? [".env.staging", ".env.staging.local"]
    : [".env", ".env.local"];
  for (const filename of files) {
    const filePath = path.resolve(process.cwd(), filename);
    if (fs.existsSync(filePath)) {
      process.loadEnvFile(filePath);
    }
  }
}

export function requireEnvVars(names: string[], taskLabel: string): boolean {
  const missing = names.filter((n) => !process.env[n]?.trim());
  if (missing.length > 0) {
    console.error(
      `[NOT VERIFIED - ${taskLabel}] Missing required environment variables: ${missing.join(", ")}`
    );
    console.error(
      "Create .env / .env.local from .env.example and supply sandbox/test credentials first."
    );
    return false;
  }
  return true;
}
