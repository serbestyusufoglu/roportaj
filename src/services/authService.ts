import { deleteApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  OAuthProvider,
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
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getFirestore,
  onSnapshot,
  setDoc,
  updateDoc,
  type Firestore,
} from 'firebase/firestore';
import type { AppUser, AuthProviderType, UserRole, UserStatus } from '../types';
import { uid } from '../utils/helpers';

export const SUPER_ADMIN_EMAIL = 'serbestyusufoglu@gmail.com';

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
const REGISTRY_CACHE_KEY = 'zaman-kalemi:user-registry';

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
let cachedDb: Firestore | null = null;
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
  cachedDb = null;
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

function ensureFirebase(): { auth: Auth; db: Firestore } | null {
  const cfg = getActiveFirebaseConfig();
  if (!cfg) return null;
  const hash = `${cfg.projectId}:${cfg.apiKey}:${cfg.appId}`;
  if (cachedAuth && cachedDb && cachedConfigHash === hash) {
    return { auth: cachedAuth, db: cachedDb };
  }

  const existing = getApps().find((a) => a.name === 'zaman-kalemi-auth');
  cachedApp = existing ?? initializeApp(cfg, 'zaman-kalemi-auth');
  cachedAuth = getAuth(cachedApp);
  cachedAuth.languageCode = 'tr';
  cachedDb = getFirestore(cachedApp);
  cachedConfigHash = hash;
  return { auth: cachedAuth, db: cachedDb };
}

export function isSuperAdminEmail(email?: string | null): boolean {
  return (email || '').trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

function detectProvider(user: User): AuthProviderType {
  if (user.providerData.some((p) => p.providerId === 'apple.com')) return 'apple';
  if (user.providerData.some((p) => p.providerId === 'google.com')) return 'google';
  return 'password';
}

/* -------------------------------------------------------------------------- */
/*                  Kullanıcı Kayıt Defteri (Firestore + Yerel)               */
/* -------------------------------------------------------------------------- */

function getLocalRegistry(): Record<string, AppUser> {
  try {
    const raw = localStorage.getItem(REGISTRY_CACHE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, AppUser>) : {};
  } catch {
    return {};
  }
}

function saveToLocalRegistry(user: AppUser): void {
  try {
    const reg = getLocalRegistry();
    reg[user.uid] = user;
    localStorage.setItem(REGISTRY_CACHE_KEY, JSON.stringify(reg));
  } catch {
    /* yok say */
  }
}

function removeFromLocalRegistry(targetUid: string): void {
  try {
    const reg = getLocalRegistry();
    delete reg[targetUid];
    localStorage.setItem(REGISTRY_CACHE_KEY, JSON.stringify(reg));
  } catch {
    /* yok say */
  }
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const clean = {} as Record<string, unknown>;
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) clean[k] = v;
  }
  return clean as T;
}

/**
 * Giriş yapan Firebase kullanıcısını Firestore `users/{uid}` koleksiyonu ile senkronize eder,
 * rol ve engellenme (`blocked`) durumunu doğrular.
 */
