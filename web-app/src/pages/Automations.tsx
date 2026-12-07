import { useMemo, useState } from 'react';
import type { Rule } from '../lib/types';
import { useWorkspace } from '../lib/workspace';
import {
  ACTION_ICON,
  actionTone,
  Button,
  EmptyState,
  Eyebrow,
  Modal,
  Panel,
  StatusTag,
  ruleSentence,
} from '../components/ui';

const FILTERS = ['All', 'Active', 'Paused', 'Alarms', 'Sound', 'Reminders'] as const;
type Filter = (typeof FILTERS)[number];

export function Automations({
  onNew,
  onEdit,
}: {
  onNew: () => void;
  onEdit: (rule: Rule) => void;
}) {
  const { rules, loading, toggleRule, deleteRule, testRule } = useWorkspace();
  const [filter, setFilter] = useState<Filter>('All');
  const [query, setQuery] = useState('');
  const [pendingDelete, setPendingDelete] = useState<Rule | null>(null);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rules.filter((rule) => {
      if (
        needle &&
        !rule.name.toLowerCase().includes(needle) &&
        !rule.location.name.toLowerCase().includes(needle)
      ) {
        return false;
      }
      switch (filter) {
        case 'Active':
          return rule.isActive;
        case 'Paused':
          return !rule.isActive;
        case 'Alarms':
          return rule.action.type === 'ALARM';
        case 'Sound':
          return rule.action.type === 'SOUND_PROFILE';
        case 'Reminders':
          return rule.action.type === 'REMINDER';
        default:
          return true;
      }
    });
  }, [rules, filter, query]);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <Eyebrow>Workspace</Eyebrow>
          <h1 className="display">Automations.</h1>
          <p>
            {rules.filter((rule) => rule.isActive).length} active · {rules.length}{' '}
            total · built for the way you move.
          </p>
        </div>
        <Button icon={<span aria-hidden>＋</span>} onClick={onNew}>
          New automation
        </Button>
      </header>

      <div className="toolbar">
        <div className="toolbar__search">
          <span aria-hidden>⌕</span>
          <input
            placeholder="Search automations or places…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search automations"
          />
        </div>
        <div className="chip-row">
          {FILTERS.map((option) => (
            <button
              key={option}
              className={`chip${filter === option ? ' is-active' : ''}`}
              onClick={() => setFilter(option)}
            >
              {option}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <Panel className="loading-panel">
          <span className="spinner spinner--dark" />
          Loading your automations…
        </Panel>
      ) : visible.length === 0 ? (
        <Panel>
          <EmptyState
            icon="⚡"
            title={
              rules.length === 0
                ? 'Your first automation starts here'
                : 'Nothing matches this filter'
            }
            body={
              rules.length === 0
                ? 'Choose a place, a boundary and an action. GeoBuzz does the rest — quietly.'
                : 'Try a different search term, or clear the filters.'
            }
            action={
              rules.length === 0 ? (
                <Button variant="outline" onClick={onNew}>
                  Create automation
                </Button>
              ) : (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setFilter('All');
                    setQuery('');
                  }}
                >
                  Clear filters
                </Button>
              )
            }
          />
        </Panel>
      ) : (
        <ul className="rule-list">
          {visible.map((rule) => (
            <li key={rule.id}>
              <Panel className={`rule-card${rule.isActive ? '' : ' is-paused'}`}>
                <button
                  className="rule-card__main"
                  onClick={() => onEdit(rule)}
                  title="Edit automation"
                >
                  <span
                    className={`rule-icon rule-icon--${actionTone(rule.action.type)}`}
                  >
                    {ACTION_ICON[rule.action.type]}
                  </span>
                  <div>
                    <div className="rule-card__title">
                      <strong>{rule.name}</strong>
                      <StatusTag tone={rule.isActive ? 'forest' : 'muted'}>
                        {rule.isActive ? 'Active' : 'Paused'}
                      </StatusTag>
                    </div>
                    <p>{ruleSentence(rule)}</p>
                    <small>
                      {rule.location.name} · {rule.radius} m radius ·{' '}
                      {rule.trigger.type.replaceAll('_', ' ').toLowerCase()}
                    </small>
                  </div>
                </button>

                <div className="rule-card__actions">
                  <button
                    className={`switch${rule.isActive ? ' is-on' : ''}`}
                    onClick={() => void toggleRule(rule)}
                    aria-pressed={rule.isActive}
                    aria-label={`Toggle ${rule.name}`}
                  >
                    <span />
                  </button>
                  <button
                    className="icon-btn"
                    title="Test trigger"
                    onClick={() => void testRule(rule)}
                  >
                    ▷
                  </button>
                  <button
                    className="icon-btn"
                    title="Edit"
                    onClick={() => onEdit(rule)}
                  >
                    ✎
                  </button>
                  <button
                    className="icon-btn icon-btn--danger"
                    title="Delete"
                    onClick={() => setPendingDelete(rule)}
                  >
                    ×
                  </button>
                </div>
              </Panel>
            </li>
          ))}
        </ul>
      )}

      <Panel className="templates">
        <Eyebrow>Start from a template</Eyebrow>
        <h3>Popular routines, one tap away</h3>
        <div className="templates__row">
          {[
            ['Work silence', 'Office · arrive → silent'],
            ['Bus stop alert', 'Transit · approach → alarm'],
            ['Home Wi-Fi', 'Home · arrive → Wi-Fi'],
            ['Grocery note', 'Market · arrive → reminder'],
          ].map(([title, body]) => (
            <button key={title} className="template" onClick={onNew}>
              <strong>{title}</strong>
              <small>{body}</small>
              <span aria-hidden>→</span>
            </button>
          ))}
        </div>
      </Panel>

      <Modal
        open={pendingDelete !== null}
        title="Delete automation?"
        onClose={() => setPendingDelete(null)}
        width={440}
        footer={
          <>
            <Button variant="ghost" onClick={() => setPendingDelete(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                if (!pendingDelete) return;
                const ok = await deleteRule(pendingDelete.id);
                if (ok) setPendingDelete(null);
              }}
            >
              Delete
            </Button>
          </>
        }
      >
        <p className="modal__text">
          “{pendingDelete?.name}” will be removed from the cloud and from every
          signed-in device. This cannot be undone.
        </p>
      </Modal>
    </div>
  );
}
