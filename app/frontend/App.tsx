import { Component, type ReactNode } from 'react';
import ErrorPage from '../../core/frontend/shell/ErrorPage';
import AppShell from '../../core/frontend/shell/AppShell';
import PublicShell from '../../core/frontend/shell/PublicShell';
import { site } from '../../core/site';
import { pages } from '../../generated/features';
import { Slot } from '../../generated/slots';
import { views } from '../../generated/views';

export type State = {
  status: number;
  route: string; // the manifest path that matched, such as /docs/[slug]
  data: unknown;
  params: Record<string, string>;
  user: { name: string; role?: string } | null;
};

const errors: Record<number, [string, string]> = {
  401: ['Sign in required', 'You need to sign in to see this page.'],
  403: ['No access', "You don't have permission to see this page."],
  404: ['Page not found', 'The page you are looking for does not exist.'],
  500: ['Something went wrong', 'Please try again.'],
};

const failed = (status: number) => <ErrorPage code={status} title={errors[status][0]} message={errors[status][1]} />;

class Boundary extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() { return { error: true }; }
  render() { return this.state.error ? failed(500) : this.props.children; }
}

// Menu links for one area: pages with a `nav` number, in that order.
const navLinks = (area: string, role?: string) => pages
  .filter(p => p.area === area && p.nav !== undefined && (!p.role || p.role === role))
  .sort((a, b) => a.nav! - b.nav! || a.path.localeCompare(b.path));

export default function App({ status, route, data, params, user, url }: State & { url?: string }) {
  const page = pages.find(p => p.path === route);
  const view = views[route];
  if (status !== 200 || !page || !view) return failed(status === 200 ? 404 : status);
  const Page = view.default;
  const content = <Boundary key={url}><Page data={data} params={params} user={user} /></Boundary>;
  const shell = { name: site.name, links: navLinks(page.area, user?.role), current: route };
  return page.area === 'app'
    ? <AppShell {...shell}>{content}</AppShell>
    : <PublicShell {...shell} header={<Slot name="site.header" />} footer={<Slot name="site.footer" />}>{content}</PublicShell>;
}
