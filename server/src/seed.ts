import bcrypt from 'bcryptjs';
import { pool, query, one } from './db.js';
import { config } from './config.js';
import { DEFAULT_SETTINGS } from './services/settings.js';

const rupees = (n: number) => Math.round(n * 100);

const categories = [
  { slug: 'sarees', name: 'Sarees', description: 'Drapes that carry Ajrakh artistry in flowing contemporary form.', img: 'cat-sarees.svg' },
  { slug: 'suits-kurtas', name: 'Suits & Kurtas', description: 'Tailored silhouettes in Ajrakh-inspired textiles.', img: 'cat-suits-kurtas.svg' },
  { slug: 'dupattas-stoles', name: 'Dupattas & Stoles', description: 'Finishing touches that make an outfit your own.', img: 'cat-dupattas-stoles.svg' },
  { slug: 'dresses', name: 'Dresses', description: 'Modern dresses with a quiet nod to textile heritage.', img: 'cat-dresses.svg' },
  { slug: 'contemporary-indian-wear', name: 'Contemporary Indian Wear', description: 'Fusion silhouettes for everyday elegance.', img: 'cat-contemporary.svg' },
  { slug: 'festive-wear', name: 'Festive Wear', description: 'Statement pieces for celebrations.', img: 'cat-festive.svg' },
  { slug: 'custom-designer-outfits', name: 'Custom Designer Outfits', description: 'Outfits designed around you. Enquire to begin.', img: 'cat-custom.svg' }
];

type P = {
  name: string; cat: string; price: number; discount?: number; sizes: string[]; colours: string[];
  fabric: string; care: string; stock: number; kind: string; palette: string; featured?: boolean;
  festive?: boolean; pop: number; desc: string; madeToOrder?: boolean;
};

const FREE = ['Free Size'];
const CLOTHING = ['XS', 'S', 'M', 'L', 'XL'];
const CARE_GENERIC = 'Dry clean recommended. If washing, hand wash separately in cold water with mild detergent, do not wring, dry in shade. Colours may bleed on first wash.';

