import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';
import { useEffect } from 'react';
import type { ActionType, Rule, TriggerType } from '../lib/types';

// ============================================================================
// GeoBuzz design system (web) — mirrors the Flutter premium theme:
// warm paper, ink type, hairline borders, one forest accent.
// ============================================================================

export function Brand({
  size = 'md',
  tone = 'dark',
}: {
  size?: 'sm' | 'md' | 'lg';
  tone?: 'dark' | 'light';
}) {
  const px = size === 'lg' ? 22 : size === 'md' ? 19 : 16;
  const g = tone === 'dark' ? '#14563F' : '#8FC7A8';
  const i = tone === 'dark' ? '#131A16' : '#F7F3E7';
  return (
    <span className="brand" style={{ fontSize: px }} aria-label="GeoBuzz">
      <span style={{ color: i }}>Geo</span>
      <span style={{ color: g }}>Buzz</span>
    </span>
  );
}

export function Panel({
  children,
  className = '',
  dark = false,
  padded = true,
}: {
  children: ReactNode;
  className?: string;
  dark?: boolean;
  padded?: boolean;
}) {
  return (
    <div
      className={`panel${dark ? ' panel--dark' : ''}${
        padded ? '' : ' panel--flush'
      } ${className}`.trim()}
    >
      {children}
    </div>
  );
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return <div className="eyebrow">{children}</div>;
}

export function SectionHeading({
  label,
  title,
  action,
  children,
}: {
  label: string;
  title: string;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="section-heading">
      <div>
        <Eyebrow>{label}</Eyebrow>
        <h3 className="section-title">{title}</h3>
        {children}
      </div>
      {action}
    </div>
  );
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'ink' | 'ghost' | 'outline' | 'danger';
  size?: 'sm' | 'md';
  icon?: ReactNode;
  loading?: boolean;
};

export function Button({
  variant = 'primary',
  size = 'md',
  icon,
  loading = false,
  children,
  className = '',
  disabled,
  ...rest
}: ButtonProps) {
  return (
    <button
      className={`btn btn--${variant} btn--${size} ${className}`.trim()}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? <span className="spinner" aria-hidden /> : icon}
      {children}
    </button>
  );
}

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string;
}

export function Field({ label, hint, error, id, ...rest }: FieldProps) {
  const fieldId = id ?? `field-${label.toLowerCase().replace(/\s+/g, '-')}`;
  return (
    <label className={`field${error ? ' field--error' : ''}`} htmlFor={fieldId}>
      <span className="field__label">{label}</span>
      <input id={fieldId} className="field__input" {...rest} />
      {error ? (
        <span className="field__error">{error}</span>
      ) : hint ? (
        <span className="field__hint">{hint}</span>
      ) : null}
    </label>
  );
}

export function Checkbox({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="checkbox">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="checkbox__box" aria-hidden>
        ✓
      </span>
      <span>{children}</span>
    </label>
  );
}

export function Avatar({
  name,
  size = 38,
  dark = false,
}: {
  name: string;
  size?: number;
  dark?: boolean;
}) {
  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'G';
  return (
    <span
      className={`avatar${dark ? ' avatar--dark' : ''}`}
      style={{ width: size, height: size, fontSize: size * 0.36 }}
    >
      {initials}
    </span>
  );
}

export function StatusTag({
  children,
  tone = 'forest',
}: {
  children: ReactNode;
  tone?: 'forest' | 'muted' | 'danger' | 'ochre';
}) {
  return <span className={`tag tag--${tone}`}>{children}</span>;
}

export function Modal({
  open,
  title,
  onClose,
  children,
  footer,
  width = 560,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
}) {
  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    const focusable = () => Array.from(dialog?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]'
    ) ?? []).filter((element) => element.getClientRects().length > 0);
    focusable()[0]?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'Tab') {
        const elements = focusable();
        const first = elements[0], last = elements[elements.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{ maxWidth: width }}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal__head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <div className="modal__body">{children}</div>
        {footer ? <div className="modal__foot">{footer}</div> : null}
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty__icon">{icon}</div>
      <h4>{title}</h4>
      <p>{body}</p>
      {action}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Rule presentation helpers
// ---------------------------------------------------------------------------

export const ACTION_ICON: Record<ActionType, string> = {
  ALARM: '⏰',
  SOUND_PROFILE: '🔇',
  WIFI: '📶',
  BLUETOOTH: '◍',
  REMINDER: '🔔',
};

export function actionTone(type: ActionType): 'forest' | 'terracotta' | 'slate' | 'ochre' {
  switch (type) {
    case 'ALARM':
      return 'terracotta';
    case 'SOUND_PROFILE':
      return 'forest';
    case 'WIFI':
      return 'slate';
    case 'BLUETOOTH':
      return 'ochre';
    default:
      return 'forest';
  }
}

export function triggerSentence(type: TriggerType): string {
  switch (type) {
    case 'ENTER':
      return 'When you arrive at';
    case 'EXIT':
      return 'When you leave';
    case 'ENTER_AND_EXIT':
      return 'When you arrive at or leave';
    case 'NEAR':
      return 'When you approach';
    default:
      return 'At';
  }
}

export function actionSentence(rule: Rule): string {
  const action = rule.action;
  switch (action.type) {
    case 'ALARM':
      return `sound a ${action.alarmDurationSeconds ?? 15}s alarm`;
    case 'SOUND_PROFILE':
      return `switch to ${(action.soundProfileMode ?? 'silent').toLowerCase()} mode`;
    case 'WIFI':
      return 'open Wi-Fi controls';
    case 'BLUETOOTH':
      return 'open Bluetooth controls';
    case 'REMINDER':
      return action.reminderTitle
        ? `send “${action.reminderTitle}”`
        : 'send a reminder';
    default:
      return 'run an action';
  }
}

export function ruleSentence(rule: Rule): string {
  const sentence = `${triggerSentence(rule.trigger.type)} ${rule.location.name}, ${actionSentence(rule)}.`;
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

export function formatRelative(timestamp: string): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '—';
  const diff = Date.now() - date.getTime();
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

export function formatTime(timestamp: string): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatDay(timestamp: string): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

export function isToday(timestamp: string): boolean {
  const date = new Date(timestamp);
  const now = new Date();
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
}
