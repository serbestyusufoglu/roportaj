import { useEffect, useState, type CSSProperties } from 'react';
import { ImageOff } from 'lucide-react';

interface Props {
  src: string;
  alt: string;
  className?: string;
  style?: CSSProperties;
  onClick?: () => void;
}

/**
 * Önce CORS ile yüklemeyi dener (html2canvas/PNG dışa aktarımı için gerekli),
 * başarısız olursa CORS olmadan tekrar dener; o da olmazsa zarif bir yer tutucu gösterir.
 */
export default function SafeImage({ src, alt, className, style, onClick }: Props) {
  const isData = src.startsWith('data:');
  const [useCors, setUseCors] = useState(!isData);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setUseCors(!src.startsWith('data:'));
    setFailed(false);
  }, [src]);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 bg-stone-300/40 text-stone-500 ${className ?? ''}`}
        style={style}
      >
        <ImageOff className="h-6 w-6" />
        <span className="text-xs">Görsel yüklenemedi</span>
      </div>
    );
  }

  return (
    <img
      key={`${src}-${useCors}`}
      src={src}
      alt={alt}
      className={className}
      style={style}
      onClick={onClick}
      crossOrigin={useCors ? 'anonymous' : undefined}
      referrerPolicy="no-referrer"
      onError={() => {
        if (useCors) setUseCors(false);
        else setFailed(true);
      }}
    />
  );
}
