// In-place navigation: clicking a link swaps the page and keeps the menu and footer.
// Anything it can't handle (files, other sites, a failed request) loads normally.
import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import App, { type State } from './App';
import type { Head } from './meta';

function tag(selector: string, create: () => HTMLElement, value: string | null, attribute: string) {
  const found = document.head.querySelector(selector);
  if (value === null) return found?.remove();
  (found ?? document.head.appendChild(create())).setAttribute(attribute, value);
}

function applyHead({ title, description, canonical }: Head) {
  document.title = title;
  const meta = (name: string) => () => Object.assign(document.createElement('meta'), { name });
  tag('meta[name="description"]', meta('description'), description, 'content');
  tag('meta[name="robots"]', meta('robots'), canonical ? null : 'noindex, nofollow', 'content');
  tag('link[rel="canonical"]', () => Object.assign(document.createElement('link'), { rel: 'canonical' }), canonical, 'href');
}

export default function Router({ initial }: { initial: State }) {
  const [view, setView] = useState({ state: initial, key: location.pathname + location.search });

  useEffect(() => {
    let latest = 0;
    let shown = location.pathname + location.search;

    async function show(url: URL, push: boolean) {
      const request = ++latest;
      try {
        const response = await fetch(url, { headers: { 'x-page': '1' } });
        if (!response.headers.has('x-page')) throw new Error('not a page');
        const { state, head }: { state: State; head: Head } = await response.json();
        if (request !== latest) return; // a newer click won
        const final = new URL(response.url);
        final.hash = url.hash;
        if (push) history.pushState(null, '', final);
        shown = final.pathname + final.search;
        flushSync(() => setView({ state, key: shown }));
        applyHead(head);
        const target = final.hash && document.getElementById(decodeURIComponent(final.hash.slice(1)));
        if (target) target.scrollIntoView();
        else if (push) window.scrollTo(0, 0);
        // Tell keyboard and screen-reader users that the content changed.
        const main = document.querySelector('main');
        main?.setAttribute('tabindex', '-1');
        main?.focus({ preventScroll: true });
      } catch {
        if (request === latest) location.assign(url);
      }
    }

    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element).closest?.('a[href]');
      if (!(link instanceof HTMLAnchorElement) || link.target || link.hasAttribute('download')) return;
      const url = new URL(link.href);
      if (url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
      if (url.hash && url.pathname + url.search === shown) return; // same page: let the browser scroll
      event.preventDefault();
      show(url, url.href !== location.href);
    }
    function onBack() {
      if (location.pathname + location.search !== shown) show(new URL(location.href), false);
    }

    document.addEventListener('click', onClick);
    window.addEventListener('popstate', onBack);
    return () => {
      document.removeEventListener('click', onClick);
      window.removeEventListener('popstate', onBack);
    };
  }, []);

  return <App {...view.state} url={view.key} />;
}
