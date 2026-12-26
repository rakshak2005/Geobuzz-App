import { useState } from 'react';
import { Avatar, Button, Eyebrow, Modal, Panel, StatusTag } from '../components/ui';
import { useAuth } from '../lib/auth';
import { useWorkspace } from '../lib/workspace';
import { API_BASE_URL } from '../lib/api';

export function Settings() {
  const { user, logout } = useAuth();
  const { rules, history, error } = useWorkspace();
  const [dialog, setDialog] = useState<'privacy' | 'terms' | null>(null);
  const [note, setNote] = useState<string | null>(null);

  function requestNotifications() {
    if (!('Notification' in window)) {
      setNote('This browser does not support notifications.');
      return;
    }
    void Notification.requestPermission().then((permission) => {
      setNote(
        permission === 'granted'
          ? 'Browser notifications allowed. The mobile app still owns background geofencing.'
          : 'Notifications were not allowed. You can enable them in site settings.',
      );
    });
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <Eyebrow>System</Eyebrow>
          <h1 className="display">Settings</h1>
          <p>
            Your account, your device permissions and the quiet machinery behind
            GeoBuzz.
          </p>
        </div>
      </header>

      {note ? (
        <div className="banner" role="status">
          {note}
        </div>
      ) : null}

      <div className="split split--4-8">
        <Panel dark className="profile">
          <div className="profile__head">
            <Avatar name={user?.name ?? 'GeoBuzz'} size={52} dark />
            <div>
              <h3>{user?.name}</h3>
              <small>{user?.email}</small>
            </div>
          </div>
          <div className="engine__chips">
            <span>Signed in</span>
            <span>Private by design</span>
          </div>
          <dl className="profile__stats">
            <div>
              <dt>Automations</dt>
              <dd>{rules.length}</dd>
            </div>
            <div>
              <dt>Events kept</dt>
              <dd>{history.length}</dd>
            </div>
          </dl>
          <Button variant="outline" className="btn--on-dark" onClick={logout}>
            Sign out
          </Button>
        </Panel>

        <div className="stack">
          <Panel>
            <Eyebrow>Workspace</Eyebrow>
            <div className="settings-list">
              <Row
                title="API endpoint"
                subtitle={API_BASE_URL}
                trailing={<StatusTag>{error ? 'Check connection' : 'Configured'}</StatusTag>}
              />
              <Row
                title="Sync"
                subtitle="Automations and activity sync across Flutter and the web console"
                trailing={<StatusTag>Cloud sync</StatusTag>}
              />
              <Row
                title="Browser notifications"
                subtitle="Manage permission for browser notifications"
                action={
                  <Button size="sm" variant="ghost" onClick={requestNotifications}>
                    Allow
                  </Button>
                }
              />
            </div>
          </Panel>

          <Panel>
            <Eyebrow>About GeoBuzz</Eyebrow>
            <div className="settings-list">
              <Row
                title="Privacy notice"
                subtitle="How location data stays under your control"
                onClick={() => setDialog('privacy')}
              />
              <Row
                title="Terms of use"
                subtitle="The short, readable version"
                onClick={() => setDialog('terms')}
              />
              <Row
                title="Version"
                subtitle="GeoBuzz 1.0 · Flutter + React"
                trailing={<StatusTag>1.0</StatusTag>}
              />
            </div>
          </Panel>
        </div>
      </div>

      <Modal
        open={dialog !== null}
        title={dialog === 'privacy' ? 'Private by design' : 'Terms of use'}
        onClose={() => setDialog(null)}
        width={520}
        footer={
          <Button variant="ghost" onClick={() => setDialog(null)}>
            Close
          </Button>
        }
      >
        <p className="modal__text">
          {dialog === 'privacy'
            ? 'GeoBuzz evaluates geofences and automations on your device. Your precise location history is never sold, tracked or shared with third parties. Cloud sync stores only the automations and activity you choose to keep, tied to your account.'
            : 'Use GeoBuzz safely and lawfully. Location automations are convenience features, not safety-critical systems. Always pay attention to your surroundings and never rely on an alarm as your only reminder.'}
        </p>
      </Modal>
    </div>
  );
}

function Row({
  title,
  subtitle,
  trailing,
  action,
  onClick,
}: {
  title: string;
  subtitle: string;
  trailing?: React.ReactNode;
  action?: React.ReactNode;
  onClick?: () => void;
}) {
  const content = (
    <>
      <div>
        <strong>{title}</strong>
        <small>{subtitle}</small>
      </div>
      {trailing}
      {action}
      {onClick ? <span className="settings-row__arrow">›</span> : null}
    </>
  );

  if (onClick) {
    return (
      <button className="settings-row" onClick={onClick}>
        {content}
      </button>
    );
  }
  return <div className="settings-row">{content}</div>;
}
