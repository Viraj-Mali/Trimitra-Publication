import type { MetadataRoute } from "next";
import { getBooks } from "@/lib/data/storefront";
import { publicEnv } from "@/lib/env";

const STATIC_PATHS = [
  "",
  "/books",
  "/combos",
  "/about-author",
  "/contact",
  "/faq",
  "/track-order",
  "/legal/privacy-policy",
  "/legal/terms-and-conditions",
  "/legal/shipping-policy",
  "/legal/payment-policy",
  "/legal/cancellation-policy",
  "/legal/return-refund-policy",
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = publicEnv.appUrl.replace(/\/+$/, "");
  const books = await getBooks({ limit: 500 });

  const staticEntries: MetadataRoute.Sitemap = STATIC_PATHS.map((path) => ({
    url: `${baseUrl}${path}`,
    changeFrequency: path === "" || path === "/books" ? "daily" : "weekly",
    priority: path === "" ? 1.0 : path === "/books" || path === "/combos" ? 0.9 : 0.7,
  }));

  const bookEntries: MetadataRoute.Sitemap = books.map((book) => ({
    url: `${baseUrl}/books/${book.slug}`,
    lastModified: book.updated_at ? new Date(book.updated_at) : undefined,
    changeFrequency: "weekly",
    priority: 0.85,
  }));

  return [...staticEntries, ...bookEntries];
}
