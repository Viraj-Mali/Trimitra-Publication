/**
 * Strips HTML tags and control characters from plain-text inputs (names, reviews, addresses)
 * so stored text cannot inject markup when rendered or exported to PDFs/emails.
 */
export function sanitizePlainText(input: string, maxLength = 2000): string {
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/<[^>]*>/g, "")
    .trim()
    .slice(0, maxLength);
}

/**
 * Validates that a URL is an http(s) URL or a safe relative path
 * (blocks javascript:, data:, vbscript:, backslashes, control chars, and // protocol-relative URLs).
 */
export function isSafeHttpOrRelativeUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  if (/[\u0000-\u001F\u007F\\]/.test(url)) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/")) {
    return !trimmed.startsWith("//");
  }
  return isSafeHttpUrl(trimmed);
}

/**
 * Validates that a URL is strictly an http:// or https:// URL.
 */
export function isSafeHttpUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  if (/[\u0000-\u001F\u007F\\]/.test(url)) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function sanitizeStorageFilename(filename: string): string {
  const base = filename
    .replace(/[/\\]/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 120);
  return base || `file-${Date.now()}`;
}