async function syncFirebaseUserProfile(fbUser: User, preferredName?: string): Promise<AppUser> {
  const fb = ensureFirebase();
  const email = (fbUser.email || '').trim().toLowerCase();
  const fallbackName = preferredName?.trim() || fbUser.displayName || (email ? email.split('@')[0] : 'Üye');
  const provider = detectProvider(fbUser);
  const now = Date.now();
  const localReg = getLocalRegistry();
  const localExisting = localReg[fbUser.uid];

  let existingDoc: Partial<AppUser> | null = null;
  if (fb) {
    try {
      const snap = await getDoc(doc(fb.db, 'users', fbUser.uid));
      if (snap.exists()) {
        existingDoc = snap.data() as Partial<AppUser>;
      }
    } catch {
      /* Firestore henüz etkinleştirilmemişse yerel kaydı kullan */
    }
  }

  const prev = existingDoc ?? localExisting;
  const role: UserRole = isSuperAdminEmail(email) ? 'admin' : (prev?.role ?? 'member');
  const status: UserStatus = isSuperAdminEmail(email) ? 'active' : (prev?.status ?? 'active');

  if (status === 'blocked') {
    if (fb) {
      await signOut(fb.auth).catch(() => {});
    }
    throw new Error('auth/user-blocked');
  }

  const profile: AppUser = {
    uid: fbUser.uid,
    email,
    displayName: preferredName?.trim() || prev?.displayName || fallbackName,
    photoURL: fbUser.photoURL || prev?.photoURL || undefined,
    provider,
    role,
    status,
    createdAt: prev?.createdAt ?? now,
    lastLoginAt: now,
    notes: prev?.notes,
  };

  saveToLocalRegistry(profile);

  if (fb) {
    try {
      if (existingDoc) {
        await updateDoc(
          doc(fb.db, 'users', fbUser.uid),
          stripUndefined({
            lastLoginAt: now,
            displayName: profile.displayName,
            email: profile.email,
            photoURL: profile.photoURL ?? null,
            provider: profile.provider,
            ...(isSuperAdminEmail(email) ? { role: 'admin', status: 'active' } : {}),
          }),
        );
      } else {
        await setDoc(doc(fb.db, 'users', fbUser.uid), stripUndefined({ ...profile }));
      }
    } catch {
      /* Firestore yazma izni/veritabanı henüz açılmadıysa sessizce yerel kayıtta tut */
    }
  }

  return profile;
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
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AppUser;
    const reg = getLocalRegistry()[parsed.uid];
    if (reg?.status === 'blocked' && !isSuperAdminEmail(parsed.email)) {
      localStorage.removeItem(LOCAL_SESSION_KEY);
      return null;
    }
    return {
      ...parsed,
      role: isSuperAdminEmail(parsed.email) ? 'admin' : (reg?.role ?? parsed.role ?? 'member'),
      status: reg?.status ?? parsed.status ?? 'active',
    };
  } catch {
    return null;
  }
}

