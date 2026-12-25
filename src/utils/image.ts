/** Görseli CORS uyumlu şekilde yükler (önbellek çakışmasında CORS parametresiyle yeniden dener). */
export function loadImage(src: string, crossOrigin = true): Promise<HTMLImageElement> {
  const attempt = (url: string, useCors: boolean) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      if (useCors && !url.startsWith('data:')) img.crossOrigin = 'anonymous';
      img.referrerPolicy = 'no-referrer';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Görsel yüklenemedi'));
      img.src = url;
    });

  return attempt(src, crossOrigin).catch(() => {
    if (crossOrigin && !src.startsWith('data:')) {
      const sep = src.includes('?') ? '&' : '?';
      return attempt(`${src}${sep}_cors=1`, true);
    }
    throw new Error('Görsel yüklenemedi');
  });
}

/** Harici görseli html2canvas PNG indirmesinde sorunsuz çıkması için yerel data URL'ye çevirir. */
export async function toCleanDataUrl(src: string): Promise<string | null> {
  if (src.startsWith('data:')) return src;
  try {
    const img = await loadImage(src, true);
    const maxW = 1000;
    const scale = Math.min(1, maxW / img.naturalWidth);
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.92);
  } catch {
    return null;
  }
}

/**
 * Görseli eski gazete gravürü/fotoğrafı görünümüne (sepya + kontrast + gren + vinyet) çevirir.
 * html2canvas CSS filter desteklemediği için efekti doğrudan piksellere uygularız;
 * böylece PNG çıktısında da nostaljik görünüm korunur. Başarısız olursa null döner.
 */
export async function toVintageDataUrl(src: string): Promise<string | null> {
  try {
    const img = await loadImage(src);
    const maxW = 900;
    const scale = Math.min(1, maxW / img.naturalWidth);
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);

    const data = ctx.getImageData(0, 0, w, h);
    const px = data.data;
    for (let i = 0; i < px.length; i += 4) {
      const gray = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      let v = (gray - 128) * 1.28 + 128; // kontrast
      v += (Math.random() - 0.5) * 18; // gren
      v = Math.max(0, Math.min(255, v));
      px[i] = Math.min(255, v * 1.05 + 14);
      px[i + 1] = Math.min(255, v * 0.94 + 8);
      px[i + 2] = Math.min(255, v * 0.76 + 2);
    }
    ctx.putImageData(data, 0, 0);

    // Vinyet
    const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
    grad.addColorStop(0, 'rgba(60,40,20,0)');
    grad.addColorStop(1, 'rgba(60,40,20,0.45)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    return canvas.toDataURL('image/jpeg', 0.9);
  } catch {
    return null;
  }
}
