import type { Metadata } from '../../core/frontend/page';
import { site } from '../../core/site';
import { pages } from '../../generated/features';
import { views } from '../../generated/views';
import type { State } from './App';

// Title, description, canonical and robots for a page; used by the server and on in-place navigation.
export function pageHead(state: State, path: string) {
  const view = views[state.route];
  const ok = state.status === 200 && view;
  const meta: Metadata = (ok && (view.meta?.(state) ?? view.metadata)) || {};
  const page = pages.find(p => p.path === state.route);
  const hidden = !ok || site.mode === 'private' || !(meta.indexable ?? page?.indexable);
  return {
    title: !ok ? `Error ${state.status}` : meta.title ? `${meta.title} · ${site.name}` : site.name,
    description: meta.description ?? site.description,
    canonical: hidden ? null : new URL(path, site.url).toString(),
  };
}

export type Head = ReturnType<typeof pageHead>;
