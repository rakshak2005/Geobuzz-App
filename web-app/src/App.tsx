import { presetDraft, type Preset } from './lib/presets';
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
import { SimulationLab } from './pages/SimulationLab';
import { WelcomeGuide } from './components/WelcomeGuide';
import { isDevLabEnabled } from './lib/devMode';

const welcomeKey = (userId: string) => `geobuzz.welcomeGuide.shown.${userId}`;

function hasSeenWelcome(userId: string): boolean {
  try {
    return localStorage.getItem(welcomeKey(userId)) === '1';
  } catch {
    return false;
  }
}

function markWelcomeSeen(userId: string) {
  try {
    localStorage.setItem(welcomeKey(userId), '1');
  } catch {
    /* ignore */
  }
}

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
  const [editor, setEditor] = useState<{ rule: Rule | null; preset?: Preset } | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);

  // First visit into the workspace shows the welcome guide once per account.
  useEffect(() => {
    if (booting || !user) {
      if (!user) setGuideOpen(false);
      return;
    }
    if (!hasSeenWelcome(user.id)) setGuideOpen(true);
  }, [booting, user]);

  const closeGuide = () => {
    if (user) markWelcomeSeen(user.id);
    setGuideOpen(false);
  };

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
    const openGuide = () => setGuideOpen(true);

    let page = (
      <Overview
        onNew={openNew}
        onPreset={(preset) => setEditor({ rule: null, preset })}
        onOpenGuide={openGuide}
      />
    );
    if (route.startsWith('/app/automations')) {
      page = <Automations onNew={openNew} onEdit={openEdit} />;
    } else if (route.startsWith('/app/map')) {
      page = <MapPage onNew={openNew} />;
    } else if (route.startsWith('/app/activity')) {
      page = <Activity />;
    } else if (route.startsWith('/app/settings')) {
      page = <Settings />;
    } else if (route.startsWith('/app/lab')) {
      page = isDevLabEnabled() ? (
        <SimulationLab />
      ) : (
        <Overview
          onNew={openNew}
          onPreset={(preset) => setEditor({ rule: null, preset })}
          onOpenGuide={openGuide}
        />
      );
    }

    return (
      <>
        <AppShell route={route.startsWith('/app') ? route : '/app'}>
          {page}
        </AppShell>
        {editor ? (
          <RuleEditor
            rule={editor.rule}
            initial={editor.preset ? presetDraft(editor.preset) : undefined}
            onClose={() => {
              setEditor(null);
              void refresh();
            }}
          />
        ) : null}
        <WelcomeGuide open={guideOpen} onClose={closeGuide} />
      </>
    );
  }

  if (route.startsWith('/signin') || route.startsWith('/signup')) {
    return (
      <AuthPage
        mode={route.startsWith('/signup') ? 'signup' : 'signin'}
        onModeChange={(mode) => {
          window.location.hash = mode === 'signup' ? '#/signup' : '#/signin';
        }}
      />
    );
  }

  return (
    <Landing
      onLogin={() => {
        window.location.hash = '#/signin';
      }}
      onStart={() => {
        window.location.hash = '#/signup';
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