function setLocalSession(user: AppUser | null): void {
  if (user) {
    localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(user));
    saveToLocalRegistry(user);
  } else {
    localStorage.removeItem(LOCAL_SESSION_KEY);
  }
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
  const fb = ensureFirebase();
  if (fb) {
    firebaseUnsubscribe = onAuthStateChanged(fb.auth, async (fbUser) => {
      if (fbUser) {
        try {
          const profile = await syncFirebaseUserProfile(fbUser);
          emitUser(profile);
        } catch {
          emitUser(null);
        }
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
    const fb = ensureFirebase();
    if (fb?.auth.currentUser) {
      void syncFirebaseUserProfile(fb.auth.currentUser)
        .then(callback)
        .catch(() => callback(null));
    } else {
      callback(getLocalSession());
    }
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
  const fb = ensureFirebase();
  if (!fb) throw new FirebaseNotConfiguredError();

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(fb.auth, provider);
  const profile = await syncFirebaseUserProfile(cred.user);
  emitUser(profile);
  return profile;
}

/** Apple ile Giriş (Firebase OAuth Popup). */
export async function signInWithApple(): Promise<AppUser> {
  const fb = ensureFirebase();
  if (!fb) throw new FirebaseNotConfiguredError();

  const provider = new OAuthProvider('apple.com');
  provider.addScope('email');
  provider.addScope('name');
  provider.setCustomParameters({ locale: 'tr' });
  const cred = await signInWithPopup(fb.auth, provider);
  const profile = await syncFirebaseUserProfile(cred.user);
  emitUser(profile);
  return profile;
}

/** E-posta ve şifre ile yeni kayıt oluşturur. */
export async function registerWithEmail(displayName: string, email: string, password: string): Promise<AppUser> {
  const cleanName = displayName.trim();
  const cleanEmail = email.trim().toLowerCase();
  if (password.length < 6) {
    throw new Error('auth/weak-password');
  }

  const fb = ensureFirebase();
  if (fb) {
    const cred = await createUserWithEmailAndPassword(fb.auth, cleanEmail, password);
    if (cleanName) {
      await updateProfile(cred.user, { displayName: cleanName });
    }
    const profile = await syncFirebaseUserProfile(cred.user, cleanName);
    emitUser(profile);
    return profile;
  }

  const accounts = getLocalAccounts();
  if (accounts.some((a) => a.email === cleanEmail)) {
    throw new Error('auth/email-already-in-use');
  }
  const passwordHash = await hashPassword(password);
  const now = Date.now();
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
    role: isSuperAdminEmail(newAcc.email) ? 'admin' : 'member',
    status: 'active',
    createdAt: now,
    lastLoginAt: now,
  };
  setLocalSession(sessionUser);
  return sessionUser;
}

/** E-posta ve şifre ile giriş yapar. */
export async function loginWithEmail(email: string, password: string): Promise<AppUser> {
  const cleanEmail = email.trim().toLowerCase();
  const fb = ensureFirebase();

  if (fb) {
    const cred = await signInWithEmailAndPassword(fb.auth, cleanEmail, password);
    const profile = await syncFirebaseUserProfile(cred.user);
    emitUser(profile);
    return profile;
  }

  const accounts = getLocalAccounts();
  const found = accounts.find((a) => a.email === cleanEmail);
  const passwordHash = await hashPassword(password);
  if (!found || found.passwordHash !== passwordHash) {
    throw new Error('auth/invalid-credential');
  }
  const prev = getLocalRegistry()[found.uid];
  if (prev?.status === 'blocked' && !isSuperAdminEmail(found.email)) {
    throw new Error('auth/user-blocked');
  }
  const now = Date.now();
  const sessionUser: AppUser = {
    uid: found.uid,
    email: found.email,
    displayName: prev?.displayName || found.displayName,
    provider: 'local',
    role: isSuperAdminEmail(found.email) ? 'admin' : (prev?.role ?? 'member'),
    status: 'active',
    createdAt: prev?.createdAt ?? now,
    lastLoginAt: now,
    notes: prev?.notes,
  };
  setLocalSession(sessionUser);
  return sessionUser;
}

export async function resetUserPassword(email: string): Promise<void> {
  const fb = ensureFirebase();
  if (!fb) throw new FirebaseNotConfiguredError();
  await sendPasswordResetEmail(fb.auth, email.trim());
}

export async function logoutUser(): Promise<void> {
  const fb = ensureFirebase();
  if (fb) {
    try {
      await signOut(fb.auth);
    } catch {
      /* yok say */
    }
  }
  setLocalSession(null);
}

/* -------------------------------------------------------------------------- */
/*                     Admin Kullanıcı Yönetim Servisleri                     */
/* -------------------------------------------------------------------------- */

export type FirestoreSyncState = 'connected' | 'local-only' | 'loading';

function sortUsers(list: AppUser[]): AppUser[] {
  return [...list].sort((a, b) => (b.lastLoginAt ?? b.createdAt ?? 0) - (a.lastLoginAt ?? a.createdAt ?? 0));
}

/**
 * Kayıtlı tüm üyeleri gerçek zamanlı (Firestore `onSnapshot` + yerel önbellek) dinler.
 */
export function subscribeToManagedUsers(
  onUsers: (users: AppUser[]) => void,
  onSyncState?: (state: FirestoreSyncState) => void,
): () => void {
  const emitFromLocal = () => {
    onUsers(sortUsers(Object.values(getLocalRegistry())));
  };

  const fb = ensureFirebase();
  if (!fb) {
    onSyncState?.('local-only');
    emitFromLocal();
    return () => {};
  }

  onSyncState?.('loading');
  const unsub = onSnapshot(
    collection(fb.db, 'users'),
    (snapshot) => {
      const merged: Record<string, AppUser> = { ...getLocalRegistry() };
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as AppUser;
        const email = (data.email || '').toLowerCase();
        merged[docSnap.id] = {
          ...data,
          uid: docSnap.id,
          role: isSuperAdminEmail(email) ? 'admin' : (data.role ?? 'member'),
          status: isSuperAdminEmail(email) ? 'active' : (data.status ?? 'active'),
        };
      });
      try {
        localStorage.setItem(REGISTRY_CACHE_KEY, JSON.stringify(merged));
      } catch {
        /* yok say */
      }
      onSyncState?.('connected');
      onUsers(sortUsers(Object.values(merged)));
    },
    () => {
      onSyncState?.('local-only');
      emitFromLocal();
    },
  );

  return unsub;
}

export async function adminSetUserRole(target: AppUser, role: UserRole): Promise<void> {
  if (isSuperAdminEmail(target.email)) {
    throw new Error('Kurucu yöneticinin yetkisi değiştirilemez.');
  }
  const now = Date.now();
  const updated: AppUser = {
    ...target,
    role,
    createdAt: target.createdAt ?? now,
    lastLoginAt: target.lastLoginAt ?? now,
  };
  saveToLocalRegistry(updated);

  const fb = ensureFirebase();
  if (fb) {
    await updateDoc(doc(fb.db, 'users', target.uid), { role }).catch(async () => {
      await setDoc(doc(fb.db, 'users', target.uid), stripUndefined({ ...updated }), { merge: true }).catch(() => {});
    });
  }
}

