import { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Check,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  PencilLine,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  adminDeleteUserRecord,
  adminSetUserRole,
  adminSetUserStatus,
  adminUpdateUserDetails,
  getActiveFirebaseConfig,
  isSuperAdminEmail,
  subscribeToManagedUsers,
  type FirestoreSyncState,
} from '../services/authService';
import type { AppUser } from '../types';
import { downloadText } from '../utils/helpers';

type FilterMode = 'all' | 'active' | 'blocked' | 'admins';

const PROVIDER_LABELS: Record<AppUser['provider'], string> = {
  google: 'Google',
  apple: 'Apple',
  password: 'E-posta',
  local: 'E-posta',
};

export default function AdminPanelModal() {
  const { user, adminOpen, closeAdmin, notify } = useApp();
  const [users, setUsers] = useState<AppUser[]>([]);
  const [syncState, setSyncState] = useState<FirestoreSyncState>('loading');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const isAdmin = user?.role === 'admin';

  useEffect(() => {
    if (!adminOpen || !isAdmin) return;
    const unsub = subscribeToManagedUsers(setUsers, setSyncState);
    return unsub;
  }, [adminOpen, isAdmin]);

  useEffect(() => {
    if (!adminOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeAdmin();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [adminOpen, closeAdmin]);

  const stats = useMemo(() => {
    const total = users.length;
    const active = users.filter((u) => u.status !== 'blocked').length;
    const blocked = users.filter((u) => u.status === 'blocked').length;
    const admins = users.filter((u) => u.role === 'admin').length;
    return { total, active, blocked, admins };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    return users.filter((u) => {
      if (filter === 'active' && u.status === 'blocked') return false;
      if (filter === 'blocked' && u.status !== 'blocked') return false;
      if (filter === 'admins' && u.role !== 'admin') return false;
      if (!q) return true;
      return (
        u.displayName.toLocaleLowerCase('tr-TR').includes(q) ||
        u.email.toLocaleLowerCase('tr-TR').includes(q) ||
        (u.notes || '').toLocaleLowerCase('tr-TR').includes(q)
      );
    });
  }, [users, query, filter]);

  if (!adminOpen || !isAdmin) return null;

  const formatDate = (ts?: number) => {
    if (!ts) return '—';
    return new Date(ts).toLocaleDateString('tr-TR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const refreshLocalView = (updater: (prev: AppUser[]) => AppUser[]) => {
    setUsers((prev) => updater(prev));
  };

  const handleToggleStatus = async (target: AppUser) => {
    const nextStatus = target.status === 'blocked' ? 'active' : 'blocked';
    setBusyUid(target.uid);
    try {
      await adminSetUserStatus(target, nextStatus);
      refreshLocalView((prev) => prev.map((u) => (u.uid === target.uid ? { ...u, status: nextStatus } : u)));
      notify(
        nextStatus === 'blocked'
          ? `${target.displayName} askıya alındı.`
          : `${target.displayName} yeniden aktifleştirildi.`,
        'success',
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'İşlem başarısız oldu.', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleRole = async (target: AppUser) => {
    const nextRole = target.role === 'admin' ? 'member' : 'admin';
    setBusyUid(target.uid);
    try {
      await adminSetUserRole(target, nextRole);
      refreshLocalView((prev) => prev.map((u) => (u.uid === target.uid ? { ...u, role: nextRole } : u)));
      notify(
        nextRole === 'admin'
          ? `${target.displayName} yönetici yapıldı.`
          : `${target.displayName} standart üyeye geçirildi.`,
        'success',
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Yetki güncellenemedi.', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const startEdit = (target: AppUser) => {
    setEditingUid(target.uid);
    setEditName(target.displayName);
    setEditNotes(target.notes || '');
  };

  const saveEdit = async (target: AppUser) => {
    setBusyUid(target.uid);
    try {
      await adminUpdateUserDetails(target, { displayName: editName, notes: editNotes });
      refreshLocalView((prev) =>
        prev.map((u) =>
          u.uid === target.uid
            ? { ...u, displayName: editName.trim() || u.displayName, notes: editNotes.trim() || undefined }
            : u,
        ),
      );
      setEditingUid(null);
      notify('Üye bilgileri güncellendi.', 'success');
    } catch {
      notify('Bilgiler kaydedilemedi.', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const handleDelete = async (target: AppUser) => {
    if (!window.confirm(`"${target.displayName}" (${target.email}) üye kaydını silmek istediğinize emin misiniz?`)) {
      return;
    }
    setBusyUid(target.uid);
    try {
      await adminDeleteUserRecord(target);
      refreshLocalView((prev) => prev.filter((u) => u.uid !== target.uid));
      notify('Üye kaydı silindi.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Kayıt silinemedi.', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const exportCsv = () => {
    const header = 'Ad Soyad,E-posta,Giriş Yöntemi,Rol,Durum,Kayıt Tarihi,Son Giriş,Not';
    const rows = users.map((u) =>
      [
        `"${(u.displayName || '').replace(/"/g, '""')}"`,
        `"${u.email}"`,
        PROVIDER_LABELS[u.provider],
        u.role === 'admin' ? 'Yönetici' : 'Üye',
        u.status === 'blocked' ? 'Askıya Alındı' : 'Aktif',
        `"${formatDate(u.createdAt)}"`,
        `"${formatDate(u.lastLoginAt)}"`,
        `"${(u.notes || '').replace(/"/g, '""')}"`,
      ].join(','),
    );
    downloadText([header, ...rows].join('\n'), 'zaman-kalemi-uyeler.csv');
    notify('Üye listesi CSV olarak indirildi.', 'success');
  };

  const projectId = getActiveFirebaseConfig()?.projectId || 'deneme-a3b43';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={closeAdmin} />
      <div className="relative flex max-h-[90vh] w-full max-w-4xl animate-fade-in flex-col overflow-hidden rounded-2xl border border-stone-700/80 bg-stone-900 shadow-2xl shadow-black/80">
        <div className="h-1 bg-gradient-to-r from-emerald-400 via-amber-400 to-orange-500" />

        {/* Üst Başlık */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-amber-500/15 ring-1 ring-amber-500/40">
              <ShieldCheck className="h-6 w-6 text-amber-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-xl font-bold text-stone-50">Yönetim Paneli</h2>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    syncState === 'connected'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : syncState === 'loading'
                        ? 'bg-stone-800 text-stone-400'
                        : 'bg-amber-500/15 text-amber-300'
                  }`}
                >
                  {syncState === 'connected'
                    ? 'Bulut Veritabanı Aktif'
                    : syncState === 'loading'
                      ? 'Senkronize Ediliyor…'
                      : 'Yerel Veritabanı Modu'}
                </span>
              </div>
              <p className="text-xs text-stone-400">
                Kayıt olan kullanıcıları görüntüleyin, yetki verin, askıya alın veya silin.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button onClick={exportCsv} disabled={users.length === 0} className="btn-ghost px-3 py-1.5 text-xs">
              <Download className="h-3.5 w-3.5" /> CSV İndir
            </button>
            <button
              onClick={closeAdmin}
              className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-800 hover:text-stone-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Firestore henüz oluşturulmadıysa tek satırlık kurulum ipucu */}
        {syncState === 'local-only' && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/20 bg-amber-500/10 px-6 py-2.5 text-xs text-amber-200">
            <span>
              Farklı cihazlardan kaydolan tüm üyeleri gerçek zamanlı görmek için Firebase projenizde{' '}
              <strong>Firestore Database</strong> oluşturmanız yeterlidir.
            </span>
            <a
              href={`https://console.firebase.google.com/project/${projectId}/firestore`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-amber-300 underline hover:text-amber-100"
            >
              Firestore'u Etkinleştir <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        )}

        {/* Özet İstatistik Kartları */}
        <div className="grid grid-cols-2 gap-3 border-b border-stone-800 bg-stone-950/50 px-6 py-4 sm:grid-cols-4">
          <div className="rounded-xl border border-stone-800 bg-stone-900/80 p-3">
            <p className="text-[11px] font-medium uppercase tracking-wider text-stone-400">Toplam Üye</p>
            <p className="mt-1 font-display text-2xl font-bold text-stone-50">{stats.total}</p>
          </div>
          <div className="rounded-xl border border-stone-800 bg-stone-900/80 p-3">
            <p className="text-[11px] font-medium uppercase tracking-wider text-emerald-400">Aktif Üye</p>
            <p className="mt-1 font-display text-2xl font-bold text-emerald-300">{stats.active}</p>
          </div>
          <div className="rounded-xl border border-stone-800 bg-stone-900/80 p-3">
            <p className="text-[11px] font-medium uppercase tracking-wider text-red-400">Askıya Alınan</p>
            <p className="mt-1 font-display text-2xl font-bold text-red-300">{stats.blocked}</p>
          </div>
          <div className="rounded-xl border border-stone-800 bg-stone-900/80 p-3">
            <p className="text-[11px] font-medium uppercase tracking-wider text-amber-400">Yöneticiler</p>
            <p className="mt-1 font-display text-2xl font-bold text-amber-300">{stats.admins}</p>
          </div>
        </div>

        {/* Arama ve Filtre Çubuğu */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-800 px-6 py-3">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ad soyad, e-posta veya yönetici notuna göre ara…"
              className="field py-2 pl-9 text-xs"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: `Tümü (${stats.total})` },
                { id: 'active', label: `Aktif (${stats.active})` },
                { id: 'blocked', label: `Askıda (${stats.blocked})` },
                { id: 'admins', label: `Yöneticiler (${stats.admins})` },
              ] as { id: FilterMode; label: string }[]
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  filter === f.id
                    ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-500/40'
                    : 'bg-stone-800/70 text-stone-400 hover:text-stone-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Kullanıcı Listesi */}
        <div className="thin-scroll flex-1 space-y-2.5 overflow-y-auto p-6">
          {filteredUsers.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center text-stone-400">
              <Users className="mb-3 h-9 w-9 text-stone-600" />
              <p className="text-sm font-medium text-stone-300">Gösterilecek üye kaydı bulunamadı.</p>
              <p className="mt-1 text-xs text-stone-500">
                Siteye giriş yapan veya kaydolan kullanıcılar otomatik olarak bu listede yer alır.
              </p>
            </div>
          ) : (
            filteredUsers.map((member) => {
              const isFounder = isSuperAdminEmail(member.email);
              const isBusy = busyUid === member.uid;
              const isEditing = editingUid === member.uid;

              return (
                <div
                  key={member.uid}
                  className={`rounded-xl border p-4 transition ${
                    member.status === 'blocked'
                      ? 'border-red-500/30 bg-red-950/20'
                      : 'border-stone-800 bg-stone-950/60 hover:border-stone-700'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    {/* Sol: Avatar + Kimlik */}
                    <div className="flex min-w-0 items-center gap-3">
                      {member.photoURL ? (
                        <img
                          src={member.photoURL}
                          alt={member.displayName}
                          referrerPolicy="no-referrer"
                          className="h-11 w-11 shrink-0 rounded-full object-cover ring-2 ring-stone-700"
                        />
                      ) : (
                        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-stone-700 to-stone-800 font-display text-sm font-bold text-amber-200 ring-1 ring-stone-600">
                          {(member.displayName || '?').slice(0, 2).toLocaleUpperCase('tr-TR')}
                        </div>
                      )}

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate font-display text-base font-semibold text-stone-100">
                            {member.displayName}
                          </span>
                          <span className="rounded bg-stone-800 px-2 py-0.5 text-[10px] font-semibold text-stone-300">
                            {PROVIDER_LABELS[member.provider]}
                          </span>
                          {isFounder ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                              <ShieldCheck className="h-3 w-3" /> Kurucu Yönetici
                            </span>
                          ) : member.role === 'admin' ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/20 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                              <Shield className="h-3 w-3" /> Yönetici
                            </span>
                          ) : (
                            <span className="rounded-full bg-stone-800/80 px-2 py-0.5 text-[10px] text-stone-400">
                              Üye
                            </span>
                          )}
                          {member.status === 'blocked' ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-red-500/20 px-2 py-0.5 text-[10px] font-semibold text-red-300">
                              <ShieldAlert className="h-3 w-3" /> Askıya Alındı
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                              Aktif
                            </span>
                          )}
                        </div>

                        <p className="mt-0.5 truncate text-xs text-stone-400">{member.email || 'E-posta paylaşılmadı'}</p>
                        <p className="mt-0.5 text-[11px] text-stone-500">
                          Kayıt: {formatDate(member.createdAt)} · Son Giriş: {formatDate(member.lastLoginAt)}
                        </p>
                        {member.notes && !isEditing && (
                          <p className="mt-1 rounded bg-amber-500/10 px-2 py-1 text-[11px] text-amber-200">
                            Not: {member.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Sağ: Yönetim Butonları */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => (isEditing ? setEditingUid(null) : startEdit(member))}
                        className="btn-ghost px-2.5 py-1.5 text-xs"
                        title="Ad ve yönetici notunu düzenle"
                      >
                        <PencilLine className="h-3.5 w-3.5 text-amber-400" />
                        <span>Düzenle</span>
                      </button>

                      {!isFounder && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleRole(member)}
                            className="btn-ghost px-2.5 py-1.5 text-xs"
                            title={member.role === 'admin' ? 'Yönetici yetkisini kaldır' : 'Yönetici yetkisi ver'}
                          >
                            {isBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : member.role === 'admin' ? (
                              <ShieldOff className="h-3.5 w-3.5 text-sky-400" />
                            ) : (
                              <Shield className="h-3.5 w-3.5 text-sky-400" />
                            )}
                            <span>{member.role === 'admin' ? 'Üye Yap' : 'Yönetici Yap'}</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleStatus(member)}
                            className={`btn-ghost px-2.5 py-1.5 text-xs ${
                              member.status === 'blocked'
                                ? 'border-emerald-500/40 text-emerald-300'
                                : 'hover:border-red-500/40 hover:text-red-300'
                            }`}
                          >
                            {member.status === 'blocked' ? (
                              <>
                                <CheckCircle2 className="h-3.5 w-3.5" /> Engeli Kaldır
                              </>
                            ) : (
                              <>
                                <Ban className="h-3.5 w-3.5" /> Askıya Al
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDelete(member)}
                            className="btn-ghost p-2 text-stone-400 hover:border-red-500/40 hover:text-red-300"
                            title="Üye kaydını sil"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Satır içi düzenleme formu */}
                  {isEditing && (
                    <div className="mt-3 grid gap-2 border-t border-stone-800 pt-3 sm:grid-cols-[1fr_1.5fr_auto]">
                      <input
                        className="field py-1.5 text-xs"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        placeholder="Görünen Ad Soyad"
                      />
                      <input
                        className="field py-1.5 text-xs"
                        value={editNotes}
                        onChange={(e) => setEditNotes(e.target.value)}
                        placeholder="Yönetici notu (isteğe bağlı)…"
                      />
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => void saveEdit(member)}
                          disabled={isBusy}
                          className="btn-primary px-3 py-1.5 text-xs"
                        >
                          <Check className="h-3.5 w-3.5" /> Kaydet
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingUid(null)}
                          className="btn-ghost px-2.5 py-1.5 text-xs"
                        >
                          İptal
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
