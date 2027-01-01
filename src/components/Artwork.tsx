import {Music2} from 'lucide-react';
import {useState} from 'react';

interface ArtworkProps {
  src?: string;
  alt: string;
  className?: string;
  iconSize?: number;
}

export function Artwork({src, alt, className = 'w-12 h-12 rounded-lg', iconSize = 20}: ArtworkProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center bg-gradient-to-br from-zinc-800 via-zinc-900 to-amber-950/60 text-amber-400/80 ${className}`}
        aria-label={alt}
      >
        <Music2 size={iconSize} strokeWidth={1.75} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`shrink-0 object-cover bg-zinc-900 ${className}`}
    />
  );
}
