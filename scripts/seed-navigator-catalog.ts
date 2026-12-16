import { createClient } from "@supabase/supabase-js";
import { loadLocalEnv, requireEnvVars } from "./env-loader";

loadLocalEnv();

const CATEGORIES = [
  {
    name: "Samhita",
    slug: "samhita",
    description:
      "Classical Ayurvedic texts, Samhita Adhyayan, Charaka, Sushruta, and Ashtanga Hridaya.",
    display_order: 1,
  },
  {
    name: "Rachana Sharir",
    slug: "rachana-sharir",
    description: "Ayurvedic human anatomy, Marma Sharir, and dissection guides.",
    display_order: 2,
  },
  {
    name: "Kriya Sharir",
    slug: "kriya-sharir",
    description: "Ayurvedic physiology, Dosha-Dhatu-Mala vigyan, and clinical correlations.",
    display_order: 3,
  },
  {
    name: "Padartha Vigyan",
    slug: "padartha-vigyan",
    description:
      "Ayurvedic philosophy, Darshana, Pramana, and NCISM BAMS 1st Year Padartha Vigyan.",
    display_order: 4,
  },
  {
    name: "Sanskrit",
    slug: "sanskrit",
    description:
      "Ayurvedic Sanskrit grammar, Sandhi, Samasa, and Samhita comprehension.",
    display_order: 5,
  },
];

const NAVIGATOR_BOOKS = [
  {
    slug: "padartha-vigyan-navigator",
    title: "Padartha Vigyan Navigator (पदार्थ विज्ञान)",
    categorySlug: "padartha-vigyan",
    image: "/images/books/padartha-vigyan.jpg",
    description:
      "New NCISM syllabus BAMS 1st Year Padartha Vigyan Navigator in Marathi medium. Structured exam notes, conceptual flowcharts, and high-yield Darshana & Pramana explanations.",
    page_count: 240,
    weight_grams: 380,
  },
  {
    slug: "sanskrit-navigator",
    title: "Sanskrit Navigator (संस्कृत)",
    categorySlug: "sanskrit",
    image: "/images/books/sanskrit.jpg",
    description:
      "New NCISM syllabus BAMS 1st Year Sanskrit Navigator in Marathi medium. Simplified Sanskrit grammar, Sandhi, Samasa, Subhashitani, and Samhita sloka decoding for medical students.",
    page_count: 220,
    weight_grams: 350,
  },
  {
    slug: "samhita-adhyayan-navigator",
    title: "Samhita Adhyayan Navigator (संहिता अध्ययन)",
    categorySlug: "samhita",
    image: "/images/books/samhita-adhyayan.jpg",
    description:
      "New NCISM syllabus BAMS 1st Year Samhita Adhyayan Navigator in Marathi medium. Ashtanga Hridaya Sutrasthana, Tantrayukti, and exam-oriented sloka breakdowns.",
    page_count: 250,
    weight_grams: 400,
  },
  {
    slug: "kriya-sharir-part-1-navigator",
    title: "Kriya Sharir Part 1 Navigator (क्रिया शारीर भाग - १)",
    categorySlug: "kriya-sharir",
    image: "/images/books/kriya-sharir-1.jpg",
    description:
      "New NCISM syllabus BAMS 1st Year Kriya Sharir (Part 1) Navigator in Marathi medium. Clear Dosha-Dhatu-Mala physiology, Prakruti, Agni, and clinical correlations.",
    page_count: 248,
    weight_grams: 390,
  },
  {
    slug: "kriya-sharir-part-2-navigator",
    title: "Kriya Sharir Part 2 Navigator (क्रिया शारीर भाग - २)",
    categorySlug: "kriya-sharir",
    image: "/images/books/kriya-sharir-2.jpg",
    description:
      "New NCISM syllabus BAMS 1st Year Kriya Sharir (Part 2) Navigator in Marathi medium. Systemic physiology, Rakta-Mamsadi Dhatu Sarata, Ojas, and university exam Q&A.",
    page_count: 244,
    weight_grams: 390,
  },
  {
    slug: "rachana-sharir-part-1-navigator",
    title: "Rachana Sharir Part 1 Navigator (रचना शारीर भाग - १)",
    categorySlug: "rachana-sharir",
    image: "/images/books/rachana-sharir-1.jpg",
    description:
      "New NCISM syllabus BAMS 1st Year Rachana Sharir (Part 1) Navigator in Marathi medium. Osteology, Arthrology, Garbha Sharir, and Paribhasha Sharir with clean diagrams.",
    page_count: 256,
    weight_grams: 410,
  },
  {
    slug: "rachana-sharir-part-2-navigator",
    title: "Rachana Sharir Part 2 Navigator (रचना शारीर भाग - २)",
    categorySlug: "rachana-sharir",
    image: "/images/books/rachana-sharir-2.jpg",
    description:
      "New NCISM syllabus BAMS 1st Year Rachana Sharir (Part 2) Navigator in Marathi medium. Neuroanatomy, cardiovascular & visceral Marma Sharir, Sira-Dhamani, and revision tables.",
    page_count: 260,
    weight_grams: 410,
  },
];

