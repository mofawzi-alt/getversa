import { useEffect, useState } from 'react';

/** Observe an element without giving it any gesture or layout behavior. */
export function useOnScreen<T extends Element>() {
  const [node, setNode] = useState<T | null>(null);
  const [visible, setVisible] = useState(() => typeof IntersectionObserver === 'undefined');

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    if (!node) {
      setVisible(false);
      return;
    }
    setVisible(false);
    const observer = new IntersectionObserver(entries => {
      const entry = entries[0];
      if (entry) setVisible(entry.isIntersecting);
    }, { threshold: 0.01 });
    observer.observe(node);
    return () => observer.disconnect();
  }, [node]);

  return { ref: setNode, visible };
}
