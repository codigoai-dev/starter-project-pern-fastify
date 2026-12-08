import { site } from '../core/site';
import { pages } from '../generated/features';

// Add URLs the manifests can't list, such as one per article of a [slug] page.
const extra: string[] = [];

export function sitemap() {
  const listed = site.mode === 'private' ? [] : [...pages.filter(p => p.indexable && !p.path.includes('[')).map(p => p.path), ...extra];
  const urls = listed.map(path => `<url><loc>${new URL(path, site.url)}</loc></url>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`;
}

export function robots() {
  if (site.mode === 'private') return 'User-agent: *\nDisallow: /\n';
  return `User-agent: *\nDisallow: /api/\nSitemap: ${new URL('/sitemap.xml', site.url)}\n`;
}
