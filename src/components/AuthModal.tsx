import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogIn,
  Mail,
  Settings2,
  Trash2,
  User as UserIcon,
  UserPlus,
  X,
} from 'lucide-react';
import { useApp, type AuthTab } from '../context/AppContext';
import {
  FirebaseNotConfiguredError,
  clearStoredFirebaseConfig,
  friendlyAuthError,
  getEnvFirebaseConfig,
  getStoredFirebaseConfig,
  loginWithEmail,
  parseFirebaseConfigSnippet,
  registerWithEmail,
  resetUserPassword,
  saveFirebaseConfig,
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

export default function AuthModal() {
  const { authOpen, authTab, closeAuth, firebaseReady, refreshFirebaseReady, notify } = useApp();
  const [tab, setTab] = useState<AuthTab>(authTab);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showConfig, setShowConfig] = useState(false);
  const [configInput, setConfigInput] = useState('');

  useEffect(() => {
    if (authOpen) {
      setTab(authTab);
      setError(null);
      setPassword('');
      const stored = getStoredFirebaseConfig();
      setConfigInput(stored ? JSON.stringify(stored, null, 2) : '');
      setShowConfig(false);
    }
  }, [authOpen, authTab]);

  useEffect(() => {
    if (!authOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeAuth();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [authOpen, closeAuth]);

  if (!authOpen) return null;

  const handleGoogle = async () => {
    setError(null);
    setGoogleLoading(true);
    try {
      const u = await signInWithGoogle();
      notify(`Hoş geldiniz, ${u.displayName}!`, 'success');
      closeAuth();
    } catch (err) {
      setError(friendlyAuthError(err));
      if (err instanceof FirebaseNotConfiguredError) {
        setShowConfig(true);
      }
    } finally {
      setGoogleLoading(false);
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
    if (!firebaseReady) {
      setError('Şifre sıfırlama e-postası için Firebase bağlantısı gereklidir.');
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

  const handleSaveFirebaseConfig = async () => {
    const parsed = parseFirebaseConfigSnippet(configInput);
    if (!parsed) {
      setError(
        'Geçerli bir Firebase Web yapılandırması bulunamadı. Firebase Console\'daki "const firebaseConfig = { ... }" kodunu olduğu gibi yapıştırın.',
      );
      return;
    }
    await saveFirebaseConfig(parsed);
    refreshFirebaseReady();
    setError(null);
    setShowConfig(false);
    notify('Firebase bağlantısı kaydedildi! Artık Google ile giriş yapabilirsiniz.', 'success');
  };

  const handleClearFirebaseConfig = async () => {
    await clearStoredFirebaseConfig();
    setConfigInput('');
    refreshFirebaseReady();
    notify('Kayıtlı Firebase yapılandırması kaldırıldı.', 'info');
  };

  const hostname = typeof window !== 'undefined' ? window.location.hostname : 'roportaj-zeta.vercel.app';
  const hasEnvFb = Boolean(getEnvFirebaseConfig());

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
              <p className="mt-1 text-xs text-stone-400">
                Hikâyelerinizi ve gazete eklerinizi kişisel arşivinizde saklayın.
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

          {/* Google ile Giriş Yap */}
          <button
            type="button"
            onClick={handleGoogle}
            disabled={googleLoading || loading}
            className="flex w-full items-center justify-center gap-3 rounded-xl border border-stone-600/80 bg-white px-4 py-2.5 text-sm font-semibold text-stone-900 shadow-md transition hover:bg-stone-100 disabled:opacity-60"
          >
            {googleLoading ? <Loader2 className="h-5 w-5 animate-spin text-stone-700" /> : <GoogleLogo />}
            <span>Google ile {tab === 'login' ? 'Giriş Yap' : 'Devam Et'}</span>
          </button>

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

            <button type="submit" disabled={loading || googleLoading} className="btn-primary w-full py-2.5 text-sm">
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

          {/* Firebase / Google OAuth Bağlantı Durumu & Ayar Çekmecesi */}
          <div className="mt-5 border-t border-stone-800 pt-4">
            <button
              type="button"
              onClick={() => setShowConfig((v) => !v)}
              className="flex w-full items-center justify-between text-xs text-stone-400 hover:text-stone-200"
            >
              <span className="flex items-center gap-2">
                <Settings2 className="h-3.5 w-3.5 text-amber-400" />
                <span>Google / Firebase Bağlantısı</span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    firebaseReady
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-amber-500/15 text-amber-300'
                  }`}
                >
                  {firebaseReady ? (
                    <>
                      <CheckCircle2 className="h-2.5 w-2.5" /> Aktif
                    </>
                  ) : (
                    'Yapılandır'
                  )}
                </span>
              </span>
              {showConfig ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>

            {showConfig && (
              <div className="mt-3 animate-fade-in space-y-2.5 rounded-xl border border-stone-800 bg-stone-950/70 p-3.5 text-xs text-stone-300">
                <p className="leading-relaxed text-stone-400">
                  {hasEnvFb
                    ? 'Sunucuda tanımlı Firebase bağlantısı aktif. İsterseniz aşağıya farklı bir Firebase Web yapılandırması yapıştırabilirsiniz.'
                    : 'Google ile giriş penceresini etkinleştirmek için Firebase Console → Project Settings → Your apps (Web) bölümündeki "firebaseConfig" kodunu aşağıya yapıştırın:'}
                </p>

                <ol className="list-decimal space-y-1 pl-4 text-[11px] text-stone-400">
                  <li>
                    <a
                      href="https://console.firebase.google.com/"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-amber-400 hover:underline"
                    >
                      Firebase Console <ExternalLink className="h-3 w-3" />
                    </a>{' '}
                    üzerinde <strong>Authentication → Sign-in method</strong> içinden <strong>Google</strong> ve{' '}
                    <strong>Email/Password</strong> sağlayıcılarını açın.
                  </li>
                  <li>
                    <strong>Authentication → Settings → Authorized domains</strong> listesine{' '}
                    <code className="rounded bg-stone-800 px-1 text-amber-200">{hostname}</code> adresini ekleyin.
                  </li>
                  <li>Web uygulaması <code>firebaseConfig</code> kodunu aşağıya yapıştırıp kaydedin.</li>
                </ol>

                <textarea
                  rows={5}
                  value={configInput}
                  onChange={(e) => setConfigInput(e.target.value)}
                  placeholder={`const firebaseConfig = {\n  apiKey: "AIza...",\n  authDomain: "proje.firebaseapp.com",\n  projectId: "proje",\n  appId: "1:123:web:abc"\n};`}
                  spellCheck={false}
                  className="field font-mono text-[11px]"
                />

                <div className="flex items-center justify-between gap-2 pt-1">
                  {getStoredFirebaseConfig() ? (
                    <button
                      type="button"
                      onClick={handleClearFirebaseConfig}
                      className="btn px-2.5 py-1.5 text-xs text-red-300 hover:bg-red-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Kaldır
                    </button>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    onClick={handleSaveFirebaseConfig}
                    disabled={!configInput.trim()}
                    className="btn-primary px-3 py-1.5 text-xs"
                  >
                    Firebase Bağlantısını Kaydet
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
