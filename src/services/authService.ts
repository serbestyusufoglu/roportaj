import { deleteApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type Auth,
  type User,
} from 'firebase/auth';
import type { AppUser } from '../types';
import { uid } from '../utils/helpers';

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
}

const FB_CONFIG_KEY = 'zaman-kalemi:firebase-config';
const LOCAL_USERS_KEY = 'zaman-kalemi:local-users';
const LOCAL_SESSION_KEY = 'zaman-kalemi:local-session';

interface LocalAccount {
  uid: string;
  email: string;
  displayName: string;
  passwordHash: string;
}

type AuthListener = (user: AppUser | null) => void;
const listeners = new Set<AuthListener>();

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedConfigHash = '';
let firebaseUnsubscribe: (() => void) | null = null;

/* -------------------------------------------------------------------------- */
/*                        Firebase yapılandırma yönetimi                      */
/* -------------------------------------------------------------------------- */

export function getEnvFirebaseConfig(): FirebaseWebConfig | null {
  const apiKey = (import.meta.env.VITE_FIREBASE_API_KEY || '').trim();
  const authDomain = (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '').trim();
  const projectId = (import.meta.env.VITE_FIREBASE_PROJECT_ID || '').trim();
  const appId = (import.meta.env.VITE_FIREBASE_APP_ID || '').trim();
  if (!apiKey || !authDomain || !projectId || !appId) return null;
  return {
    apiKey,
    authDomain,
    projectId,
    storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '').trim() || undefined,
    messagingSenderId: (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim() || undefined,
    appId,
  };
}

