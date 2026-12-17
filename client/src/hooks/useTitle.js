import { useEffect } from 'react';
import { useSettings } from '../App.jsx';

// Sets the tab title to "<page> — <site name>" (the site name alone on the
// home page). With noindex, also asks search engines not to index the page,
// for "not found" views that the server still answers with 200.
export default function useTitle(title, { noindex = false } = {}) {
  const { settings } = useSettings();
  const site = settings.site_name || 'جمعية الرسالة للإسعاف الصحي';
  useEffect(() => {
    document.title = title ? `${title} — ${site}` : site;
  }, [title, site]);
  useEffect(() => {
    if (!noindex) return undefined;
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, [noindex]);
}
