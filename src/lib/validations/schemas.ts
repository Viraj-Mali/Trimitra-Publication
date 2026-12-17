import { z } from "zod";
import { isSafeHttpOrRelativeUrl } from "@/lib/security/sanitize";

export const INDIAN_PIN_REGEX = /^[1-9][0-9]{5}$/;
export const INDIAN_PHONE_REGEX = /^[6-9][0-9]{9}$/;

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(100),
  email: z.string().trim().email("Enter a valid email address").max(160),
  phone: z
    .string()
    .trim()
    .regex(INDIAN_PHONE_REGEX, "Enter a valid 10-digit Indian mobile number")
    .optional()
    .or(z.literal("")),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

export const profileSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required").max(100),
  phone: z
    .string()
    .trim()
    .regex(INDIAN_PHONE_REGEX, "Enter a valid 10-digit Indian mobile number")
    .optional()
    .or(z.literal("")),
});

export const addressSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required").max(100),
  phone: z
    .string()
    .trim()
    .regex(INDIAN_PHONE_REGEX, "Enter a valid 10-digit Indian mobile number"),
  email: z.string().trim().email("Enter a valid email address").max(160),
  address_line1: z
    .string()
    .trim()
    .min(5, "Street/house address is required")
    .max(250),
  address_line2: z.string().trim().max(200).optional().or(z.literal("")),
  city: z.string().trim().min(2, "City is required").max(100),
  state: z.string().trim().min(2, "State is required").max(100),
  pin_code: z
    .string()
    .trim()
    .regex(INDIAN_PIN_REGEX, "Enter a valid 6-digit Indian PIN code"),
  is_default: z.boolean().optional().default(false),
});

export const bookSchema = z
  .object({
    book_code: z.string().trim().max(24).optional().or(z.literal("")),
    title: z.string().trim().min(2, "Book name is required").max(200),
    slug: z.string().trim().max(220).optional().or(z.literal("")),
    author_name: z.string().trim().min(2, "Author name is required").max(120),
    description: z.string().trim().min(10, "Book description is required").max(5000),
    category_id: z.string().uuid("Select a valid category").nullable().optional(),
    language: z.string().trim().min(2, "Language is required").max(60),
    page_count: z.coerce.number().int().min(1, "Page count must be >= 1").max(10000),
    mrp: z.coerce.number().min(1, "MRP must be greater than 0").max(100000),
    selling_price: z.coerce
      .number()
      .min(1, "Selling price must be greater than 0")
      .max(100000),
    isbn: z.string().trim().max(32).optional().or(z.literal("")),
    available_stock: z.coerce.number().int().min(0).max(100000),
    low_stock_threshold: z.coerce.number().int().min(0).max(1000).default(5),
    sample_pdf_url: z
      .string()
      .trim()
      .refine((val) => val === "" || isSafeHttpOrRelativeUrl(val), {
        message: "Sample PDF URL must be an http(s) URL or relative path",
      })
      .optional()
      .or(z.literal(""))
      .nullable(),
    publication_date: z.string().trim().optional().or(z.literal("")).nullable(),
    edition: z.string().trim().max(80).optional().or(z.literal("")),
    weight_grams: z.coerce
      .number()
      .int()
      .min(10, "Weight must be at least 10g")
      .max(25000),
    is_featured: z.boolean().default(false),
    is_active: z.boolean().default(true),
    cover_images: z
      .array(
        z.object({
          image_url: z
            .string()
            .trim()
            .refine(isSafeHttpOrRelativeUrl, {
              message: "Cover image URL must be an http(s) URL or relative path",
            }),
          alt_text: z.string().max(200).optional().nullable(),
          is_primary: z.boolean().default(false),
        })
      )
      .optional()
      .default([]),
  })
  .refine((data) => data.selling_price <= data.mrp, {
    message: "Selling price cannot exceed MRP",
    path: ["selling_price"],
  });

export const couponSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(3, "Code must be at least 3 characters")
    .max(32)
    .regex(/^[A-Z0-9_-]+$/, "Use only letters, numbers, - or _"),
  description: z.string().trim().max(200).optional().or(z.literal("")),
  discount_type: z.enum(["percentage", "fixed"]),
  discount_value: z.coerce.number().positive("Discount value must be > 0"),
  min_order_amount: z.coerce.number().min(0).default(0),
  max_discount_amount: z.coerce.number().min(0).nullable().optional(),
  usage_limit: z.coerce.number().int().positive().nullable().optional(),
  valid_from: z.string().optional().nullable(),
  valid_until: z.string().optional().nullable(),
  is_active: z.boolean().default(true),
});

export const reviewSchema = z.object({
  book_id: z.string().uuid(),
  rating: z.coerce.number().int().min(1).max(5),
  title: z.string().trim().max(120).optional().or(z.literal("")),
  comment: z.string().trim().min(5, "Please write at least 5 characters").max(1500),
});

export const contactSchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(100),
  email: z.string().trim().email("Valid email is required").max(160),
  phone: z
    .string()
    .trim()
    .regex(INDIAN_PHONE_REGEX, "Enter a valid 10-digit mobile number")
    .optional()
    .or(z.literal("")),
  subject: z.string().trim().min(3, "Subject is required").max(160),
  message: z.string().trim().min(10, "Message must be at least 10 characters").max(2500),
  // Honeypot anti-spam field (must stay empty)
  website: z.string().max(0).optional(),
});

export const checkoutItemSchema = z.object({
  type: z.enum(["book", "combo"]),
  id: z.string().uuid(),
  quantity: z.coerce.number().int().min(1).max(50),
});

export const createOrderSchema = z.object({
  items: z.array(checkoutItemSchema).min(1, "Cart cannot be empty"),
  address: addressSchema.omit({ is_default: true }),
  save_address: z.boolean().optional().default(false),
  coupon_code: z.string().trim().max(32).optional().or(z.literal("")),
  customer_notes: z.string().trim().max(500).optional().or(z.literal("")),
});

export const verifyPaymentSchema = z.object({
  order_id: z.string().uuid(),
  razorpay_order_id: z.string().min(5),
  razorpay_payment_id: z.string().min(5),
  razorpay_signature: z.string().min(10),
});

export const returnRequestSchema = z.object({
  order_id: z.string().uuid(),
  reason: z.string().trim().min(10, "Please describe the reason for return").max(1000),
});
