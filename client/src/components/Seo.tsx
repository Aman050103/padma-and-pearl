import { Helmet } from 'react-helmet-async';

interface Props {
  title?: string;
  description?: string;
  image?: string;
  type?: 'website' | 'product';
  noindex?: boolean;
  jsonLd?: object;
}

const SITE = 'Padma & Pearl';

export default function Seo({ title, description, image, type = 'website', noindex, jsonLd }: Props) {
  const full = title ? `${title} | ${SITE}` : `${SITE} – Tradition Woven Into Timeless Elegance`;
  const desc = description || 'Premium Indian designer fashion inspired by the timeless artistry of Ajrakh textiles. Sarees, suits, kurtas, dupattas, dresses and custom outfits.';
  const url = typeof window !== 'undefined' ? window.location.origin + window.location.pathname : '';
  const img = image ? (image.startsWith('http') ? image : window.location.origin + image) : undefined;
  return (
    <Helmet>
      <title>{full}</title>
      <meta name="description" content={desc.slice(0, 300)} />
      {noindex && <meta name="robots" content="noindex,nofollow" />}
      <link rel="canonical" href={url} />
      <meta property="og:site_name" content={SITE} />
      <meta property="og:title" content={full} />
      <meta property="og:description" content={desc.slice(0, 300)} />
      <meta property="og:type" content={type === 'product' ? 'product' : 'website'} />
      <meta property="og:url" content={url} />
      {img && <meta property="og:image" content={img} />}
      <meta name="twitter:card" content={img ? 'summary_large_image' : 'summary'} />
      {jsonLd && <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>}
    </Helmet>
  );
}
