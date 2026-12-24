import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldCheck,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  clearStoredApiKey,
  friendlyError,
  getEnvApiKey,
  getStoredApiKey,
  saveApiKey,
  testApiKey,
} from '../services/geminiService';

type TestState = { status: 'idle' | 'testing' | 'ok' | 'error'; message?: string };

export default function ApiSettingsModal() {
  const { settingsOpen, closeSettings, refreshKeyStatus, notify } = useApp();
  const [value, setValue] = useState('');
  const [show, setShow] = useState(false);
  const [test, setTest] = useState<TestState>({ status: 'idle' });
  const envKeyExists = Boolean(getEnvApiKey());

  useEffect(() => {
    if (settingsOpen) {
      setValue(getStoredApiKey());
      setTest({ status: 'idle' });
      setShow(false);
    }
  }, [settingsOpen]);

  useEffect(() => {
    if (!settingsOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeSettings();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [settingsOpen, closeSettings]);

  if (!settingsOpen) return null;

  const handleSave = () => {
    const key = value.trim();
    if (!key) {
      clearStoredApiKey();
      notify('Kişisel anahtar kaldırıldı.', 'info');
    } else {
      saveApiKey(key);
      notify('API anahtarı tarayıcınıza kaydedildi.', 'success');
    }
    refreshKeyStatus();
    closeSettings();
  };

  const handleClear = () => {
    clearStoredApiKey();
    setValue('');
    setTest({ status: 'idle' });
    refreshKeyStatus();
    notify('Kişisel anahtar silindi.', 'info');
  };

  const handleTest = async () => {
    const key = value.trim() || getEnvApiKey();
    if (!key) {
      setTest({ status: 'error', message: 'Test edilecek bir anahtar yok.' });
      return;
    }
    setTest({ status: 'testing' });
    try {
      await testApiKey(key);
      setTest({ status: 'ok', message: 'Bağlantı başarılı! Gemini kullanıma hazır.' });
    } catch (error) {
      setTest({ status: 'error', message: friendlyError(error) });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={closeSettings} />
      <div className="relative w-full max-w-lg animate-fade-in overflow-hidden rounded-2xl border border-stone-700/80 bg-stone-900 shadow-2xl shadow-black/60">
        <div className="h-1 bg-gradient-to-r from-amber-300 via-amber-500 to-orange-600" />
        <div className="p-6">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="grid h-11 w-11 place-items-center rounded-xl bg-amber-500/15 ring-1 ring-amber-500/30">
                <KeyRound className="h-5 w-5 text-amber-400" />
              </div>
              <div>
                <h2 className="font-display text-xl font-semibold text-stone-50">API Ayarları</h2>
                <p className="text-sm text-stone-400">Google Gemini bağlantınızı yapılandırın</p>
              </div>
            </div>
            <button onClick={closeSettings} className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-800 hover:text-stone-100">
              <X className="h-5 w-5" />
            </button>
          </div>

          <div
            className={`mb-5 flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm ${
              envKeyExists
                ? 'border-sky-500/30 bg-sky-500/10 text-sky-200'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
            }`}
          >
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {envKeyExists
                ? 'Sunucuda (Vercel) tanımlı bir anahtar mevcut. Dilerseniz kendi anahtarınızı girerek onu geçersiz kılabilirsiniz.'
                : 'Sunucuda tanımlı bir anahtar yok. Metin üretimi için kendi Gemini API anahtarınızı girin. (Görsel üretimi anahtarsız da ücretsiz servisle çalışır.)'}
            </span>
          </div>

          <label className="label" htmlFor="api-key">
            Gemini API Anahtarı
          </label>
          <div className="relative">
            <input
              id="api-key"
              type={show ? 'text' : 'password'}
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                setTest({ status: 'idle' });
              }}
              onKeyDown={(e) => e.key === 'Enter' && handleSave()}
              placeholder="AIza... veya AQ...."
              autoComplete="off"
              spellCheck={false}
              className="field pr-11 font-mono"
            />
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-stone-400 hover:text-stone-100"
              title={show ? 'Gizle' : 'Göster'}
            >
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <p className="mt-2 text-xs text-stone-500">
            Anahtarınız yalnızca bu tarayıcının <code className="text-stone-400">localStorage</code> alanında saklanır, hiçbir
            sunucuya gönderilmez.
          </p>

          {test.status !== 'idle' && (
            <div
              className={`mt-4 flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm ${
                test.status === 'ok'
                  ? 'bg-emerald-500/10 text-emerald-300'
                  : test.status === 'error'
                    ? 'bg-red-500/10 text-red-300'
                    : 'bg-stone-800 text-stone-300'
              }`}
            >
              {test.status === 'testing' && <Loader2 className="h-4 w-4 animate-spin" />}
              {test.status === 'ok' && <CheckCircle2 className="h-4 w-4" />}
              {test.status === 'error' && <XCircle className="h-4 w-4" />}
              {test.status === 'testing' ? 'Bağlantı test ediliyor…' : test.message}
            </div>
          )}

          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noreferrer"
            className="mt-4 inline-flex items-center gap-1.5 text-sm text-amber-400 hover:text-amber-300"
          >
            Ücretsiz API anahtarı almak için Google AI Studio <ExternalLink className="h-3.5 w-3.5" />
          </a>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-stone-800 pt-5">
            <button onClick={handleClear} className="btn text-red-300 hover:bg-red-500/10" disabled={!getStoredApiKey() && !value}>
              <Trash2 className="h-4 w-4" /> Sil
            </button>
            <div className="flex gap-2">
              <button onClick={handleTest} className="btn-ghost" disabled={test.status === 'testing'}>
                {test.status === 'testing' ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                Bağlantıyı Test Et
              </button>
              <button onClick={handleSave} className="btn-primary">
                Kaydet
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
