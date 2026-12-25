export interface ProductImage { id: string; url: string; alt: string; is_sample: boolean }

export interface Product {
  id: string;
  slug: string;
  name: string;
  description: string;
  price: number;           // paise
  discount_price: number | null;
  sizes: string[];
  colours: string[];
  fabric: string;
  care: string;
  stock: number;
  is_active: boolean;
  is_festive: boolean;
  is_featured: boolean;
  is_sample: boolean;
  made_to_order: boolean;
  popularity: number;
  category_slug: string | null;
  category_name: string | null;
  category_id?: string | null;
  images: ProductImage[];
}

export interface Category { id: string; slug: string; name: string; description: string | null; image_url: string | null; product_count: number; is_featured: boolean; sort_order: number; is_active?: boolean }

export interface Banner { id: string; title: string; subtitle: string | null; description: string | null; image_url: string | null; cta_label: string | null; cta_link: string | null; sort_order?: number; is_active?: boolean }

export interface Site {
  brand: { name: string; tagline: string; description: string; email: string; phone: string; address: string; instagram: string; facebook: string; whatsapp: string };
  hero: { heading: string; subheading: string; description: string };
  ajrakh_story: { title: string; intro: string; paragraphs: string[]; note?: string };
  philosophy: { title: string; text: string }[];
  founder: { name: string; title: string; image: string; story: string; quote: string };
  heritage_page: { title: string; sections: { heading: string; body: string }[] };
  about_page: { title: string; body: string[] };
  instagram_gallery: { handle: string; images: string[] };
  announcement: { enabled: boolean; text: string };
  policies: { shipping: string[]; returns: string[]; privacy: string[]; terms: string[]; disclaimer?: string };
  shipping: { flat_rate: number; free_above: number; estimated_days_min: number; estimated_days_max: number; dispatch_hours?: number; return_days?: number; ships_to: string; shiprocket_enabled: boolean; estimate: { min: number; max: number; from: string; to: string } };
  payment: { razorpay_available: boolean; cod_enabled: boolean; cod_fee: number; cod_max_order: number };
  banners: Banner[];
}

export interface User { id: string; name: string; email: string; phone: string | null; role: 'customer' | 'admin' }

export interface Address { id: string; label: string; full_name: string; phone: string; line1: string; line2: string | null; city: string; state: string; pincode: string; is_default: boolean }

export interface OrderItem { id: string; product_id: string | null; name: string; image_url: string | null; size: string | null; colour: string | null; unit_price: number; quantity: number }

export interface OrderEvent { status: string; note: string | null; created_at: string }

export interface Order {
  id: string;
  order_number: string;
  tracking_token: string;
  email: string;
  phone: string;
  shipping_address: { full_name: string; phone: string; line1: string; line2?: string | null; city: string; state: string; pincode: string };
  subtotal: number; discount: number; shipping_fee: number; cod_fee: number; total: number;
  offer_code: string | null;
  payment_method: 'razorpay' | 'cod';
  payment_status: string;
  order_status: string;
  courier_name: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  estimated_delivery: string | null;
  created_at: string;
  items: OrderItem[];
  events?: OrderEvent[];
  refunds?: { id: string; amount: number; status: string; reason: string | null; created_at: string }[];
}

export interface CartLine { key: string; productId: string; slug: string; name: string; image: string | null; unitPrice: number; size: string | null; colour: string | null; quantity: number }
