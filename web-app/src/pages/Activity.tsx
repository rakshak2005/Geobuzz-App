import { useMemo, useState } from 'react';
import { useWorkspace } from '../lib/workspace';
import {
  Button,
  Eyebrow,
  EmptyState,
  Modal,
  Panel,
  StatusTag,
  formatDay,
  formatTime,
} from '../components/ui';

const FILTERS = [
  ['ALL', 'All events'],
  ['SOUND_PROFILE', 'Sound'],
  ['ALARM', 'Alarms'],
  ['REMINDER', 'Reminders'],
  ['WIFI', 'Wi-Fi'],
  ['BLUETOOTH', 'Bluetooth'],
] as const;

export function Activity() {
  const { history, clearHistory, loading } = useWorkspace();
  const [filter, setFilter] = useState<string>('ALL');
  const [confirmClear, setConfirmClear] = useState(false);

  const visible = useMemo(
    () =>
      filter === 'ALL'
        ? history
        : history.filter((item) => item.action_type === filter),
    [history, filter],
  );

  const groups = useMemo(() => {
    const map = new Map<string, typeof visible>();
    for (const item of visible) {
      const key = formatDay(item.timestamp);
      const bucket = map.get(key) ?? [];
      bucket.push(item);
      map.set(key, bucket);
    }
    return Array.from(map.entries());
  }, [visible]);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <Eyebrow>Audit trail</Eyebrow>
          <h1 className="display">Activity.</h1>
          <p>
            Every trigger, test and boundary crossing — stored on device first,
            synced when you are online.
          </p>
        </div>
        {history.length > 0 ? (
          <Button variant="outline" onClick={() => setConfirmClear(true)}>
            Clear history
          </Button>
        ) : null}
      </header>

      <div className="chip-row chip-row--wrap">
        {FILTERS.map(([value, label]) => (
          <button
            key={value}
            className={`chip${filter === value ? ' is-active' : ''}`}
            onClick={() => setFilter(value)}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <Panel className="loading-panel">
          <span className="spinner spinner--dark" /> Loading activity…
        </Panel>
      ) : visible.length === 0 ? (
        <Panel>
          <EmptyState
            icon="≡"
            title={history.length === 0 ? 'No activity yet' : 'Nothing in this filter'}
            body={
              history.length === 0
                ? 'Cross a boundary or test an automation and it will appear here.'
                : 'Choose another event type to see more of the timeline.'
            }
            action={
              <Button
                variant="ghost"
                onClick={() => setFilter('ALL')}
              >
                Show all events
              </Button>
            }
          />
        </Panel>
      ) : (
        groups.map(([day, items]) => (
          <section key={day} className="activity-group">
            <Eyebrow>{day}</Eyebrow>
            <ul>
              {items.map((item) => {
                const ok = item.status === 'SUCCESS';
                return (
                  <li key={item.id}>
                    <Panel className="activity-item">
                      <span className={`activity-item__mark ${ok ? 'is-ok' : 'is-warn'}`}>
                        {ok ? '✓' : '!'}
                      </span>
                      <div>
                        <div className="activity-item__top">
                          <strong>{item.rule_name}</strong>
                          <StatusTag tone="muted">
                            {item.trigger_type.replaceAll('_', ' ')}
                          </StatusTag>
                        </div>
                        <small>
                          {item.location_name} · {item.message || item.status}
                        </small>
                      </div>
                      <time>{formatTime(item.timestamp)}</time>
                    </Panel>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}

      <Modal
        open={confirmClear}
        title="Clear all activity?"
        onClose={() => setConfirmClear(false)}
        width={440}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmClear(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                const ok = await clearHistory();
                if (ok) setConfirmClear(false);
              }}
            >
              Clear
            </Button>
          </>
        }
      >
        <p className="modal__text">
          This removes every recorded trigger from the cloud and from the mobile
          app. It cannot be undone.
        </p>
      </Modal>
    </div>
  );
}
