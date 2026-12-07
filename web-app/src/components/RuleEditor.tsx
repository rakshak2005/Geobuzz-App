import { useEffect, useState } from 'react';
import type { ActionType, Rule, RuleDraft, TriggerType } from '../lib/types';
import { useWorkspace } from '../lib/workspace';
import { Button, Field, Modal } from './ui';

const TRIGGERS: Array<{ value: TriggerType; label: string }> = [
  { value: 'ENTER', label: 'When I arrive' },
  { value: 'EXIT', label: 'When I leave' },
  { value: 'ENTER_AND_EXIT', label: 'Arriving or leaving' },
  { value: 'NEAR', label: 'When I approach' },
];

const ACTIONS: Array<{ value: ActionType; label: string }> = [
  { value: 'ALARM', label: 'Sound an alarm' },
  { value: 'SOUND_PROFILE', label: 'Switch sound profile' },
  { value: 'WIFI', label: 'Open Wi-Fi controls' },
  { value: 'BLUETOOTH', label: 'Open Bluetooth controls' },
  { value: 'REMINDER', label: 'Send a reminder' },
];

export function RuleEditor({
  rule,
  onClose,
}: {
  rule: Rule | null;
  onClose: () => void;
}) {
  const { saveRule } = useWorkspace();
  const [name, setName] = useState(rule?.name ?? '');
  const [placeName, setPlaceName] = useState(rule?.location.name ?? '');
  const [address, setAddress] = useState(rule?.location.address ?? '');
  const [lat, setLat] = useState(String(rule?.location.latitude ?? 12.9716));
  const [lng, setLng] = useState(String(rule?.location.longitude ?? 77.5946));
  const [radius, setRadius] = useState(String(rule?.radius ?? 150));
  const [trigger, setTrigger] = useState<TriggerType>(rule?.trigger.type ?? 'ENTER');
  const [action, setAction] = useState<ActionType>(rule?.action.type ?? 'ALARM');
  const [alarmDuration, setAlarmDuration] = useState(
    String(rule?.action.alarmDurationSeconds ?? 15),
  );
  const [soundMode, setSoundMode] = useState(
    rule?.action.soundProfileMode ?? 'silent',
  );
  const [reminderTitle, setReminderTitle] = useState(
    rule?.action.reminderTitle ?? '',
  );
  const [reminderMessage, setReminderMessage] = useState(
    rule?.action.reminderMessage ?? '',
  );
  const [active, setActive] = useState(rule?.isActive ?? true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    setError(null);
  }, [rule]);

  async function useCurrentLocation() {
    if (!navigator.geolocation) {
      setError('This browser does not expose a location API.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLat(position.coords.latitude.toFixed(6));
        setLng(position.coords.longitude.toFixed(6));
        setLocating(false);
      },
      () => {
        setError('Location permission was refused. Enter coordinates manually.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError('Give this automation a name so you recognise it later.');
      return;
    }
    if (placeName.trim().length < 2) {
      setError('Add the place name (for example “Studio”).');
      return;
    }
    const latitude = Number(lat);
    const longitude = Number(lng);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
      setError('Latitude must be a number between -90 and 90.');
      return;
    }
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      setError('Longitude must be a number between -180 and 180.');
      return;
    }
    const radiusValue = Number(radius);
    if (!Number.isFinite(radiusValue) || radiusValue < 50 || radiusValue > 5000) {
      setError('Choose a radius between 50 and 5000 metres.');
      return;
    }

    const draft: RuleDraft = {
      name: name.trim(),
      location: {
        name: placeName.trim(),
        latitude,
        longitude,
        address: address.trim(),
      },
      radius: radiusValue,
      trigger: {
        type: trigger,
        nearThresholdMeters: trigger === 'NEAR' ? 300 : null,
        triggerImmediatelyIfInside: false,
      },
      action: {
        type: action,
        alarmDurationSeconds: action === 'ALARM' ? Number(alarmDuration) || 15 : null,
        alarmVibrate: action === 'ALARM',
        soundProfileMode: action === 'SOUND_PROFILE' ? soundMode : null,
        reminderTitle: action === 'REMINDER' ? reminderTitle.trim() : null,
        reminderMessage: action === 'REMINDER' ? reminderMessage.trim() : null,
        isOneTime: false,
      },
      isActive: active,
    };

    setSaving(true);
    const ok = await saveRule(draft, rule?.id);
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <Modal
      open
      title={rule ? 'Edit automation' : 'New automation'}
      onClose={onClose}
      width={620}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="rule-form" loading={saving}>
            {rule ? 'Save changes' : 'Create automation'}
          </Button>
        </>
      }
    >
      <form id="rule-form" className="rule-form" onSubmit={submit}>
        <Field
          label="Automation name"
          placeholder="Silence at the studio"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />

        <div className="form-grid">
          <Field
            label="Place name"
            placeholder="Studio"
            value={placeName}
            onChange={(event) => setPlaceName(event.target.value)}
          />
          <Field
            label="Address (optional)"
            placeholder="Indiranagar, Bengaluru"
            value={address}
            onChange={(event) => setAddress(event.target.value)}
          />
        </div>

        <div className="form-grid form-grid--3">
          <Field
            label="Latitude"
            inputMode="decimal"
            value={lat}
            onChange={(event) => setLat(event.target.value)}
          />
          <Field
            label="Longitude"
            inputMode="decimal"
            value={lng}
            onChange={(event) => setLng(event.target.value)}
          />
          <Field
            label="Radius (m)"
            inputMode="numeric"
            value={radius}
            onChange={(event) => setRadius(event.target.value)}
          />
        </div>

        <div className="rule-form__inline">
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={locating}
            onClick={useCurrentLocation}
          >
            Use my current location
          </Button>
          <small>
            The mobile app evaluates the geofence; the web console stores the
            place and its rule.
          </small>
        </div>

        <div className="form-grid">
          <label className="field">
            <span className="field__label">Trigger</span>
            <select
              className="field__input"
              value={trigger}
              onChange={(event) => setTrigger(event.target.value as TriggerType)}
            >
              {TRIGGERS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span className="field__label">Action</span>
            <select
              className="field__input"
              value={action}
              onChange={(event) => setAction(event.target.value as ActionType)}
            >
              {ACTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {action === 'ALARM' ? (
          <Field
            label="Alarm duration (seconds)"
            inputMode="numeric"
            value={alarmDuration}
            onChange={(event) => setAlarmDuration(event.target.value)}
          />
        ) : null}

        {action === 'SOUND_PROFILE' ? (
          <label className="field">
            <span className="field__label">Sound profile</span>
            <select
              className="field__input"
              value={soundMode}
              onChange={(event) => setSoundMode(event.target.value)}
            >
              <option value="silent">Silent</option>
              <option value="vibrate">Vibrate</option>
              <option value="normal">Normal</option>
              <option value="loud">Loud</option>
            </select>
          </label>
        ) : null}

        {action === 'REMINDER' ? (
          <div className="form-grid">
            <Field
              label="Reminder title"
              placeholder="Take the keys"
              value={reminderTitle}
              onChange={(event) => setReminderTitle(event.target.value)}
            />
            <Field
              label="Reminder message"
              placeholder="You always forget them on the counter"
              value={reminderMessage}
              onChange={(event) => setReminderMessage(event.target.value)}
            />
          </div>
        ) : null}

        <label className="checkbox">
          <input
            type="checkbox"
            checked={active}
            onChange={(event) => setActive(event.target.checked)}
          />
          <span className="checkbox__box" aria-hidden>
            ✓
          </span>
          <span>Enable this automation right away</span>
        </label>

        {error ? (
          <div className="form-error" role="alert">
            {error}
          </div>
        ) : null}
      </form>
    </Modal>
  );
}
