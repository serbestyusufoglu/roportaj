import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogIn,
  Mail,
  User as UserIcon,
  UserPlus,
  X,
} from 'lucide-react';
import { useApp, type AuthTab } from '../context/AppContext';
import {
  friendlyAuthError,
  loginWithEmail,
  registerWithEmail,
  resetUserPassword,
  signInWithApple,
  signInWithGoogle,
} from '../services/authService';

function GoogleLogo() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.4c-.24 1.26-.96 2.33-2.04 3.05l3.3 2.56c1.92-1.77 3.03-4.38 3.03-7.47 0-.72-.06-1.41-.19-2.04H12z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.7 0 4.96-.9 6.62-2.43l-3.3-2.56c-.91.61-2.08.98-3.32.98-2.55 0-4.71-1.72-5.48-4.04H3.11v2.64A9.99 9.99 0 0 0 12 22z"
      />
      <path
        fill="#FBBC05"
        d="M6.52 13.95A5.99 5.99 0 0 1 6.2 12c0-.68.12-1.34.32-1.95V7.41H3.11A9.99 9.99 0 0 0 2 12c0 1.61.39 3.14 1.11 4.59l3.41-2.64z"
      />
      <path
        fill="#4285F4"
        d="M12 6.01c1.47 0 2.79.51 3.83 1.5l2.87-2.87C16.95 3.01 14.7 2 12 2A9.99 9.99 0 0 0 3.11 7.41l3.41 2.64C7.29 7.73 9.45 6.01 12 6.01z"
      />
    </svg>
  );
}

function AppleLogo() {
  return (
    <svg className="h-5 w-5 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09l.01-.01zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
    </svg>
  );
}

export default function AuthModal() {
  const { authOpen, authTab, closeAuth, firebaseReady, notify } = useApp();
  const [tab, setTab] = useState<AuthTab>(authTab);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [appleLoading, setAppleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authOpen) {
      setTab(authTab);
      setError(null);
      setPassword('');
    }
  }, [authOpen, authTab]);

  useEffect(() => {
    if (!authOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeAuth();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [authOpen, closeAuth]);

  if (!authOpen) return null;

  const busy = loading || googleLoading || appleLoading;

  const handleGoogle = async () => {
    setError(null);
    setGoogleLoading(true);
    try {
      const u = await signInWithGoogle();
      notify(`Hoş geldiniz, ${u.displayName}!`, 'success');
      closeAuth();
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleApple = async () => {
    setError(null);
    setAppleLoading(true);
    try {
      const u = await signInWithApple();
      notify(`Hoş geldiniz, ${u.displayName}!`, 'success');
      closeAuth();
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setAppleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setError(null);
    setLoading(true);
    try {
      if (tab === 'register') {
        const u = await registerWithEmail(displayName, email, password);
        notify(`Hesabınız oluşturuldu. Hoş geldiniz, ${u.displayName}!`, 'success');
      } else {
        const u = await loginWithEmail(email, password);
        notify(`Tekrar hoş geldiniz, ${u.displayName}!`, 'success');
      }
      closeAuth();
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (!email.trim()) {
      setError('Şifre sıfırlama bağlantısı için önce e-posta adresinizi yazın.');
      return;
    }
    setError(null);
    try {
      await resetUserPassword(email);
      notify('Şifre sıfırlama bağlantısı e-posta adresinize gönderildi.', 'success');
    } catch (err) {
      setError(friendlyAuthError(err));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={closeAuth} />
      <div className="relative max-h-[92vh] w-full max-w-md animate-fade-in overflow-y-auto rounded-2xl border border-stone-700/80 bg-stone-900 shadow-2xl shadow-black/70 thin-scroll">
        <div className="h-1 bg-gradient-to-r from-amber-300 via-amber-500 to-orange-600" />

        <div className="p-6">
          {/* Başlık */}
          <div className="mb-5 flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-bold text-stone-50">
                {tab === 'login' ? 'Giriş Yap' : 'Yeni Hesap Oluştur'}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-stone-400">
                Özel konuklarla söyleşi yapmak, gazete baskısı almak ve eserlerinizi dışa aktarmak için giriş yapın.
              </p>
            </div>
            <button
              onClick={closeAuth}
              className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-800 hover:text-stone-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Sekme Seçici */}
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl border border-stone-800 bg-stone-950/70 p-1">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-medium transition ${
                tab === 'login'
                  ? 'bg-stone-800 text-amber-200 shadow-sm ring-1 ring-amber-500/30'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              <LogIn className="h-4 w-4" /> Giriş Yap
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-medium transition ${
                tab === 'register'
                  ? 'bg-stone-800 text-amber-200 shadow-sm ring-1 ring-amber-500/30'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              <UserPlus className="h-4 w-4" /> Kayıt Ol
            </button>
          </div>

          {/* Sosyal Giriş Butonları: Google & Apple */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleGoogle}
              disabled={busy}
              className="flex w-full items-center justify-center gap-3 rounded-xl border border-stone-600/80 bg-white px-4 py-2.5 text-sm font-semibold text-stone-900 shadow-md transition hover:bg-stone-100 disabled:opacity-60"
            >
              {googleLoading ? <Loader2 className="h-5 w-5 animate-spin text-stone-700" /> : <GoogleLogo />}
              <span>Google ile {tab === 'login' ? 'Giriş Yap' : 'Devam Et'}</span>
            </button>

            <button
              type="button"
              onClick={handleApple}
              disabled={busy}
              className="flex w-full items-center justify-center gap-3 rounded-xl border border-stone-700 bg-black px-4 py-2.5 text-sm font-semibold text-white shadow-md transition hover:bg-stone-950 disabled:opacity-60"
            >
              {appleLoading ? <Loader2 className="h-5 w-5 animate-spin text-stone-300" /> : <AppleLogo />}
              <span>Apple ile {tab === 'login' ? 'Giriş Yap' : 'Devam Et'}</span>
            </button>
          </div>

          {/* Ayırıcı */}
          <div className="my-5 flex items-center gap-3 text-xs text-stone-500">
            <span className="h-px flex-1 bg-stone-800" />
            <span>veya e-posta ile</span>
            <span className="h-px flex-1 bg-stone-800" />
          </div>

          {/* E-posta & Şifre Formu */}
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {tab === 'register' && (
              <div>
                <label className="label" htmlFor="auth-name">
                  <UserIcon className="h-3.5 w-3.5" /> Ad Soyad
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Örn: Ayşe Yılmaz"
                  className="field"
                />
              </div>
            )}

            <div>
              <label className="label" htmlFor="auth-email">
                <Mail className="h-3.5 w-3.5" /> E-posta Adresi
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ornek@eposta.com"
                autoComplete="email"
                className="field"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="label" htmlFor="auth-password">
                  <Lock className="h-3.5 w-3.5" /> Şifre
                </label>
                {tab === 'login' && firebaseReady && (
                  <button
                    type="button"
                    onClick={handleResetPassword}
                    className="mb-1.5 text-xs text-amber-400 hover:text-amber-300"
                  >
                    Şifremi Unuttum
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="En az 6 karakter"
                  autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                  className="field pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-200"
                >
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-xs leading-relaxed text-red-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                <span>{error}</span>
              </div>
            )}

            <button type="submit" disabled={busy} className="btn-primary w-full py-2.5 text-sm">
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : tab === 'login' ? (
                <LogIn className="h-4 w-4" />
              ) : (
                <UserPlus className="h-4 w-4" />
              )}
              <span>{tab === 'login' ? 'Giriş Yap' : 'Kayıt Ol'}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
