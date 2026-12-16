import fs from "node:fs";
import path from "node:path";

export function loadLocalEnv() {
  if (typeof process.loadEnvFile !== "function") return;
  for (const filename of [".env", ".env.local"]) {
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
