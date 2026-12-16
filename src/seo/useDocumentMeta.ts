import { useEffect } from 'react';
import { SITE_ORIGIN } from './pages';

// Actualiza el <head> cuando el usuario navega dentro de la aplicación,
// porque el HTML inicial solo trae los metadatos de la URL que se pidió.
export function useDocumentMeta(opts: {
  title: string;
  description?: string;
  canonicalPath?: string;
  robots: 'index,follow' | 'noindex,nofollow';
}) {
  const { title, description, canonicalPath, robots } = opts;
  useEffect(() => {
    document.title = title;
    const set = (selector: string, attr: string, value: string) => {
      const el = document.querySelector(selector);
      if (el) el.setAttribute(attr, value);
    };
    if (description) set('meta[name="description"]', 'content', description);
    if (canonicalPath) set('link[rel="canonical"]', 'href', `${SITE_ORIGIN}${canonicalPath === '/' ? '/' : canonicalPath}`);
    let robotsEl = document.querySelector('meta[name="robots"]');
    if (!robotsEl) {
      robotsEl = document.createElement('meta');
      robotsEl.setAttribute('name', 'robots');
      document.head.appendChild(robotsEl);
    }
    robotsEl.setAttribute('content', robots);
  }, [title, description, canonicalPath, robots]);
}