export async function adminSetUserStatus(target: AppUser, status: UserStatus): Promise<void> {
  if (isSuperAdminEmail(target.email)) {
    throw new Error('Kurucu yönetici askıya alınamaz.');
  }
  const now = Date.now();
  const updated: AppUser = {
    ...target,
    status,
    createdAt: target.createdAt ?? now,
    lastLoginAt: target.lastLoginAt ?? now,
  };
  saveToLocalRegistry(updated);

  const fb = ensureFirebase();
  if (fb) {
    await updateDoc(doc(fb.db, 'users', target.uid), { status }).catch(async () => {
      await setDoc(doc(fb.db, 'users', target.uid), stripUndefined({ ...updated }), { merge: true }).catch(() => {});
    });
  }
}

export async function adminUpdateUserDetails(
  target: AppUser,
  updates: { displayName: string; notes?: string },
): Promise<void> {
  const now = Date.now();
  const cleanName = updates.displayName.trim() || target.displayName;
  const cleanNotes = updates.notes?.trim() || undefined;
  const updated: AppUser = {
    ...target,
    displayName: cleanName,
    notes: cleanNotes,
    createdAt: target.createdAt ?? now,
    lastLoginAt: target.lastLoginAt ?? now,
  };
  saveToLocalRegistry(updated);

  const fb = ensureFirebase();
  if (fb) {
    await setDoc(
      doc(fb.db, 'users', target.uid),
      { ...stripUndefined({ ...updated }), notes: cleanNotes ?? null },
      { merge: true },
    ).catch(() => {});
  }
}

export async function adminDeleteUserRecord(target: AppUser): Promise<void> {
  if (isSuperAdminEmail(target.email)) {
    throw new Error('Kurucu yönetici kaydı silinemez.');
  }
  removeFromLocalRegistry(target.uid);
  const accounts = getLocalAccounts().filter((a) => a.uid !== target.uid);
  localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(accounts));

  const fb = ensureFirebase();
  if (fb) {
    await deleteDoc(doc(fb.db, 'users', target.uid)).catch(() => {});
  }
}

export function friendlyAuthError(error: unknown): string {
  if (error instanceof FirebaseNotConfiguredError) {
    return 'Kimlik doğrulama servisi şu an yapılandırılmamış.';
  }
  const raw =
    error instanceof Error
      ? `${error.name} ${error.message} ${(error as { code?: string }).code ?? ''}`
      : String(error ?? '');
  const msg = raw.toLowerCase();

  if (msg.includes('auth/user-blocked') || msg.includes('auth/user-disabled')) {
    return 'Bu hesap yönetici tarafından askıya alınmıştır. Lütfen site yöneticisiyle iletişime geçin.';
  }
  if (msg.includes('auth/configuration-not-found') || msg.includes('configuration_not_found')) {
    return 'Kimlik doğrulama servisi henüz başlatılmamış. Lütfen yönetici panelinden giriş sağlayıcılarını kontrol edin.';
  }
  if (msg.includes('auth/unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'alan-adiniz.vercel.app';
    return `Bu alan adı (${host}) henüz yetkilendirilmemiş. Firebase Authorized domains listesine "${host}" adresini ekleyin.`;
  }
  if (msg.includes('auth/operation-not-allowed')) {
    return 'Seçtiğiniz giriş yöntemi (Apple / Google / E-posta) henüz Firebase Authentication → Sign-in method bölümünde etkinleştirilmemiş.';
  }
  if (msg.includes('auth/popup-closed-by-user') || msg.includes('auth/cancelled-popup-request')) {
    return 'Giriş penceresi işlem tamamlanmadan kapatıldı.';
  }
  if (msg.includes('auth/popup-blocked')) {
    return 'Tarayıcınız açılır pencereyi (popup) engelledi. Lütfen bu site için açılır pencerelere izin verip tekrar deneyin.';
  }
  if (msg.includes('auth/account-exists-with-different-credential')) {
    return 'Bu e-posta adresi farklı bir giriş yöntemiyle (ör. Google veya E-posta) kaydedilmiş. Lütfen o yöntemle giriş yapın.';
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
  const code = (error as { code?: string })?.code;
  return `Kimlik doğrulama sırasında bir sorun oluştu${code ? ` (${code})` : ''}. Lütfen tekrar deneyin.`;
}