export function getStoredFirebaseConfig(): FirebaseWebConfig | null {
  try {
    const raw = localStorage.getItem(FB_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FirebaseWebConfig>;
    if (!parsed.apiKey || !parsed.authDomain || !parsed.projectId || !parsed.appId) return null;
    return parsed as FirebaseWebConfig;
  } catch {
    return null;
  }
}

export function getActiveFirebaseConfig(): FirebaseWebConfig | null {
  return getStoredFirebaseConfig() || getEnvFirebaseConfig();
}

export function isFirebaseConfigured(): boolean {
  return getActiveFirebaseConfig() !== null;
}

/**
 * Firebase Console'dan kopyalanan `const firebaseConfig = { ... }` JavaScript kodunu
 * veya doğrudan JSON metnini otomatik ayrıştırır.
 */
export function parseFirebaseConfigSnippet(snippet: string): FirebaseWebConfig | null {
  const text = snippet.trim();
  if (!text) return null;

  try {
    const json = JSON.parse(text) as Partial<FirebaseWebConfig>;
    if (json.apiKey && json.authDomain && json.projectId && json.appId) {
      return {
        apiKey: json.apiKey.trim(),
        authDomain: json.authDomain.trim(),
        projectId: json.projectId.trim(),
        storageBucket: json.storageBucket?.trim(),
        messagingSenderId: json.messagingSenderId?.trim(),
        appId: json.appId.trim(),
      };
    }
  } catch {
    /* JS snippet olarak ayrıştırmaya devam et */
  }

  const pick = (key: string): string | undefined => {
    const re = new RegExp(`${key}\\s*:\\s*["'\`]([^"'\`]+)["'\`]`);
    return text.match(re)?.[1]?.trim();
  };

  const apiKey = pick('apiKey');
  const authDomain = pick('authDomain');
  const projectId = pick('projectId');
  const appId = pick('appId');

  if (!apiKey || !authDomain || !projectId || !appId) return null;

  return {
    apiKey,
    authDomain,
    projectId,
    storageBucket: pick('storageBucket'),
    messagingSenderId: pick('messagingSenderId'),
    appId,
  };
}

export async function saveFirebaseConfig(config: FirebaseWebConfig): Promise<void> {
  localStorage.setItem(FB_CONFIG_KEY, JSON.stringify(config));
  await resetFirebaseInstance();
  bindAuthWatcher();
}

export async function clearStoredFirebaseConfig(): Promise<void> {
  localStorage.removeItem(FB_CONFIG_KEY);
  await resetFirebaseInstance();
  bindAuthWatcher();
}

async function resetFirebaseInstance(): Promise<void> {
  if (firebaseUnsubscribe) {
    firebaseUnsubscribe();
    firebaseUnsubscribe = null;
  }
  cachedAuth = null;
  cachedConfigHash = '';
  if (cachedApp) {
    try {
      await deleteApp(cachedApp);
    } catch {
      /* yok say */
    }
    cachedApp = null;
  }
}

function ensureFirebaseAuth(): Auth | null {
  const cfg = getActiveFirebaseConfig();
  if (!cfg) return null;
  const hash = `${cfg.projectId}:${cfg.apiKey}:${cfg.appId}`;
  if (cachedAuth && cachedConfigHash === hash) return cachedAuth;

  const existing = getApps().find((a) => a.name === 'zaman-kalemi-auth');
  cachedApp = existing ?? initializeApp(cfg, 'zaman-kalemi-auth');
  cachedAuth = getAuth(cachedApp);
  cachedAuth.languageCode = 'tr';
  cachedConfigHash = hash;
  return cachedAuth;
}

function mapFirebaseUser(user: User): AppUser {
  const isGoogle = user.providerData.some((p) => p.providerId === 'google.com');
  const fallbackName = user.email ? user.email.split('@')[0] : 'Okur';
  return {
    uid: user.uid,
    email: user.email || '',
    displayName: user.displayName || fallbackName,
    photoURL: user.photoURL || undefined,
    provider: isGoogle ? 'google' : 'password',
  };
}

/* -------------------------------------------------------------------------- */
/*              Yerel hesap yedeği (Firebase henüz bağlanmadıysa)             */
/* -------------------------------------------------------------------------- */

async function hashPassword(password: string): Promise<string> {
  const bytes = new TextEncoder().encode(`zk-salt:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function getLocalAccounts(): LocalAccount[] {
  try {
    const raw = localStorage.getItem(LOCAL_USERS_KEY);
    return raw ? (JSON.parse(raw) as LocalAccount[]) : [];
  } catch {
    return [];
  }
}

function getLocalSession(): AppUser | null {
  try {
    const raw = localStorage.getItem(LOCAL_SESSION_KEY);
    return raw ? (JSON.parse(raw) as AppUser) : null;
  } catch {
    return null;
  }
}

function setLocalSession(user: AppUser | null): void {
  if (user) localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(user));
  else localStorage.removeItem(LOCAL_SESSION_KEY);
  emitUser(user);
}

function emitUser(user: AppUser | null): void {
  listeners.forEach((cb) => cb(user));
}

/* -------------------------------------------------------------------------- */
/*                           Oturum izleyici & API                            */
/* -------------------------------------------------------------------------- */

function bindAuthWatcher(): void {
  if (firebaseUnsubscribe) {
    firebaseUnsubscribe();
    firebaseUnsubscribe = null;
  }
  const auth = ensureFirebaseAuth();
  if (auth) {
    firebaseUnsubscribe = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser) {
        emitUser(mapFirebaseUser(fbUser));
      } else {
        emitUser(getLocalSession());
      }
    });
  } else {
    emitUser(getLocalSession());
  }
}

export function subscribeToAuth(callback: AuthListener): () => void {
  listeners.add(callback);
  if (listeners.size === 1) {
    bindAuthWatcher();
  } else {
    const auth = ensureFirebaseAuth();
    if (auth?.currentUser) callback(mapFirebaseUser(auth.currentUser));
    else callback(getLocalSession());
  }
  return () => {
    listeners.delete(callback);
  };
}

export class FirebaseNotConfiguredError extends Error {
  constructor() {
    super('FIREBASE_NOT_CONFIGURED');
    this.name = 'FirebaseNotConfiguredError';
  }
}

/** Google ile Giriş (Firebase Popup). */
export async function signInWithGoogle(): Promise<AppUser> {
  const auth = ensureFirebaseAuth();
  if (!auth) throw new FirebaseNotConfiguredError();

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  const mapped = mapFirebaseUser(cred.user);
  emitUser(mapped);
  return mapped;
}

/** E-posta ve şifre ile yeni kayıt oluşturur. */
export async function registerWithEmail(displayName: string, email: string, password: string): Promise<AppUser> {
  const cleanName = displayName.trim();
  const cleanEmail = email.trim().toLowerCase();
  if (password.length < 6) {
    throw new Error('auth/weak-password');
  }

  const auth = ensureFirebaseAuth();
  if (auth) {
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    if (cleanName) {
      await updateProfile(cred.user, { displayName: cleanName });
    }
    const mapped: AppUser = {
      ...mapFirebaseUser(cred.user),
      displayName: cleanName || cred.user.displayName || cleanEmail.split('@')[0],
    };
    emitUser(mapped);
    return mapped;
  }

  // Firebase henüz yapılandırılmadıysa anında yerel hesap oluştur
  const accounts = getLocalAccounts();
  if (accounts.some((a) => a.email === cleanEmail)) {
    throw new Error('auth/email-already-in-use');
  }
  const passwordHash = await hashPassword(password);
  const newAcc: LocalAccount = {
    uid: `local-${uid()}`,
    email: cleanEmail,
    displayName: cleanName || cleanEmail.split('@')[0],
    passwordHash,
  };
  localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify([...accounts, newAcc]));
  const sessionUser: AppUser = {
    uid: newAcc.uid,
    email: newAcc.email,
    displayName: newAcc.displayName,
    provider: 'local',
  };
  setLocalSession(sessionUser);
  return sessionUser;
}

/** E-posta ve şifre ile giriş yapar. */
export async function loginWithEmail(email: string, password: string): Promise<AppUser> {
  const cleanEmail = email.trim().toLowerCase();
  const auth = ensureFirebaseAuth();

  if (auth) {
    const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
    const mapped = mapFirebaseUser(cred.user);
    emitUser(mapped);
    return mapped;
  }

  const accounts = getLocalAccounts();
  const found = accounts.find((a) => a.email === cleanEmail);
  const passwordHash = await hashPassword(password);
  if (!found || found.passwordHash !== passwordHash) {
    throw new Error('auth/invalid-credential');
  }
  const sessionUser: AppUser = {
    uid: found.uid,
    email: found.email,
    displayName: found.displayName,
    provider: 'local',
  };
  setLocalSession(sessionUser);
  return sessionUser;
}

/** Şifre sıfırlama e-postası gönderir (Firebase bağlıysa). */
export async function resetUserPassword(email: string): Promise<void> {
  const auth = ensureFirebaseAuth();
  if (!auth) throw new FirebaseNotConfiguredError();
  await sendPasswordResetEmail(auth, email.trim());
}

export async function logoutUser(): Promise<void> {
  const auth = ensureFirebaseAuth();
  if (auth) {
    try {
      await signOut(auth);
    } catch {
      /* yok say */
    }
  }
  setLocalSession(null);
}

export function friendlyAuthError(error: unknown): string {
  if (error instanceof FirebaseNotConfiguredError) {
    return 'Google ile giriş için Firebase Web yapılandırmasını eklemeniz gerekiyor. Aşağıdaki "Firebase Bağlantısı" bölümünden 30 saniyede etkinleştirebilirsiniz.';
  }
  const raw = error instanceof Error ? `${error.name} ${error.message} ${(error as { code?: string }).code ?? ''}` : String(error ?? '');
  const msg = raw.toLowerCase();

  if (msg.includes('auth/configuration-not-found') || msg.includes('configuration_not_found')) {
    return 'Firebase projenizde Authentication henüz başlatılmamış. Firebase Console → Build → Authentication sayfasında "Get started" butonuna basıp "Google" ve "Email/Password" girişlerini etkinleştirin.';
  }
  if (msg.includes('auth/unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'alan-adiniz.vercel.app';
    return `Bu alan adı (${host}) Firebase projenizde henüz yetkilendirilmemiş. Firebase Console → Authentication → Settings → Authorized domains listesine "${host}" adresini ekleyin.`;
  }
  if (msg.includes('auth/operation-not-allowed')) {
    return 'Bu giriş yöntemi Firebase Console üzerinde henüz açılmamış. Firebase Console → Authentication → Sign-in method bölümünden "Google" ve "Email/Password" sağlayıcılarını etkinleştirin.';
  }
  if (msg.includes('auth/popup-closed-by-user') || msg.includes('auth/cancelled-popup-request')) {
    return 'Google giriş penceresi işlem tamamlanmadan kapatıldı.';
  }
  if (msg.includes('auth/popup-blocked')) {
    return 'Tarayıcınız açılır pencereyi (popup) engelledi. Lütfen bu site için açılır pencerelere izin verip tekrar deneyin.';
  }
  if (msg.includes('auth/email-already-in-use')) {
    return 'Bu e-posta adresiyle zaten bir hesap bulunuyor. "Giriş Yap" sekmesini kullanabilirsiniz.';
  }
  if (msg.includes('auth/invalid-email')) {
    return 'Lütfen geçerli bir e-posta adresi girin.';
  }
  if (msg.includes('auth/weak-password')) {
    return 'Şifreniz en az 6 karakter olmalıdır.';
  }
  if (
    msg.includes('auth/invalid-credential') ||
    msg.includes('auth/wrong-password') ||
    msg.includes('auth/user-not-found')
  ) {
    return 'E-posta adresi veya şifre hatalı. Lütfen bilgilerinizi kontrol edin.';
  }
  if (msg.includes('auth/too-many-requests')) {
    return 'Çok fazla başarısız deneme yapıldı. Lütfen biraz bekleyip tekrar deneyin.';
  }
  if (msg.includes('auth/invalid-api-key') || msg.includes('api-key-not-valid')) {
    return 'Girilen Firebase API anahtarı geçersiz. Lütfen Firebase Web yapılandırmasını kontrol edin.';
  }
  const code = (error as { code?: string })?.code;
  return `Kimlik doğrulama sırasında bir sorun oluştu${code ? ` (${code})` : ''}. Lütfen tekrar deneyin.`;
}
