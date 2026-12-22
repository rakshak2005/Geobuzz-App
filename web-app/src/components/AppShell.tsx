import { useState, type ReactNode } from 'react';
import { Avatar, Button, StatusTag } from './ui';
import { BrandLogo } from './BrandLogo';
import { useAuth } from '../lib/auth';
import { useWorkspace } from '../lib/workspace';

const NAV = [
  { path: '/app', label: 'Home', crumb: 'Overview', icon: '⌂' },
  { path: '/app/automations', label: 'Automations', crumb: 'Automations', icon: '⚡' },
  { path: '/app/map', label: 'Map', crumb: 'Map', icon: '◎' },
  { path: '/app/activity', label: 'Activity', crumb: 'Activity', icon: '≡' },
  { path: '/app/settings', label: 'Settings', crumb: 'Settings', icon: '⚙' },
];

export function AppShell({
  route,
  children,
}: {
  route: string;
  children: ReactNode;
}) {
  const { user, logout } = useAuth();
  const { rules, error, dismissError } = useWorkspace();
  const [menuOpen, setMenuOpen] = useState(false);
  const activeCount = rules.filter((rule) => rule.isActive).length;
  const current = NAV.find((item) => item.path === route) ?? NAV[0];

  const nav = (
    <nav className="nav">
      <div className="nav__group">Workspace</div>
      {NAV.slice(0, 4).map((item) => (
        <a
          key={item.path}
          href={`#${item.path}`}
          className={`nav__link${route === item.path ? ' is-active' : ''}`}
          onClick={() => setMenuOpen(false)}
        >
          <span className="nav__icon" aria-hidden>
            {item.icon}
          </span>
          {item.label}
          {route === item.path ? <span className="nav__dot" /> : null}
        </a>
      ))}
      <div className="nav__group">System</div>
      {NAV.slice(4).map((item) => (
        <a
          key={item.path}
          href={`#${item.path}`}
          className={`nav__link${route === item.path ? ' is-active' : ''}`}
          onClick={() => setMenuOpen(false)}
        >
          <span className="nav__icon" aria-hidden>
            {item.icon}
          </span>
          {item.label}
          {route === item.path ? <span className="nav__dot" /> : null}
        </a>
      ))}
    </nav>
  );

  return (
    <div className="shell">
      <aside className="sidebar">
        <a className="sidebar__brand" href="#/app">
          <BrandLogo size={38} tone="interior" showTagline />
        </a>
        {nav}
        <div className="sidebar__engine">
          <span className="pulse pulse--light" />
          <div>
            <strong>Engine live</strong>
            <small>{activeCount} automations · on-device</small>
          </div>
          <StatusTag tone="forest">Live</StatusTag>
        </div>
        <div className="sidebar__user">
          <Avatar name={user?.name ?? 'GeoBuzz'} dark />
          <div>
            <strong>{user?.name ?? 'GeoBuzz member'}</strong>
            <small>{user?.email}</small>
          </div>
          <button className="icon-btn icon-btn--light" onClick={logout} title="Sign out">
            ⏻
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="topbar__crumbs">
            <span>Workspace</span>
            <span aria-hidden>›</span>
            <strong>{current.crumb}</strong>
            <em>
              ·{' '}
              {new Date().toLocaleDateString(undefined, {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
              })}
            </em>
          </div>
          <div className="topbar__actions">
            <a className="search-pill" href="#/app/automations">
              <span aria-hidden>⌕</span>
              <span>Search places, rules…</span>
              <kbd>⌘K</kbd>
            </a>
            <button
              className="menu-btn"
              onClick={() => setMenuOpen((open) => !open)}
              aria-label="Menu"
            >
              ☰
            </button>
          </div>
        </header>

        {menuOpen ? <div className="mobile-nav">{nav}</div> : null}

        {error ? (
          <div className="banner banner--error" role="alert">
            <span>{error}</span>
            <div>
              <Button size="sm" variant="ghost" onClick={dismissError}>
                Dismiss
              </Button>
            </div>
          </div>
        ) : null}

        <main className="content">{children}</main>
      </div>
    </div>
  );
}
