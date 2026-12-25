import { query, one } from '../db.js';

// Editable site content and store settings. Everything here can be changed from the admin dashboard.
// Money values in settings are in paise.
export const DEFAULT_SETTINGS: Record<string, any> = {
  brand: {
    name: 'Padma & Pearl',
    tagline: 'Tradition Woven Into Timeless Elegance.',
    description:
      'Padma & Pearl is an upcoming Indian designer fashion label founded by a fashion designer specialising in Ajrakh textile-based fashion. The brand celebrates traditional Indian textile heritage through modern silhouettes, elegant styling and distinctive designs.',
    email: 'padmaandpearl@gmail.com',
    phone: '+91 9161700888',
    address: 'Studio address – edit in admin',
    instagram: 'https://instagram.com/',
    facebook: '',
    whatsapp: ''
  },
  hero: {
    heading: 'PADMA & PEARL',
    subheading: 'Where Heritage Meets Contemporary Fashion.',
    description: 'Discover thoughtfully designed fashion inspired by the timeless artistry of Ajrakh textiles.'
  },
  ajrakh_story: {
    title: 'The Ajrakh Story',
    intro: 'Ajrakh is one of the most distinctive block-printed textile traditions of the Indian subcontinent.',
    paragraphs: [
      'Ajrakh is traditionally associated with the Sindh region and with Kutch in Gujarat, and is also practised in parts of Rajasthan. It is known for dense geometric and floral patterns arranged in lattices, borders and rosettes.',
      'The classic Ajrakh palette is deep indigo and madder red, accented with black and undyed white. Traditionally, the cloth passes through a long sequence of resist-printing, dyeing and washing stages, and the pattern is printed on both sides of the fabric.',
      'Its motifs draw on architecture, the night sky and the natural world. Over generations Ajrakh has become a symbol of regional identity and textile craft.'
    ],
    note: 'This section describes Ajrakh as a textile tradition in general. Edit it to describe your own fabrics and process accurately.'
  },
  philosophy: [
    { title: 'Heritage', text: 'Respect for the textile traditions that inspire every piece.' },
    { title: 'Creativity', text: 'Fresh ideas in silhouette, styling and detail.' },
    { title: 'Elegance', text: 'Refined, wearable designs with a quiet sense of luxury.' },
    { title: 'Individuality', text: 'Clothing that lets each wearer express their own style.' }
  ],
  founder: {
    name: 'Founder Name',
    title: 'Founder & Creative Director',
    image: '/samples/founder.svg',
    story:
      'This is placeholder text. Replace it with the founder’s own story: what drew her to Ajrakh, how she sources fabrics, and the vision behind Padma & Pearl.',
    quote: 'Add a short quote from the founder here.'
  },
  heritage_page: {
    title: 'Ajrakh Heritage',
    sections: [
      { heading: 'A textile with deep roots', body: 'Ajrakh belongs to a long tradition of resist block printing in the Indian subcontinent, practised in Sindh, Kutch and Rajasthan.' },
      { heading: 'Pattern and meaning', body: 'Ajrakh design is built from repeating geometric units. Stars, trellises and rosettes are framed by borders, giving the cloth its recognisable structure.' },
      { heading: 'Colour', body: 'Indigo blue and madder red are the signature colours of the tradition, often set against black and white details.' },
      { heading: 'Our approach', body: 'Padma & Pearl sources Ajrakh fabrics and designs contemporary garments from them. Edit this section to describe your sourcing and design process in your own words.' }
    ]
  },
  about_page: {
    title: 'Our Story',
    body: [
      'Padma & Pearl is an upcoming Indian designer fashion label dedicated to Ajrakh textile-based fashion.',
      'Our founder sources Ajrakh fabrics and transforms them into contemporary sarees, suits, kurtas, dupattas, dresses and custom-designed outfits.',
      'We celebrate traditional Indian textile heritage through modern silhouettes, elegant styling and distinctive designs.'
    ]
  },
  instagram_gallery: {
    handle: '@padmaandpearl',
    images: ['/samples/insta-1.svg', '/samples/insta-2.svg', '/samples/insta-3.svg', '/samples/insta-4.svg', '/samples/insta-5.svg', '/samples/insta-6.svg']
  },
  announcement: { enabled: true, text: 'Dispatched within 24 hours · Free returns within 7 days' },
  shipping: {
    flat_rate: 9900,          // paise
    free_above: 300000,       // paise; 0 disables free shipping
    estimated_days_min: 5,
    estimated_days_max: 10,
    dispatch_hours: 24,       // in-stock items ship within this many hours
    return_days: 7,           // free return window after delivery
    ships_to: 'India',
    shiprocket_enabled: false
  },
  payment: {
    razorpay_enabled: true,   // only usable if server has RAZORPAY_* keys
    cod_enabled: false,
    cod_fee: 5000,            // paise
    cod_max_order: 500000     // paise
  },
  policies: {
    shipping: [
      'In-stock items are dispatched within 24 hours of your order being confirmed. Made-to-order and custom pieces take longer, and the timeline is confirmed with you.',
      'Shipping charges are calculated at checkout and may be waived above a minimum order value.',
      'Estimated delivery times are shown at checkout and are indicative. Once your order ships you will receive tracking details by email.',
      'We currently ship within India.'
    ],
    returns: [
      'Returns are free within 7 days of delivery. We cover the return shipping cost for eligible items.',
      'To start a return, contact us within 7 days of delivery with your order number. Items must be unworn, unwashed and returned with original tags.',
      'Custom and made-to-order items are not eligible for return unless faulty.',
      'Approved refunds are issued to the original payment method once the item is received and checked. Refund status can be viewed in your account.',
      'Textile note: embroidery and fabric may show minor natural variation between pieces. This is not considered a defect.'
    ],
    privacy: [
      'We collect only the information needed to process orders and improve your experience: name, contact details, delivery address and order history.',
      'Payments are handled by Razorpay. We never see or store your card details.',
      'We do not sell your personal information. Data is shared only with service providers needed to fulfil your order, such as payment and courier partners.',
      'You may request access to, correction of, or deletion of your data by contacting us.'
    ],
    terms: [
      'By using this website and placing an order you agree to these terms.',
      'Product images are illustrative; slight variations in colour and print may occur.',
      'Prices are in Indian Rupees and inclusive of applicable taxes unless stated otherwise.',
      'We reserve the right to cancel orders in cases of pricing errors or stock unavailability, with a full refund.',
      'These terms are governed by the laws of India.'
    ],
    disclaimer: 'Policy text is a starting template. Have it reviewed against your business, tax and consumer-law obligations before launch.'
  }
};

export async function getAllSettings(): Promise<Record<string, any>> {
  const rows = await query<{ key: string; value: any }>('SELECT key, value FROM settings');
  const out: Record<string, any> = { ...DEFAULT_SETTINGS };
  for (const r of rows) out[r.key] = r.value;
  return out;
}

export async function getSetting<T = any>(key: string): Promise<T> {
  const row = await one<{ value: T }>('SELECT value FROM settings WHERE key = $1', [key]);
  return (row ? row.value : DEFAULT_SETTINGS[key]) as T;
}

export async function setSetting(key: string, value: any): Promise<void> {
  await query(
    `INSERT INTO settings(key,value,updated_at) VALUES($1,$2,now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [key, JSON.stringify(value)]
  );
}
