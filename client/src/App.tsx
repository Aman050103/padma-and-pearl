import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import Home from './pages/Home';
import Shop from './pages/Shop';
import ProductPage from './pages/Product';
import CartPage from './pages/Cart';
import Checkout from './pages/Checkout';
import { Login, Register } from './pages/Auth';
import Account from './pages/Account';
import Wishlist from './pages/Wishlist';
import { OrderConfirmation, TrackOrder } from './pages/TrackOrder';
import { About, Collections, Contact, CustomDesigns, Founder, Heritage, NotFound, Policy } from './pages/Content';

// The admin dashboard is code-split so shoppers never download it
const AdminApp = lazy(() => import('./pages/admin/AdminApp'));

export default function App() {
  return (
    <Routes>
      <Route path="/admin/*" element={<Suspense fallback={<div className="loader" />}><AdminApp /></Suspense>} />
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="shop" element={<Shop />} />
        <Route path="collections" element={<Collections />} />
        <Route path="collections/:slug" element={<Shop />} />
        <Route path="festive-collection" element={<Shop festive />} />
        <Route path="product/:slug" element={<ProductPage />} />
        <Route path="cart" element={<CartPage />} />
        <Route path="checkout" element={<Checkout />} />
        <Route path="order-confirmation" element={<OrderConfirmation />} />
        <Route path="track-order" element={<TrackOrder />} />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="account" element={<Account />} />
        <Route path="account/:tab" element={<Account />} />
        <Route path="wishlist" element={<Wishlist />} />
        <Route path="custom-designs" element={<CustomDesigns />} />
        <Route path="our-story" element={<About />} />
        <Route path="founder-story" element={<Founder />} />
        <Route path="ajrakh-heritage" element={<Heritage />} />
        <Route path="contact" element={<Contact />} />
        <Route path="shipping-policy" element={<Policy kind="shipping" />} />
        <Route path="return-refund-policy" element={<Policy kind="returns" />} />
        <Route path="privacy-policy" element={<Policy kind="privacy" />} />
        <Route path="terms-and-conditions" element={<Policy kind="terms" />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
