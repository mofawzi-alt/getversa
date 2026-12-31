import { useEffect, useState, type CSSProperties } from 'react';
import { getFeedImageSrc } from '@/lib/pollImages';

const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

interface FeedImageProps {
  src?: string;
  alt: string;
  className?: string;
  style?: CSSProperties;
  /** Small round pictures ask for a small copy. */
  thumb?: number;
  pinch?: boolean;
}

/**
 * A Home photo that is fetched only when its card is about two screens away, in a lighter copy.
 * Once fetched it stays; if the lighter copy fails, the original file is used.
 */
export default function FeedImage({ src, alt, className, style, thumb, pinch }: FeedImageProps) {
  const [node, setNode] = useState<HTMLImageElement | null>(null);
  const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined');
  const [useOriginal, setUseOriginal] = useState(false);

  useEffect(() => {
    if (near || !node) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) setNear(true);
    }, { rootMargin: '1600px 600px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [node, near]);

  useEffect(() => { setUseOriginal(false); }, [src]);

  const light = useOriginal ? src : (getFeedImageSrc(src, thumb) || src);
  return (
    <img
      ref={setNode}
      data-pinch-image={pinch ? '' : undefined}
      src={near ? light : BLANK}
      alt={alt}
      decoding="async"
      className={className}
      style={style}
      onError={() => { if (near && !useOriginal && light !== src) setUseOriginal(true); }}
    />
  );
}
