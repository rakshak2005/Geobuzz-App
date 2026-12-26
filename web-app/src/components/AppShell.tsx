import { stopAlarm } from '../lib/alarm';
import { useAlarmAutomation } from '../lib/alarmAutomation';
import { useEffect, useState, type ReactNode } from 'react';
import { Avatar, Button, StatusTag } from './ui';
import { BrandLogo } from './BrandLogo';
import { useAuth } from '../lib/auth';
import { useWorkspace } from '../lib/workspace';
import { isDevLabEnabled } from '../lib/devMode';

interface NavItem {
  path: string;
  label: string;
  crumb: string;
  icon: string;
  group: 'workspace' | 'system';
  devOnly?: boolean;
}

const NAV: NavItem[] = [
  { path: '/app', label: 'Home', crumb: 'Overview', icon: '\u2302', group: 'workspace' },
  { path: '/app/automations', label: 'Automations', crumb: 'Automations', icon: '\u26A1', group: 'workspace' },
  { path: '/app/map', label: 'Map', crumb: 'Map', icon: '\u25CE', group: 'workspace' },
  { path: '/app/activity', label: 'Activity', crumb: 'Activity', icon: '\u2261', group: 'workspace' },
  { path: '/app/settings', label: 'Settings', crumb: 'Settings', icon: '\u2699', group: 'system' },
  { path: '/app/lab', label: 'Simulation Lab', crumb: 'Simulation Lab', icon: '\u2697', group: 'system', devOnly: true },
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
  useAlarmAutomation(() => {});
  useEffect(() => () => stopAlarm(), []);
  const [menuOpen, setMenuOpen] = useState(false);
  const activeCount = rules.filter((rule) => rule.isActive).length;
  const current = NAV.find((item) => item.path === route) ?? NAV[0];
  const navItems = isDevLabEnabled()
    ? NAV
    : NAV.filter((item) => !item.devOnly);

  const nav = (
    <nav className="nav">
      <div className="nav__group">Workspace</div>
      {navItems
        .filter((item) => item.group === 'workspace')
        .map((item) => (
          <a
            key={item.path}
            href={`#${item.path}`}
            aria-current={route === item.path ? 'page' : undefined}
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
      {navItems
        .filter((item) => item.group === 'system')
        .map((item) => (
          <a
            key={item.path}
            href={`#${item.path}`}
            aria-current={route === item.path ? 'page' : undefined}
            className={`nav__link${route === item.path ? ' is-active' : ''}`}
            onClick={() => setMenuOpen(false)}
          >
            <span className="nav__icon" aria-hidden>
              {item.icon}
            </span>
            {item.label}
            {route === item.path ? <span className="nav__dot" /> : null}
            {item.devOnly ? <StatusTag tone="muted">Dev</StatusTag> : null}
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
            <strong>Mobile execution</strong>
            <small>{activeCount} automations · on-device</small>
          </div>
          <StatusTag tone="forest">Android</StatusTag>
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
            <a className="search-pill" href="#/app/map">
              <span>Open map</span>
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

        <main className="content" id="workspace-main">
          {children}
        </main>
        <nav className="bottom-nav" aria-label="Mobile navigation">
          {navItems.filter((item) => !item.devOnly).map((item, index) => <a key={item.path} href={`#${item.path}`} aria-current={route === item.path ? 'page' : undefined}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
              <path d={['M3 11 12 3l9 8v10h-6v-7H9v7H3Z','m13 2-9 12h7l-1 8 10-13h-7Z','m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2Zm6-2v16m6-14v16','M4 5h16M4 12h16M4 19h16','M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2'][index]} />
            </svg><span>{item.label === 'Automations' ? 'Rules' : item.label}</span>
          </a>)}
        </nav>
      </div>
    </div>
  );
}
