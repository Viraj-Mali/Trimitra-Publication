import { isSupabaseConfigured } from "@/lib/env";
import { createPublicSupabaseClient } from "@/lib/supabase/public";
import type {
  Book,
  Category,
  Combo,
  Review,
  SiteSettings,
} from "@/types/database";

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  brand_name: "Trimitra Publication",
  tagline: "New NCISM Syllabus BAMS 1st Year Navigator Series (Marathi Medium)",
  author_name: "Trimitra Editorial & BAMS Author Team",
  author_qualifications: "BAMS Scholars & Ayurvedic Educators",
  author_bio:
    "Dedicated to crafting clear, exam-oriented, and clinically grounded Ayurvedic medical textbooks in Marathi and multilingual editions under the new NCISM BAMS syllabus for students and practitioners across India.",
  support_email: "trimitrapublication@gmail.com",
  whatsapp_number: "919665269059",
  support_phone: "+91 96652 69059 / +91 91300 50847",
  address:
    "2nd Floor, Society Complex, Talegaon Dighe, Sangamner, Ahilyanagar, Maharashtra - 422611",
  gst_rate_percent: 0,
  flat_shipping_fee: 50,
  free_shipping_threshold: 999,
  low_stock_threshold: 5,
};

export interface YearSubjectLink {
  name: string;
  slug: string;
}

export const BAMS_SUBJECTS_BY_YEAR: {
  firstYear: YearSubjectLink[];
  secondYear: YearSubjectLink[];
} = {
  firstYear: [
    { name: "Samhita Adhyayan", slug: "samhita" },
    { name: "Sanskrit", slug: "sanskrit" },
    { name: "Padartha Vigyan", slug: "padartha-vigyan" },
    { name: "Rachana Sharir", slug: "rachana-sharir" },
    { name: "Kriya Sharir", slug: "kriya-sharir" },
  ],
  secondYear: [
    { name: "Roga Nidana Evam Vikriti Vigyan", slug: "roga-nidana" },
    { name: "Rasashastra Evam Bhaishajya Kalpana", slug: "rasashastra" },
    { name: "Dravyaguna Vigyan", slug: "dravyaguna" },
    { name: "Agada Tantra Evam Vidhi Vaidyaka", slug: "agada-tantra" },
    { name: "Swasthavritta Evam Yoga", slug: "swasthavritta" },
    { name: "Samhita Adhyayan", slug: "samhita" },
  ],
};

export const DEFAULT_BAMS_CATEGORIES: Category[] = [
  { id: "samhita", name: "Samhita Adhyayan", slug: "samhita", description: "Classical Ayurvedic texts and Samhita Adhyayan studies.", display_order: 1, is_active: true, created_at: "" },
  { id: "sanskrit", name: "Sanskrit", slug: "sanskrit", description: "Ayurvedic Sanskrit grammar, Sandhi, Samasa, and Samhita comprehension.", display_order: 2, is_active: true, created_at: "" },
  { id: "padartha-vigyan", name: "Padartha Vigyan", slug: "padartha-vigyan", description: "Ayurvedic philosophy, Darshana, and NCISM BAMS 1st Year Padartha Vigyan.", display_order: 3, is_active: true, created_at: "" },
  { id: "rachana-sharir", name: "Rachana Sharir", slug: "rachana-sharir", description: "Ayurvedic human anatomy and Marma Sharir.", display_order: 4, is_active: true, created_at: "" },
  { id: "kriya-sharir", name: "Kriya Sharir", slug: "kriya-sharir", description: "Ayurvedic physiology and Dosha-Dhatu-Mala vigyan.", display_order: 5, is_active: true, created_at: "" },
  { id: "roga-nidana", name: "Roga Nidana Evam Vikriti Vigyan", slug: "roga-nidana", description: "Ayurvedic pathology and diagnostic principles.", display_order: 6, is_active: true, created_at: "" },
  { id: "rasashastra", name: "Rasashastra Evam Bhaishajya Kalpana", slug: "rasashastra", description: "Ayurvedic pharmaceutics and Bhaishajya Kalpana.", display_order: 7, is_active: true, created_at: "" },
  { id: "dravyaguna", name: "Dravyaguna Vigyan", slug: "dravyaguna", description: "Medicinal plants and Ayurvedic pharmacology.", display_order: 8, is_active: true, created_at: "" },
  { id: "agada-tantra", name: "Agada Tantra Evam Vidhi Vaidyaka", slug: "agada-tantra", description: "Ayurvedic toxicology and forensic medicine.", display_order: 9, is_active: true, created_at: "" },
  { id: "swasthavritta", name: "Swasthavritta Evam Yoga", slug: "swasthavritta", description: "Preventive medicine, social health, and Yoga.", display_order: 10, is_active: true, created_at: "" },
];

