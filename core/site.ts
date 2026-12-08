// Site-wide settings. Change these first.
export const site = {
  name: 'My App',
  description: 'Describe what this site is for in one sentence.',
  // Public URL, used for canonical links and the sitemap. Set SITE_URL in production.
  url: globalThis.process?.env.SITE_URL ?? 'http://localhost:3000',
  // 'public': search engines may index pages that are marked indexable.
  // 'private': every page gets noindex, robots blocks all crawlers, and the sitemap is empty.
  mode: 'public' as 'public' | 'private',
};
