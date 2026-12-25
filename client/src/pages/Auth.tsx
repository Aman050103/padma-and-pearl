import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import Seo from '../components/Seo';
import { ApiError, errMsg } from '../lib/api';
import { useAuth } from '../lib/store';

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const { user, login, register } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const from = (loc.state as any)?.from || '/account';
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string[]>>({});

  if (user) return <Navigate to={user.role === 'admin' && from === '/account' ? '/admin' : from} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(''); setFields({});
    try {
      const u = mode === 'login' ? await login(f.email, f.password) : await register({ name: f.name, email: f.email, password: f.password, phone: f.phone || undefined });
      nav(u.role === 'admin' && from === '/account' ? '/admin' : from, { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.fields) setFields(err.fields);
      setError(errMsg(err));
    } finally { setBusy(false); }
  };
  const set = (k: keyof typeof f) => (e: any) => setF((s) => ({ ...s, [k]: e.target.value }));
  const fe = (k: string) => fields[k]?.[0] && <span style={{ color: 'var(--danger)', fontSize: '.8rem', textTransform: 'none', letterSpacing: 0 }}>{fields[k][0]}</span>;

  return (
    <>
      <Seo title={mode === 'login' ? 'Sign In' : 'Create Account'} noindex />
      <div className="auth-wrap">
        <div className="auth-card">
          <h1 style={{ fontSize: '2.3rem', textAlign: 'center' }}>{mode === 'login' ? 'Welcome Back' : 'Create Account'}</h1>
          <p className="center muted">{mode === 'login' ? 'Sign in to view your orders and wishlist.' : 'Save addresses, track orders and keep a wishlist.'}</p>
          {error && <div className="alert" role="alert">{error}</div>}
          <form onSubmit={submit}>
            {mode === 'register' && <label className="field">Full name<input type="text" required value={f.name} onChange={set('name')} autoComplete="name" />{fe('name')}</label>}
            <label className="field">Email<input type="email" required value={f.email} onChange={set('email')} autoComplete="email" />{fe('email')}</label>
            {mode === 'register' && <label className="field">Phone <span className="hint">(optional)</span><input type="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" />{fe('phone')}</label>}
            <label className="field">Password{mode === 'register' && <span className="hint">at least 8 characters</span>}<input type="password" required minLength={mode === 'register' ? 8 : undefined} value={f.password} onChange={set('password')} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />{fe('password')}</label>
            <button className="btn block" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign In' : 'Create Account'}</button>
          </form>
          <p className="center" style={{ marginTop: 22, fontSize: '.94rem' }}>
            {mode === 'login' ? <>New here? <Link className="link" to="/register" state={loc.state}>Create an account</Link></> : <>Already registered? <Link className="link" to="/login" state={loc.state}>Sign in</Link></>}
          </p>
        </div>
      </div>
    </>
  );
}
export const Login = () => <AuthForm mode="login" />;
export const Register = () => <AuthForm mode="register" />;
