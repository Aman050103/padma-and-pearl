import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api } from './api';
import { unitPrice } from './format';
import type { CartLine, Category, Product, Site, User } from './types';

// ---------------- Toasts ----------------
interface Toast { id: number; text: string; kind: 'ok' | 'error' }
const ToastCtx = createContext<{ toast: (text: string, kind?: 'ok' | 'error') => void }>({ toast: () => {} });
export const useToast = () => useContext(ToastCtx);

function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const toast = useCallback((text: string, kind: 'ok' | 'error' = 'ok') => {
    const id = Date.now() + Math.random();
    setItems((t) => [...t, { id, text, kind }]);
    setTimeout(() => setItems((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);
  return (
    <ToastCtx.Provider value={{ toast }}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>{t.text}</div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

// ---------------- Site content ----------------
interface SiteState { site: Site | null; categories: Category[]; loading: boolean; error: boolean; reload: () => void }
const SiteCtx = createContext<SiteState>({ site: null, categories: [], loading: true, error: false, reload: () => {} });
export const useSite = () => useContext(SiteCtx);

function SiteProvider({ children }: { children: ReactNode }) {
  const [site, setSite] = useState<Site | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const load = useCallback(() => {
    setLoading(true);
    Promise.all([api.get<Site>('/site'), api.get<{ categories: Category[] }>('/categories')])
      .then(([s, c]) => { setSite(s); setCategories(c.categories); setError(false); })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);
  return <SiteCtx.Provider value={{ site, categories, loading, error, reload: load }}>{children}</SiteCtx.Provider>;
}

// ---------------- Auth ----------------
interface AuthState {
  user: User | null;
  ready: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (d: { name: string; email: string; password: string; phone?: string }) => Promise<User>;
  logout: () => Promise<void>;
  setUser: (u: User | null) => void;
}
const AuthCtx = createContext<AuthState>(null as any);
export const useAuth = () => useContext(AuthCtx);

function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    api.get<{ user: User | null }>('/auth/me').then((r) => setUser(r.user)).catch(() => {}).finally(() => setReady(true));
  }, []);
  const value = useMemo<AuthState>(() => ({
    user, ready, setUser,
    login: async (email, password) => { const r = await api.post<{ user: User }>('/auth/login', { email, password }); setUser(r.user); return r.user; },
    register: async (d) => { const r = await api.post<{ user: User }>('/auth/register', d); setUser(r.user); return r.user; },
    logout: async () => { await api.post('/auth/logout'); setUser(null); }
  }), [user, ready]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

// ---------------- Cart ----------------
const CART_KEY = 'pp_cart_v1';
interface CartState {
  lines: CartLine[];
  count: number;
  subtotal: number;
  add: (p: Product, o: { size: string | null; colour: string | null; quantity: number }) => void;
  setQty: (key: string, q: number) => void;
  remove: (key: string) => void;
  clear: () => void;
  refresh: (products: Product[]) => void;
  drawerOpen: boolean;
  setDrawerOpen: (b: boolean) => void;
}
const CartCtx = createContext<CartState>(null as any);
export const useCart = () => useContext(CartCtx);

const lineKey = (id: string, size: string | null, colour: string | null) => `${id}|${size ?? ''}|${colour ?? ''}`;

function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>(() => {
    try { return JSON.parse(localStorage.getItem(CART_KEY) || '[]'); } catch { return []; }
  });
  const [drawerOpen, setDrawerOpen] = useState(false);
  useEffect(() => { try { localStorage.setItem(CART_KEY, JSON.stringify(lines)); } catch { /* storage unavailable */ } }, [lines]);

  const value = useMemo<CartState>(() => ({
    lines,
    count: lines.reduce((n, l) => n + l.quantity, 0),
    subtotal: lines.reduce((n, l) => n + l.unitPrice * l.quantity, 0),
    drawerOpen, setDrawerOpen,
    add: (p, o) => {
      const key = lineKey(p.id, o.size, o.colour);
      setLines((cur) => {
        const found = cur.find((l) => l.key === key);
        const max = p.made_to_order ? 10 : Math.max(1, Math.min(10, p.stock));
        if (found) return cur.map((l) => (l.key === key ? { ...l, quantity: Math.min(max, l.quantity + o.quantity) } : l));
        return [...cur, { key, productId: p.id, slug: p.slug, name: p.name, image: p.images[0]?.url ?? null, unitPrice: unitPrice(p), size: o.size, colour: o.colour, quantity: Math.min(max, o.quantity) }];
      });
    },
    setQty: (key, q) => setLines((cur) => cur.map((l) => (l.key === key ? { ...l, quantity: Math.max(1, Math.min(10, q)) } : l))),
    remove: (key) => setLines((cur) => cur.filter((l) => l.key !== key)),
    clear: () => setLines([]),
    // Sync cart snapshot with live catalogue data (price changes, deactivated products)
    refresh: (products) => setLines((cur) => {
      const byId = new Map(products.map((p) => [p.id, p]));
      const next = cur
        .filter((l) => { const p = byId.get(l.productId); return !p || p.is_active; })
        .map((l) => { const p = byId.get(l.productId); return p ? { ...l, name: p.name, unitPrice: unitPrice(p), image: p.images[0]?.url ?? l.image } : l; });
      return JSON.stringify(next) === JSON.stringify(cur) ? cur : next;
    })
  }), [lines, drawerOpen]);
  return <CartCtx.Provider value={value}>{children}</CartCtx.Provider>;
}

// ---------------- Wishlist ----------------
interface WishState { ids: Set<string>; toggle: (productId: string) => Promise<'login' | 'added' | 'removed'>; reload: () => void }
const WishCtx = createContext<WishState>(null as any);
export const useWishlist = () => useContext(WishCtx);

function WishlistProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [ids, setIds] = useState<Set<string>>(new Set());
  const load = useCallback(() => {
    if (!user) { setIds(new Set()); return; }
    api.get<{ products: Product[] }>('/wishlist').then((r) => setIds(new Set(r.products.map((p) => p.id)))).catch(() => {});
  }, [user]);
  useEffect(load, [load]);
  const idsRef = useRef(ids);
  idsRef.current = ids;
  const toggle = useCallback(async (id: string) => {
    if (!user) return 'login' as const;
    if (idsRef.current.has(id)) {
      setIds((s) => { const n = new Set(s); n.delete(id); return n; });
      await api.del(`/wishlist/${id}`).catch(() => load());
      return 'removed' as const;
    }
    setIds((s) => new Set(s).add(id));
    await api.put(`/wishlist/${id}`).catch(() => load());
    return 'added' as const;
  }, [user, load]);
  return <WishCtx.Provider value={{ ids, toggle, reload: load }}>{children}</WishCtx.Provider>;
}

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <SiteProvider>
        <AuthProvider>
          <CartProvider>
            <WishlistProvider>{children}</WishlistProvider>
          </CartProvider>
        </AuthProvider>
      </SiteProvider>
    </ToastProvider>
  );
}
