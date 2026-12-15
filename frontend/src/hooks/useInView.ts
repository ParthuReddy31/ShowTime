import { useEffect, useRef, useState, type RefObject } from 'react';

// Becomes true once the element enters the viewport (plus margin) and stays true.
export function useInView<T extends Element>(rootMargin = '0px'): [RefObject<T>, boolean] {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || inView) return;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && setInView(true), { rootMargin });
    observer.observe(el);
    return () => observer.disconnect();
  }, [rootMargin, inView]);

  return [ref, inView];
}