// ALL products below are SAMPLE / DEMO entries (is_sample = true). Replace or delete via the admin panel.
const products: P[] = [
  { name: 'Indigo Lattice Saree (Sample)', cat: 'sarees', price: 6800, discount: 5900, sizes: FREE, colours: ['Indigo', 'Ivory'], fabric: 'Sample fabric details – edit in admin', care: CARE_GENERIC, stock: 8, kind: 'saree', palette: 'indigo', featured: true, pop: 95, desc: 'A demonstration listing showing how a saree appears in the Padma & Pearl catalogue. Replace this text with the real description, fabric details and photographs.' },
  { name: 'Maroon Rosette Saree (Sample)', cat: 'sarees', price: 7400, sizes: FREE, colours: ['Maroon'], fabric: 'Sample fabric details – edit in admin', care: CARE_GENERIC, stock: 5, kind: 'saree', palette: 'maroon', featured: true, pop: 88, desc: 'A demonstration listing. Edit the name, price, imagery, stock and description from the admin dashboard.' },
  { name: 'Ivory Jaali Saree (Sample)', cat: 'sarees', price: 6200, sizes: FREE, colours: ['Ivory', 'Indigo'], fabric: 'Sample fabric details – edit in admin', care: CARE_GENERIC, stock: 0, kind: 'saree', palette: 'ivory', pop: 60, desc: 'A demonstration listing that appears as out of stock so you can see how unavailable products are displayed.' },
  { name: 'Indigo Straight Kurta Set (Sample)', cat: 'suits-kurtas', price: 4200, discount: 3600, sizes: CLOTHING, colours: ['Indigo'], fabric: 'Sample fabric details – edit in admin', care: CARE_GENERIC, stock: 20, kind: 'kurta', palette: 'indigo', featured: true, pop: 92, desc: 'A demonstration kurta listing with size options, colour options and stock tracking.' },
  { name: 'Ivory Rosette Kurta (Sample)', cat: 'suits-kurtas', price: 3400, sizes: CLOTHING, colours: ['Ivory', 'Beige'], fabric: 'Sample fabric details – edit in admin', care: CARE_GENERIC, stock: 14, kind: 'kurta', palette: 'ivory', pop: 70, desc: 'A demonstration listing. Replace with actual product information.' },
  { name: 'Maroon Jaali Suit Set (Sample)', cat: 'suits-kurtas', price: 5600, sizes: CLOTHING, colours: ['Maroon'], fabric: 'Sample fabric details – edit in admin', care: CARE_GENERIC, stock: 9, kind: 'kurta', palette: 'maroon', pop: 66, desc: 'A demonstration suit listing. Replace with actual product information.' },
  { name: 'Maroon Border Dupatta (Sample)', cat: 'dupattas-stoles', price: 1800, sizes: FREE, colours: ['Maroon'], fabric: 'Sample fabric details – edit in admin', care: CARE_GENERIC, stock: 25, kind: 'dupatta', palette: 'maroon', featured: true, pop: 85, desc: 'A demonstration dupatta listing.' },
  { name: 'Beige Petal Stole (Sample)', cat: 'dupattas-stoles', price: 1500, discount: 1200, sizes: FREE, colours: ['Beige'], fabric: 'Sample fabric details – edit in admin', care: CARE_GENERIC, stock: 30, kind: 'dupatta', palette: 'beige', pop: 55, desc: 'A demonstration stole listing.' },
  { name: 'Indigo Trellis Dupatta (Sample)', cat: 'dupattas-stoles', price: 1900, sizes: FREE, colours: ['Indigo'], fabric: 'Sample fabric details – edit in admin', care: CARE_GENERIC, stock: 18, kind: 'dupatta', palette: 'indigo', pop: 50, desc: 'A demonstration dupatta listing.' },
  { name: 'Indigo Trellis Dress (Sample)', cat: 'dresses', price: 4800, sizes: CLOTHING, colours: ['Indigo'], fabric: 'Sample fabric details – edit in admin', care: CARE_GENERIC, stock: 12, kind: 'dress', palette: 'indigo', featured: true, pop: 80, desc: 'A demonstration dress listing.' },
  { name: 'Ivory Petal Dress (Sample)', cat: 'dresses', price: 4400, discount: 3900, sizes: CLOTHING, colours: ['Ivory'], fabric: 'Sample fabric details – edit in admin', care: CARE_GENERIC, stock: 10, kind: 'dress', palette: 'ivory', pop: 62, desc: 'A demonstration dress listing.' },
  { name: 'Maroon Rosette Dress (Sample)', cat: 'dresses', price: 5200, sizes: CLOTHING, colours: ['Maroon'], fabric: 'Sample fabric details – edit in admin', care: CARE_GENERIC, stock: 7, kind: 'dress', palette: 'maroon', pop: 58, desc: 'A demonstration dress listing.' },
  { name: 'Beige Jaali Co-ord Set (Sample)', cat: 'contemporary-indian-wear', price: 5400, sizes: CLOTHING, colours: ['Beige'], fabric: 'Sample fabric details – edit in admin', care: CARE_GENERIC, stock: 11, kind: 'fusion', palette: 'beige', featured: true, pop: 75, desc: 'A demonstration contemporary co-ord listing.' },
  { name: 'Indigo Rosette Top & Skirt (Sample)', cat: 'contemporary-indian-wear', price: 5800, sizes: CLOTHING, colours: ['Indigo'], fabric: 'Sample fabric details – edit in admin', care: CARE_GENERIC, stock: 6, kind: 'fusion', palette: 'indigo', pop: 52, desc: 'A demonstration contemporary listing.' },
  { name: 'Maroon Festive Anarkali (Sample)', cat: 'festive-wear', price: 9800, discount: 8600, sizes: CLOTHING, colours: ['Maroon'], fabric: 'Sample fabric details – edit in admin', care: CARE_GENERIC, stock: 6, kind: 'festive', palette: 'maroon', featured: true, festive: true, pop: 90, desc: 'A demonstration festive listing.' },
  { name: 'Gold Accent Festive Gown (Sample)', cat: 'festive-wear', price: 11200, sizes: CLOTHING, colours: ['Gold'], fabric: 'Sample fabric details – edit in admin', care: CARE_GENERIC, stock: 4, kind: 'festive', palette: 'gold', festive: true, pop: 72, desc: 'A demonstration festive listing.' },
  { name: 'Indigo Festive Sharara Set (Sample)', cat: 'festive-wear', price: 10400, sizes: CLOTHING, colours: ['Indigo'], fabric: 'Sample fabric details – edit in admin', care: CARE_GENERIC, stock: 5, kind: 'festive', palette: 'indigo', festive: true, pop: 64, desc: 'A demonstration festive listing.' },
  { name: 'Custom Designer Outfit – Enquiry (Sample)', cat: 'custom-designer-outfits', price: 15000, sizes: FREE, colours: ['As discussed'], fabric: 'Discussed during consultation', care: 'Care instructions are shared once fabric is finalised.', stock: 99, kind: 'custom', palette: 'ivory', pop: 40, madeToOrder: true, desc: 'A demonstration listing for made-to-measure outfits. Starting price shown is a placeholder – replace with your own, or direct customers to the Custom Designs enquiry form.' }
];

