/** Kısa benzersiz kimlik üretir. */
export function uid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Türkçe karakterleri dosya adına uygun hâle getirir. */
export function slugify(text: string): string {
  const map: Record<string, string> = {
    ç: 'c', Ç: 'c', ğ: 'g', Ğ: 'g', ı: 'i', I: 'i', İ: 'i', ö: 'o', Ö: 'o', ş: 's', Ş: 's', ü: 'u', Ü: 'u',
    â: 'a', Â: 'a', î: 'i', Î: 'i', û: 'u', Û: 'u',
  };
  return (
    text
      .split('')
      .map((ch) => map[ch] ?? ch)
      .join('')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'zaman-kalemi'
  );
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

function triggerDownload(href: string, filename: string) {
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function downloadText(text: string, filename: string): void {
  const blob = new Blob(['\ufeff' + text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  triggerDownload(url, filename);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function downloadImage(url: string, filename: string): Promise<void> {
  if (url.startsWith('data:')) {
    triggerDownload(url, filename);
    return;
  }
  try {
    const res = await fetch(url, { mode: 'cors' });
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    triggerDownload(objectUrl, filename);
    setTimeout(() => URL.revokeObjectURL(objectUrl), 2000);
  } catch {
    window.open(url, '_blank', 'noopener');
  }
}

async function captureElement(element: HTMLElement, backgroundColor: string) {
  const { default: html2canvas } = await import('html2canvas');
  if (document.fonts?.ready) await document.fonts.ready;
  return html2canvas(element, {
    scale: Math.min(2.5, Math.max(2, window.devicePixelRatio || 1)),
    useCORS: true,
    allowTaint: false,
    backgroundColor,
    logging: false,
    windowWidth: Math.max(document.documentElement.clientWidth, element.scrollWidth + 64),
  });
}

/** DOM öğesini (gazete sayfası) PNG olarak indirir. */
export async function downloadElementAsPng(element: HTMLElement, filename: string, bg = '#f4ecd8'): Promise<void> {
  const canvas = await captureElement(element, bg);
  await new Promise<void>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('PNG oluşturulamadı'));
        return;
      }
      const url = URL.createObjectURL(blob);
      triggerDownload(url, filename);
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      resolve();
    }, 'image/png');
  });
}

/**
 * DOM öğesini A4 sayfalara bölünmüş PDF olarak indirir.
 * Metin görüntü olarak gömüldüğü için Türkçe karakterler (ş, ğ, İ, ı…) kusursuz görünür.
 */
export async function downloadElementAsPdf(element: HTMLElement, filename: string, bg = '#fbf6ea'): Promise<void> {
  const [{ jsPDF }, canvas] = await Promise.all([import('jspdf'), captureElement(element, bg)]);
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const pageW = 210;
  const pageH = 297;
  const margin = 8;
  const imgW = pageW - margin * 2;
  const pxPerMm = canvas.width / imgW;
  const pageHeightPx = Math.floor((pageH - margin * 2) * pxPerMm);

  let y = 0;
  let first = true;
  while (y < canvas.height) {
    const sliceH = Math.min(pageHeightPx, canvas.height - y);
    const pageCanvas = document.createElement('canvas');
    pageCanvas.width = canvas.width;
    pageCanvas.height = sliceH;
    const ctx = pageCanvas.getContext('2d');
    if (!ctx) break;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
    ctx.drawImage(canvas, 0, y, canvas.width, sliceH, 0, 0, canvas.width, sliceH);

    if (!first) pdf.addPage();
    pdf.setFillColor(bg);
    pdf.rect(0, 0, pageW, pageH, 'F');
    pdf.addImage(pageCanvas.toDataURL('image/jpeg', 0.92), 'JPEG', margin, margin, imgW, sliceH / pxPerMm);
    y += sliceH;
    first = false;
  }
  pdf.save(filename);
}

/** Bir öğeyi yeni pencerede, uygulamanın stilleriyle birlikte yazdırır. */
export function printElement(element: HTMLElement, title: string): void {
  const win = window.open('', '_blank', 'width=1000,height=1200');
  if (!win) {
    window.print();
    return;
  }
  const head = document.head.innerHTML;
  win.document.open();
  win.document.write(`<!doctype html><html lang="tr"><head><base href="${location.origin}/">${head}<title>${title}</title>
<style>
  @page { size: A4; margin: 8mm; }
  html, body { background: #ffffff !important; margin: 0; padding: 0; color-scheme: light; }
  body { display: flex; justify-content: center; padding: 12px; }
  * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  [data-html2canvas-ignore] { display: none !important; }
</style></head><body>${element.outerHTML}</body></html>`);
  win.document.close();

  const doPrint = async () => {
    try {
      if (win.document.fonts?.ready) await win.document.fonts.ready;
    } catch {
      /* yok say */
    }
    setTimeout(() => {
      win.focus();
      win.print();
    }, 400);
  };
  if (win.document.readyState === 'complete') void doPrint();
  else win.addEventListener('load', () => void doPrint());
}
