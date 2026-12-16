export type OrderStatus =
  | "new_order"
  | "confirmed"
  | "processing"
  | "shipped"
  | "in_transit"
  | "delivered"
  | "cancelled"
  | "returned";

export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";

export type CouponDiscountType = "percentage" | "fixed";

export type ReturnStatus = "requested" | "approved" | "rejected" | "refunded";

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  display_order: number;
  is_active: boolean;
  created_at: string;
}

export interface BookImage {
  id: string;
  book_id: string;
  image_url: string;
  alt_text: string | null;
  is_primary: boolean;
  sort_order: number;
}

export interface InventoryRecord {
  book_id: string;
  available_stock: number;
  reserved_stock: number;
  low_stock_threshold: number;
  updated_at: string;
}

export interface Book {
  id: string;
  book_code: string;
  title: string;
  slug: string;
  author_name: string;
  description: string;
  category_id: string | null;
  language: string;
  page_count: number;
  mrp: number;
  selling_price: number;
  discount_percent: number;
  isbn: string | null;
  sample_pdf_url: string | null;
  publication_date: string | null;
  edition: string | null;
  weight_grams: number;
  is_featured: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  category?: Category | null;
  book_images?: BookImage[];
  inventory?: InventoryRecord | null;
}

export interface ComboItem {
  combo_id: string;
  book_id: string;
  quantity: number;
  book?: Book;
}

export interface Combo {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  combo_price: number;
  is_active: boolean;
  created_at: string;
  combo_items?: ComboItem[];
}

export interface CustomerProfile {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  created_at: string;
  updated_at: string;
}

export interface Address {
  id: string;
  user_id: string;
  full_name: string;
  phone: string;
  email: string;
  address_line1: string;
  address_line2: string | null;
  city: string;
  state: string;
  pin_code: string;
  is_default: boolean;
  created_at: string;
}

export interface Coupon {
  id: string;
  code: string;
  description: string | null;
  discount_type: CouponDiscountType;
  discount_value: number;
  min_order_amount: number;
  max_discount_amount: number | null;
  usage_limit: number | null;
  used_count: number;
  valid_from: string | null;
  valid_until: string | null;
  is_active: boolean;
  created_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  book_id: string | null;
  combo_id: string | null;
  title_snapshot: string;
  unit_price: number;
  quantity: number;
  weight_grams_snapshot: number;
  line_total: number;
}

export interface PaymentRecord {
  id: string;
  order_id: string;
  gateway: string;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  method: string | null;
  amount: number;
  currency: string;
  status: PaymentStatus;
  created_at: string;
}

export interface ShipmentRecord {
  id: string;
  order_id: string;
  provider: string;
  shiprocket_order_id: string | null;
  shiprocket_shipment_id: string | null;
  courier_name: string | null;
  awb_number: string | null;
  tracking_url: string | null;
  shipping_label_url: string | null;
  delivery_status: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
  updated_at: string;
}

export interface OrderStatusHistory {
  id: string;
  order_id: string;
  status: OrderStatus;
  note: string | null;
  created_at: string;
}

export interface ShippingAddressSnapshot {
  full_name: string;
  phone: string;
  email: string;
  address_line1: string;
  address_line2?: string | null;
  city: string;
  state: string;
  pin_code: string;
}

export interface Order {
  id: string;
  order_number: string;
  user_id: string;
  status: OrderStatus;
  payment_status: PaymentStatus;
  subtotal: number;
  discount_amount: number;
  shipping_charges: number;
  tax_amount: number;
  total_amount: number;
  coupon_id: string | null;
  shipping_address_snapshot: ShippingAddressSnapshot;
  customer_notes: string | null;
  created_at: string;
  updated_at: string;
  order_items?: OrderItem[];
  payments?: PaymentRecord[];
  shipments?: ShipmentRecord | null;
  order_status_history?: OrderStatusHistory[];
}

export interface Review {
  id: string;
  book_id: string;
  user_id: string;
  rating: number;
  title: string | null;
  comment: string;
  is_verified_purchase: boolean;
  is_approved: boolean;
  created_at: string;
  user?: { full_name: string } | null;
}

export interface SiteSettings {
  brand_name: string;
  tagline: string;
  author_name: string;
  author_bio: string;
  author_qualifications: string;
  support_email: string;
  whatsapp_number: string;
  support_phone: string;
  address: string;
  gst_rate_percent: number;
  flat_shipping_fee: number;
  free_shipping_threshold: number;
  low_stock_threshold: number;
}
