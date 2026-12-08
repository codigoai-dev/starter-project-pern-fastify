import type { ReactNode } from 'react';
import NavLinks, { type NavItem } from './NavLinks';

type Props = { name: string; links: NavItem[]; current?: string; header?: ReactNode; footer?: ReactNode; children: ReactNode };

// Nav + footer for public pages.
export default function PublicShell({ name, links, current, header, footer, children }: Props) {
  return (
    <>
      <a className="skip" href="#content">Skip to content</a>
      <header className="bar">
        <nav aria-label="Main">
          <a className="brand" href="/">{name}</a>
          <NavLinks links={links} current={current} />
          {header}
        </nav>
      </header>
      <main id="content" className="page">{children}</main>
      <footer className="bar foot">
        {footer}
        <p>© {new Date().getFullYear()} {name}</p>
      </footer>
    </>
  );
}
