import { Link } from 'react-router-dom';
import { useSite } from '../lib/store';

export default function Footer() {
  const { site, categories } = useSite();
  const b = site?.brand;
  return (
    <footer className="footer">
      <div className="strip" />
      <div className="container footer-grid">
        <div className="brand-block">
          <div className="name">PADMA &amp; PEARL</div>
          <p style={{ color: '#aeb7cb', fontStyle: 'italic', fontFamily: 'var(--serif)', fontSize: '1.15rem', margin: '6px 0 14px' }}>{b?.tagline || 'Tradition Woven Into Timeless Elegance.'}</p>
          <p style={{ fontSize: '.92rem', maxWidth: 340 }}>Indian designer fashion inspired by the timeless artistry of Ajrakh textiles.</p>
          {b?.instagram && <p><a href={b.instagram} target="_blank" rel="noopener noreferrer">Instagram</a>{b.facebook && <> · <a href={b.facebook} target="_blank" rel="noopener noreferrer">Facebook</a></>}{b.whatsapp && <> · <a href={b.whatsapp} target="_blank" rel="noopener noreferrer">WhatsApp</a></>}</p>}
        </div>
        <div>
          <h4>Shop</h4>
          <ul>
            <li><Link to="/shop">Shop All</Link></li>
            {categories.slice(0, 7).map((c) => (<li key={c.id}><Link to={`/collections/${c.slug}`}>{c.name}</Link></li>))}
            <li><Link to="/collections">All Collections</Link></li>
          </ul>
        </div>
        <div>
          <h4>Care &amp; Policies</h4>
          <ul>
            <li><Link to="/track-order">Track Your Order</Link></li>
            <li><Link to="/shipping-policy">Shipping Policy</Link></li>
            <li><Link to="/return-refund-policy">Return &amp; Refund Policy</Link></li>
            <li><Link to="/privacy-policy">Privacy Policy</Link></li>
            <li><Link to="/terms-and-conditions">Terms &amp; Conditions</Link></li>
          </ul>
        </div>
        <div>
          <h4>The House</h4>
          <ul>
            <li><Link to="/our-story">Our Story</Link></li>
            <li><Link to="/founder-story">Founder Story</Link></li>
            <li><Link to="/ajrakh-heritage">Ajrakh Heritage</Link></li>
            <li><Link to="/custom-designs">Custom Designs</Link></li>
            <li><Link to="/contact">Contact Us</Link></li>
          </ul>
          {b?.email && <p style={{ fontSize: '.9rem', marginTop: 16 }}>{b.email}<br />{b.phone}</p>}
        </div>
      </div>
      <div className="container footer-bottom">
        <span>© {new Date().getFullYear()} Padma &amp; Pearl. All rights reserved.</span>
        <span>Secure payments by Razorpay</span>
      </div>
    </footer>
  );
}