export async function getSiteSettings(): Promise<SiteSettings> {
  if (!isSupabaseConfigured()) return DEFAULT_SITE_SETTINGS;
  try {
    const supabase = createPublicSupabaseClient();
    const { data } = await supabase
      .from("site_settings")
      .select("value")
      .eq("key", "storefront")
      .maybeSingle();

    if (!data?.value || typeof data.value !== "object") {
      return DEFAULT_SITE_SETTINGS;
    }

    return {
      ...DEFAULT_SITE_SETTINGS,
      ...(data.value as Partial<SiteSettings>),
    };
  } catch {
    return DEFAULT_SITE_SETTINGS;
  }
}

export async function getActiveCategories(): Promise<Category[]> {
  if (!isSupabaseConfigured()) return DEFAULT_BAMS_CATEGORIES;
  try {
    const supabase = createPublicSupabaseClient();
    const { data, error } = await supabase
      .from("categories")
      .select("*")
      .eq("is_active", true)
      .order("display_order", { ascending: true });

    if (error || !data || data.length === 0) {
      return DEFAULT_BAMS_CATEGORIES;
    }
    return data as Category[];
  } catch {
    return DEFAULT_BAMS_CATEGORIES;
  }
}

export interface BookFilterOptions {
  query?: string;
  categorySlug?: string;
  language?: string;
  featuredOnly?: boolean;
  sort?: "newest" | "price_asc" | "price_desc";
  limit?: number;
  page?: number;
  pageSize?: number;
}

export interface PaginatedBooksResult {
  books: Book[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export async function getBooksPaginated(
  filters: BookFilterOptions = {}
): Promise<PaginatedBooksResult> {
  const pageSize = Math.max(1, Math.min(48, filters.pageSize ?? 12));
  const page = Math.max(1, filters.page ?? 1);
  const empty: PaginatedBooksResult = {
    books: [],
    total: 0,
    page,
    pageSize,
    totalPages: 1,
  };

  if (!isSupabaseConfigured()) return empty;

  try {
    const supabase = createPublicSupabaseClient();
    let req = supabase
      .from("books")
      .select(
        `
        *,
        category:categories(*),
        book_images(*),
        inventory(*)
      `,
        { count: "exact" }
      )
      .eq("is_active", true);

    if (filters.featuredOnly) {
      req = req.eq("is_featured", true);
    }

    if (filters.language && filters.language !== "all") {
      req = req.ilike("language", `%${filters.language}%`);
    }

    if (filters.categorySlug && filters.categorySlug !== "all") {
      const { data: cat } = await supabase
        .from("categories")
        .select("id")
        .eq("slug", filters.categorySlug)
        .maybeSingle();
      if (cat?.id) {
        req = req.eq("category_id", cat.id);
      } else {
        return empty;
      }
    }

    if (filters.query?.trim()) {
      const q = filters.query.trim().replace(/[%_,()]/g, "");
      if (q) {
        req = req.or(
          `title.ilike.%${q}%,author_name.ilike.%${q}%,description.ilike.%${q}%,isbn.ilike.%${q}%`
        );
      }
    }

    if (filters.sort === "price_asc") {
      req = req.order("selling_price", { ascending: true });
    } else if (filters.sort === "price_desc") {
      req = req.order("selling_price", { ascending: false });
    } else {
      req = req.order("created_at", { ascending: false });
    }

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    req = req.range(from, to);

    const { data, count, error } = await req;
    if (error || !data) return empty;
    const total = count ?? data.length;
    return {
      books: data as Book[],
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  } catch {
    return empty;
  }
}

export async function getBooks(filters: BookFilterOptions = {}): Promise<Book[]> {
  const res = await getBooksPaginated({
    ...filters,
    page: 1,
    pageSize: filters.limit ?? 12,
  });
  return res.books;
}

export async function getBookBySlug(slug: string): Promise<Book | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const supabase = createPublicSupabaseClient();
    const { data, error } = await supabase
      .from("books")
      .select(
        `
        *,
        category:categories(*),
        book_images(*),
        inventory(*)
      `
      )
      .eq("slug", slug)
      .eq("is_active", true)
      .maybeSingle();

    if (error || !data) return null;
    return data as Book;
  } catch {
    return null;
  }
}

export async function getBookReviews(bookId: string): Promise<Review[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const supabase = createPublicSupabaseClient();
    const { data, error } = await supabase
      .from("reviews")
      .select("*, user:users(full_name)")
      .eq("book_id", bookId)
      .eq("is_approved", true)
      .order("created_at", { ascending: false });

    if (error || !data) return [];
    return data as Review[];
  } catch {
    return [];
  }
}

export async function getActiveCombos(): Promise<Combo[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const supabase = createPublicSupabaseClient();
    const { data, error } = await supabase
      .from("combos")
      .select(
        `
        *,
        combo_items(
          combo_id,
          book_id,
          quantity,
          book:books(*, book_images(*), inventory(*))
        )
      `
      )
      .eq("is_active", true)
      .order("created_at", { ascending: false });

    if (error || !data) return [];
    return data as Combo[];
  } catch {
    return [];
  }
}
