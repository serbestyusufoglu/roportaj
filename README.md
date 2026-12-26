# Zaman Kalemi — Hikâye & Tarih Stüdyosu

**Vite + React + TypeScript + Tailwind CSS + Lucide Icons + `@google/genai`** ile geliştirilmiş, GitHub üzerinden doğrudan **Vercel**'e deploy edilebilen çift sütunlu (%70 üretim modülleri / %30 bağlama duyarlı AI Asistan & Görsel Stüdyosu) Türkçe yapay zekâ uygulaması.

## Modüller

1. **Modül 1 — Hikâye Oluşturucu (`src/components/StoryGenerator.tsx`)**
   - Kişi/Karakterler, Yer/Mekân, Zaman, Ana Olay/Düğüm, Tür & Ton (*Masalsı, Gizem, Tarihi Kurgu, Bilim Kurgu, Çocuk Hikâyesi*) ve Uzunluk seçimi.
   - Kitap sayfası estetiğinde tipografi (`Playfair Display` + `Lora`), kopyalama, **TXT** ve **PDF** indirme, tek tıkla sağdaki asistana **"Bu hikâyeye kapak görseli çiz"** komutu gönderme.

2. **Modül 2 — Tarihi Röportaj ve Nostaljik Gazete Çıktısı (`src/components/HistoricalInterview.tsx` & `src/components/NewspaperPreview.tsx`)**
   - **7 hazır tarihi şahsiyet** (Mustafa Kemal Atatürk, Fatih Sultan Mehmet, Mimar Sinan, İbn-i Sina, Marie Curie, Leonardo da Vinci, Nasreddin Hoca) + **Özel Tarihi Kişilik Ekle**.
   - Dönemin diline ve tarihi gerçekliğine sadık canlı röportaj stüdyosu.
   - Kişiye ve döneme göre otomatik seçilen + doğrudan düzenlenebilir gazete/ek adı, modern ve temiz **Tarih & Kültür Eki** mizanpajı (`#faf7f0`), **Wikipedia & Wikimedia Commons** üzerinden otomatik çekilen orijinal kamu malı / özgür lisanslı tarihi portreler (çoklu arşiv fotoğrafı seçici ile), `html2canvas` ile **PNG İndir** ve **Yazdır**.

4. **Üyelik, Google & Apple ile Giriş, Kişisel Arşiv ve Admin Paneli (`src/components/AuthModal.tsx`, `src/components/UserArchiveModal.tsx`, `src/components/AdminPanelModal.tsx`)**
   - **Firebase Authentication** destekli **Google ile Giriş**, **Apple ile Giriş** ve **E-posta/Şifre** üyeliği.
   - Misafirler hikâye oluşturabilir ve hazır tarihi şahsiyetlerle söyleşi yapabilir; özel konuk ekleme, gazete baskısı alma ve eserleri yazdırma/dışa aktarma işlemleri giriş yapan üyelere özeldir.
   - Henüz hayatta olan çağdaş konuklarla yapılan söyleşilerde "zaman yolculuğu" ifadeleri kullanılmaz, güncel söyleşi dili korunur.
   - **Yönetim Paneli (Admin):** Kurucu yönetici (`serbestyusufoglu@gmail.com`) ve yetkilendirdiği yöneticiler kayıtlı üyeleri görüntüleyebilir, yönetici yetkisi verebilir, hesapları askıya alabilir/aktifleştirebilir, silebilir ve CSV olarak indirebilir.

3. **Sağ Panel — Akıllı AI Asistanı ve Görsel Stüdyosu (`src/components/RightAiAssistant.tsx`)**
   - Sol paneldeki aktif hikâye, röportaj ve gazete içeriğini otomatik okuyan bağlama duyarlı sohbet.
   - Çift modlu giriş (**Soru & Metin** / **Görsel Oluştur** veya `/gorsel` komutu).
   - Görsel üretim zinciri: `gemini-nano-banana-2.1` → `gemini-3.1-flash-lite-image` → anahtarsız ücretsiz `pollinations.ai` fallback.
   - Üretilen görselleri tek tıkla **"Hikâyeye Ekle"** veya **"Gazete Manşetine Yerleştir"**.

## Yerel Kurulum

```bash
npm install
cp .env.example .env
# İsteğe bağlı: .env içine VITE_GEMINI_API_KEY=... ekleyin (veya arayüzdeki "API Ayarları" penceresinden girin)
npm run dev
```

## Vercel'e Deploy

1. Bu projeyi bir GitHub deposuna gönderin.
2. [Vercel](https://vercel.com) üzerinde **Add New → Project** adımıyla depoyu seçin (`vercel.json` tüm SPA yönlendirmelerini ve build ayarlarını otomatik yapılandırır).
3. İsteğe bağlı olarak **Project Settings → Environment Variables** bölümüne `VITE_GEMINI_API_KEY` ekleyin. Tanımlanmasa bile kullanıcılar sağ üstteki **API Ayarları** butonundan kendi anahtarlarını (`localStorage`) girerek uygulamayı kullanabilir.
