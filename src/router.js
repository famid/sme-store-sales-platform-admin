import { useEffect, useState } from 'react';

// Tiny hash router: #/ (shop list), #/new, #/shops/<id>. No library needed for 3 screens.
export function parse(hash) {
  const path = String(hash || '').replace(/^#/, '') || '/';
  if (path === '/new') return { name: 'new' };
  const m = /^\/shops\/([^/]+)$/.exec(path);
  if (m) return { name: 'shop', id: decodeURIComponent(m[1]) };
  return { name: 'list' };
}

export const go = (path) => { window.location.hash = path; };

export function useRoute() {
  const [route, setRoute] = useState(() => parse(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parse(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
