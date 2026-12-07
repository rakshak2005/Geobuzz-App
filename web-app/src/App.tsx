import { useEffect, useState } from 'react';
import { AppShell } from './components/AppShell';
import { RuleEditor } from './components/RuleEditor';
import { AppProvider } from './lib/providers';
import { useAuth } from './lib/auth';
import { useWorkspace } from './lib/workspace';
import type { Rule } from './lib/types';
import { Brand } from './components/ui';
import { Landing } from './pages/Landing';
import { AuthPage } from './pages/AuthPage';
import { Overview } from './pages/Overview';
import { Automations } from './pages/Automations';
import { MapPage } from './pages/MapPage';
import { Activity } from './pages/Activity';
import { Settings } from './pages/Settings';

function useRoute(): string {
  const read = () => window.location.hash.replace(/^#/, '') || '/';
  const [route, setRoute] = useState(read);

  useEffect(() => {
    const onChange = () => setRoute(read());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  return route;
}

export function AppRoutes() {
  const route = useRoute();
  const { user, booting } = useAuth();
  const { refresh } = useWorkspace();
  const [editor, setEditor] = useState<{ rule: Rule | null } | null>(null);

  // Guard the authenticated area once auth has resolved.
  useEffect(() => {
    if (booting) return;
    if (!user && route.startsWith('/app')) {
      window.location.hash = '#/signin';
    }
  }, [booting, user, route]);

  if (booting) {
    return (
      <div className="boot">
        <Brand size="lg" />
        <span className="spinner spinner--dark" />
      </div>
    );
  }

  if (user) {
    const openNew = () => setEditor({ rule: null });
    const openEdit = (rule: Rule) => setEditor({ rule });

    let page = <Overview onNew={openNew} />;
    if (route.startsWith('/app/automations')) {
      page = <Automations onNew={openNew} onEdit={openEdit} />;
    } else if (route.startsWith('/app/map')) {
      page = <MapPage onNew={openNew} />;
    } else if (route.startsWith('/app/activity')) {
      page = <Activity />;
    } else if (route.startsWith('/app/settings')) {
      page = <Settings />;
    }

    return (
      <>
        <AppShell route={route.startsWith('/app') ? route : '/app'}>
          {page}
        </AppShell>
        {editor ? (
          <RuleEditor
            rule={editor.rule}
            onClose={() => {
              setEditor(null);
              void refresh();
            }}
          />
        ) : null}
      </>
    );
  }

  if (route.startsWith('/signin')) {
    return (
      <AuthPage
        mode="signin"
        onModeChange={() => {
          window.location.hash = '#/signup';
        }}
      />
    );
  }

  if (route.startsWith('/signup')) {
    return (
      <AuthPage
        mode="signup"
        onModeChange={() => {
          window.location.hash = '#/signin';
        }}
      />
    );
  }

  return (
    <Landing
      onEnter={() => {
        window.location.hash = '#/signin';
      }}
    />
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppRoutes />
    </AppProvider>
  );
}
