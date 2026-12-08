import type { ReactNode } from 'react';
import NavLinks, { type NavItem } from './NavLinks';

type Props = { name: string; links: NavItem[]; current?: string; footer?: ReactNode; children: ReactNode };

// Full-screen shell for tools and dashboards: sidebar, no footer.
export default function AppShell({ name, links, current, footer, children }: Props) {
  return (
    <div className="app">
      <aside className="side">
        <nav aria-label="App">
          <a className="brand" href="/">{name}</a>
          <NavLinks links={links} current={current} />
        </nav>
        {footer}
      </aside>
      <main className="work">{children}</main>
    </div>
  );
}