async function main() {
  console.log('Seeding…');

  // Settings (do not overwrite existing admin edits)
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    await query(`INSERT INTO settings(key,value) VALUES($1,$2) ON CONFLICT (key) DO NOTHING`, [key, JSON.stringify(value)]);
  }

  // Categories
  const catIds: Record<string, string> = {};
  let i = 0;
  for (const c of categories) {
    const row = await one<{ id: string }>(
      `INSERT INTO categories(slug,name,description,image_url,sort_order) VALUES($1,$2,$3,$4,$5)
       ON CONFLICT (slug) DO UPDATE SET slug = EXCLUDED.slug RETURNING id`,
      [c.slug, c.name, c.description, `/samples/${c.img}`, i++]
    );
    catIds[c.slug] = row!.id;
  }

  // Owner's real garments, added as INACTIVE drafts. Price, sizes, stock and fabric are deliberately blank –
  // fill them in under Admin → Products, then tick "Active". The server refuses to activate a product priced at ₹0.
  const drafts = [
    { name: 'Red Embroidered Mandarin-Collar Shirt', cat: 'contemporary-indian-wear', img: 'red-embroidered-shirt.jpg', colours: ['Red'], desc: 'Relaxed shirt in red with floral buta embroidery, mandarin collar, striped placket and tie-up striped cuffs, finished with a curved high-low hem.' },
    { name: 'Peach Embroidered Waistcoat & Palazzo Set', cat: 'contemporary-indian-wear', img: 'peach-linen-waistcoat-set.jpg', colours: ['Peach'], desc: 'Sleeveless button-front waistcoat with floral embroidery, paired with wide-leg palazzos with an embroidered border hem.' },
    { name: 'Ivory Palm & Flamingo Tie-Front Jacket', cat: 'contemporary-indian-wear', img: 'ivory-palm-flamingo-jacket.jpg', colours: ['Ivory'], desc: 'Open tie-front V-neck jacket in ivory with a multicolour embroidered border of palms, flamingos and lotus, finished with tassels.' },
    { name: 'Rust Angrakha-Style Wrap Top', cat: 'contemporary-indian-wear', img: 'rust-wrap-top.jpg', colours: ['Rust'], desc: 'Wrap-front top in rust with tonal embroidered borders and paisley motif, metal bead trim, side tie with tassels and embroidered cuffs.' }
  ];
  for (const d of drafts) {
    const slug = d.name.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const row = await one<{ id: string }>(
      `INSERT INTO products(slug,name,description,category_id,price,sizes,colours,fabric,care,stock,is_active,is_sample)
       VALUES($1,$2,$3,$4,0,'{}',$5,'','',0,FALSE,FALSE) ON CONFLICT (slug) DO NOTHING RETURNING id`,
      [slug, d.name, d.desc, catIds[d.cat], d.colours]
    );
    if (row) await query(`INSERT INTO product_images(product_id,url,alt,is_sample,sort_order) VALUES($1,$2,$3,FALSE,1)`, [row.id, `/products/${d.img}`, d.name]);
  }

  // Sample products (only if none exist yet; set SEED_SAMPLES=false to skip them entirely)
  const existing = await one<{ n: number }>(`SELECT count(*)::int AS n FROM products WHERE is_sample`);
  const anyProducts = await one<{ n: number }>(`SELECT count(*)::int AS n FROM products WHERE NOT is_sample AND is_active`);
  if (process.env.SEED_SAMPLES !== 'false' && existing && existing.n === 0 && anyProducts && anyProducts.n === 0) {
    for (const p of products) {
      const slug = p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      const row = await one<{ id: string }>(
        `INSERT INTO products(slug,name,description,category_id,price,discount_price,sizes,colours,fabric,care,stock,is_featured,is_festive,is_sample,made_to_order,popularity)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,TRUE,$14,$15) RETURNING id`,
        [slug, p.name, p.desc, catIds[p.cat], rupees(p.price), p.discount ? rupees(p.discount) : null, p.sizes, p.colours, p.fabric, p.care, p.stock, !!p.featured, !!p.festive, !!p.madeToOrder, p.pop]
      );
      for (let a = 1; a <= 3; a++) {
        await query(
          `INSERT INTO product_images(product_id,url,alt,is_sample,sort_order) VALUES($1,$2,$3,TRUE,$4)`,
          [row!.id, `/samples/${p.kind}-${p.palette}-${a}.svg`, `Sample placeholder illustration for ${p.name}`, a]
        );
      }
    }
    console.log(`✔ ${products.length} sample products created (flagged as samples)`);
  }

  // Banners
  const b = await one<{ n: number }>(`SELECT count(*)::int AS n FROM banners`);
  if (!b || b.n === 0) {
    await query(
      `INSERT INTO banners(title,subtitle,description,image_url,cta_label,cta_link,sort_order) VALUES
       ('PADMA & PEARL','Where Heritage Meets Contemporary Fashion.','Discover thoughtfully designed fashion inspired by the timeless artistry of Ajrakh textiles.','/samples/hero-1.svg','Shop Collection','/shop',0),
       ('The Festive Edit','Celebrate in Ajrakh-inspired elegance.','Statement silhouettes for the season of celebrations.','/samples/hero-2.svg','View Festive Collection','/festive-collection',1)`
    );
  }

  // Offers
  await query(
    `INSERT INTO offers(code,description,type,value,min_order,max_discount,is_active)
     VALUES ('WELCOME10','10% off your first order (sample offer – edit in admin)','percent',10,$1,$2,TRUE)
     ON CONFLICT (code) DO NOTHING`,
    [rupees(2000), rupees(1000)]
  );

  // Admin user
  const admin = await one(`SELECT id FROM users WHERE role='admin' LIMIT 1`);
  if (!admin) {
    if (config.adminEmail && config.adminPassword) {
      const hash = await bcrypt.hash(config.adminPassword, 12);
      await query(`INSERT INTO users(email,password_hash,name,role) VALUES($1,$2,'Store Owner','admin')`, [config.adminEmail.toLowerCase(), hash]);
      console.log(`✔ Admin account created for ${config.adminEmail}`);
    } else {
      console.warn('⚠ No admin exists. Set ADMIN_EMAIL and ADMIN_PASSWORD in .env and re-run `npm run db:seed`.');
    }
  }

  console.log('✔ Seed complete');
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