async function main() {
  if (
    !requireEnvVars(
      ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"],
      "Seed Trimitra Navigator Catalog"
    )
  ) {
    process.exit(2);
  }

  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );

  // 1. Update storefront settings with verified print-cover brand details
  const { error: settingsErr } = await admin.from("site_settings").upsert(
    {
      key: "storefront",
      value: {
        brand_name: "Trimitra Publication",
        tagline:
          "New NCISM Syllabus BAMS 1st Year Navigator Series (Marathi Medium)",
        author_name: "Trimitra Editorial & BAMS Author Team",
        author_qualifications: "BAMS Scholars & Ayurvedic Educators",
        author_bio:
          "Dedicated to crafting clear, exam-oriented, and clinically grounded Ayurvedic medical textbooks under the new NCISM syllabus for BAMS students, scholars, and practitioners across Maharashtra and India.",
        support_email: "trimitrapublication@gmail.com",
        whatsapp_number: "919665269059",
        support_phone: "+91 96652 69059 / +91 91300 50847",
        address:
          "2nd Floor, Society Complex, Talegaon Dighe, Sangamner, Ahilyanagar, Maharashtra - 422611",
        gst_rate_percent: 0,
        flat_shipping_fee: 50,
        free_shipping_threshold: 999,
        low_stock_threshold: 5,
      },
    },
    { onConflict: "key" }
  );
  if (settingsErr) throw settingsErr;

  // 2. Ensure BAMS categories (including Padartha Vigyan & Sanskrit) exist
  for (const cat of CATEGORIES) {
    const { error } = await admin.from("categories").upsert(
      {
        name: cat.name,
        slug: cat.slug,
        description: cat.description,
        display_order: cat.display_order,
        is_active: true,
      },
      { onConflict: "slug" }
    );
    if (error) throw error;
  }

  const { data: catRows, error: catFetchErr } = await admin
    .from("categories")
    .select("id, slug");
  if (catFetchErr || !catRows) throw catFetchErr;
  const catMap = new Map(catRows.map((c) => [c.slug, c.id]));

  // 3. Upsert the 7 BAMS 1st Year Navigator books (MRP ₹399, Offer ₹299 -> 25% off)
  const bookIds: string[] = [];

  for (const item of NAVIGATOR_BOOKS) {
    const categoryId = catMap.get(item.categorySlug) ?? null;
    const { data: book, error: bookErr } = await admin
      .from("books")
      .upsert(
        {
          title: item.title,
          slug: item.slug,
          author_name: "Trimitra Editorial & BAMS Author Team",
          description: item.description,
          category_id: categoryId,
          language: "Marathi",
          page_count: item.page_count,
          mrp: 399,
          selling_price: 299,
          discount_percent: 25,
          edition: "1st Edition (NCISM Syllabus)",
          weight_grams: item.weight_grams,
          is_featured: true,
          is_active: true,
        },
        { onConflict: "slug" }
      )
      .select("id")
      .single();

    if (bookErr || !book) throw bookErr;
    bookIds.push(book.id);

    // Replace/ensure primary book cover image
    await admin.from("book_images").delete().eq("book_id", book.id);
    const { error: imgErr } = await admin.from("book_images").insert({
      book_id: book.id,
      image_url: item.image,
      alt_text: `${item.title} cover`,
      is_primary: true,
      sort_order: 0,
    });
    if (imgErr) throw imgErr;

    // Ensure inventory exists
    const { data: existingInv } = await admin
      .from("inventory")
      .select("book_id")
      .eq("book_id", book.id)
      .maybeSingle();

    if (!existingInv) {
      const { error: invErr } = await admin.from("inventory").insert({
        book_id: book.id,
        available_stock: 50,
        reserved_stock: 0,
        low_stock_threshold: 5,
      });
      if (invErr) throw invErr;
    }
  }

  // 4. Upsert Complete 7-Book Combo (Total MRP ₹2,793 -> Combo Offer ₹1,999)
  const { data: combo, error: comboErr } = await admin
    .from("combos")
    .upsert(
      {
        title: "Complete BAMS 1st Year Navigator 7-Book Combo Set (Marathi Medium)",
        slug: "bams-1st-year-complete-7-book-combo",
        description:
          "All 7 NCISM BAMS 1st Year Navigator printed textbooks together: Padartha Vigyan, Sanskrit, Samhita Adhyayan, Kriya Sharir Part 1 & 2, and Rachana Sharir Part 1 & 2. Total MRP ₹2,793 — Combo Offer ₹1,999 (Save ₹794) + Free Shipping!",
        image_url: "/images/books/bams-first-year-combo.jpg",
        combo_price: 1999,
        is_active: true,
      },
      { onConflict: "slug" }
    )
    .select("id")
    .single();

  if (comboErr || !combo) throw comboErr;

  await admin.from("combo_items").delete().eq("combo_id", combo.id);
  const { error: ciErr } = await admin.from("combo_items").insert(
    bookIds.map((book_id) => ({
      combo_id: combo.id,
      book_id,
      quantity: 1,
    }))
  );
  if (ciErr) throw ciErr;

  console.log(
    `SEED COMPLETE: Upserted ${bookIds.length} Navigator books (₹399 MRP -> ₹299 Offer) and 1 7-Book Combo (₹2,793 MRP -> ₹1,999 Offer).`
  );
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exitCode = 1;
});
