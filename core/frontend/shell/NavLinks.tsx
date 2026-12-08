export type NavItem = { path: string; label: string; icon?: string };

// Menu links. Icons are SVG files from each feature's folder, checked and read at build time.
export default function NavLinks({ links, current }: { links: NavItem[]; current?: string }) {
  return links.map(link => (
    <a key={link.path} href={link.path} aria-current={link.path === current ? 'page' : undefined}>
      {link.icon && <span className="nav-icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: link.icon }} />}
      {link.label}
    </a>
  ));
}
