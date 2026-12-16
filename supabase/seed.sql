-- ============================================================================
-- Trimitra Publication - Initial Seed Data
-- Run AFTER 001_initial_schema.sql and 002_storage_and_rpcs.sql
-- ============================================================================

-- 1. All 10 BAMS Categories from Project Plan PDF (Page 9)
insert into public.categories (name, slug, description, display_order, is_active)
values
  ('Samhita', 'samhita', 'Classical Ayurvedic texts, Charaka, Sushruta, and Ashtanga Hridaya studies.', 1, true),
  ('Rachana Sharir', 'rachana-sharir', 'Ayurvedic human anatomy, Marma Sharir, and dissection guides.', 2, true),
  ('Kriya Sharir', 'kriya-sharir', 'Ayurvedic physiology, Dosha-Dhatu-Mala vigyan, and clinical correlations.', 3, true),
  ('Dravyaguna', 'dravyaguna', 'Medicinal plants, pharmacology, and Ayurvedic materia medica.', 4, true),
  ('Rasashastra', 'rasashastra', 'Ayurvedic pharmaceutics, Bhaishajya Kalpana, and herbo-mineral preparations.', 5, true),
  ('Roga Nidana', 'roga-nidana', 'Ayurvedic pathology, diagnostic principles, and Vikriti Vigyan.', 6, true),
  ('Kayachikitsa', 'kayachikitsa', 'Internal medicine, clinical management, and therapeutic protocols.', 7, true),
  ('Panchakarma', 'panchakarma', 'Purification therapies, Vamana, Virechana, Basti, Nasya, and Raktamokshana.', 8, true),
  ('Shalya Tantra', 'shalya-tantra', 'Ayurvedic surgical science, Ksharasutra, and wound management.', 9, true),
  ('Shalakya Tantra', 'shalakya-tantra', 'ENT, ophthalmology, and supraclavicular Ayurvedic clinical texts.', 10, true),
  ('Padartha Vigyan', 'padartha-vigyan', 'Ayurvedic philosophy, Darshana, and NCISM BAMS 1st Year Padartha Vigyan.', 11, true),
  ('Sanskrit', 'sanskrit', 'Ayurvedic Sanskrit grammar, Sandhi, Samasa, and Samhita comprehension.', 12, true)
on conflict (slug) do nothing;

-- 2. Default Website Settings (Brand, Author placeholder, GST & Shipping defaults)
insert into public.site_settings (key, value)
values (
  'storefront',
  jsonb_build_object(
    'brand_name', 'Trimitra Publication',
    'tagline', 'New NCISM Syllabus BAMS 1st Year Navigator Series (Marathi Medium)',
    'author_name', 'Trimitra Editorial & BAMS Author Team',
    'author_qualifications', 'BAMS Scholars & Ayurvedic Educators',
    'author_bio', 'Dedicated to crafting clear, exam-oriented, and clinically grounded Ayurvedic medical textbooks in Marathi and multilingual editions under the new NCISM BAMS syllabus for students and practitioners across India.',
    'support_email', 'trimitrapublication@gmail.com',
    'whatsapp_number', '919665269059',
    'support_phone', '+91 96652 69059 / +91 91300 50847',
    'address', '2nd Floor, Society Complex, Talegaon Dighe, Sangamner, Ahilyanagar, Maharashtra - 422611',
    'gst_rate_percent', 0,
    'flat_shipping_fee', 50,
    'free_shipping_threshold', 999,
    'low_stock_threshold', 5
  )
)
on conflict (key) do nothing;
