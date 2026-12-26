import { PlaceSearch } from './PlaceSearch';
import { TileMap } from './TileMap';
import { useEffect, useState } from 'react';
import { formatAccuracy, MAX_LIVE_ACCURACY_METERS, useLiveLocation } from '../lib/location';
import type { ActionType, Rule, RuleDraft, TriggerType } from '../lib/types';
import { useWorkspace } from '../lib/workspace';
import { Button, Checkbox, Field, Modal } from './ui';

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
  initial,
}: {
  rule: Rule | null;
  initial?: RuleDraft;
  onClose: () => void;
}) {
  const { position: livePosition, error: locationError, status: locationStatus, start: retryLocation } = useLiveLocation();
  const seed = rule ?? initial;
  const { saveRule } = useWorkspace();
  const [name, setName] = useState(seed?.name ?? '');
  const [placeName, setPlaceName] = useState(seed?.location.name ?? '');
  const [address, setAddress] = useState(seed?.location.address ?? '');
  const [lat, setLat] = useState(String(seed?.location.latitude ?? 12.9716));
  const [lng, setLng] = useState(String(seed?.location.longitude ?? 77.5946));
  const [radius, setRadius] = useState(String(seed?.radius ?? 150));
  const [trigger, setTrigger] = useState<TriggerType>(seed?.trigger.type ?? 'ENTER');
  const [action, setAction] = useState<ActionType>(seed?.action.type ?? 'ALARM');
  const [alarmDuration, setAlarmDuration] = useState(
    String(seed?.action.alarmDurationSeconds ?? 15),
  );
  const [soundMode, setSoundMode] = useState(
    seed?.action.soundProfileMode ?? 'SILENT',
  );
  const [reminderTitle, setReminderTitle] = useState(
    seed?.action.reminderTitle ?? '',
  );
  const [reminderMessage, setReminderMessage] = useState(
    seed?.action.reminderMessage ?? '',
  );
  const [nearDistance, setNearDistance] = useState(String(seed?.trigger.nearThresholdMeters ?? 500));
  const [triggerImmediatelyIfInside, setTriggerImmediatelyIfInside] = useState(
    seed?.trigger.triggerImmediatelyIfInside ?? false,
  );
  const [exitMode, setExitMode] = useState(seed?.action.exitSoundProfileMode ?? 'RESTORE');
  const [oneTime, setOneTime] = useState(seed?.action.isOneTime ?? false);
  const [mapRecenter, setMapRecenter] = useState(0);
  const [selected, setSelected] = useState(Boolean(rule));
  const [smsRecipient, setSmsRecipient] = useState(seed?.action.smsRecipient ?? '');
  const [sendSms, setSendSms] = useState(seed?.action.smsRecipient != null);
  const [active, setActive] = useState(seed?.isActive ?? true);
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
        const accuracy = position.coords.accuracy;
        if (
          !Number.isFinite(accuracy) ||
          accuracy <= 0 ||
          accuracy > MAX_LIVE_ACCURACY_METERS
        ) {
          setError(
            `Your browser only returned an approximate location (±${formatAccuracy(accuracy)}). Enter the coordinates manually or try again with precise location enabled.`,
          );
          setLocating(false);
          return;
        }
        setError(null);
        setSelected(true);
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
    if (!selected) { setError('Select your destination on the map or use your current location.'); return; }
    if (trigger === 'NEAR' && (!Number.isFinite(Number(nearDistance)) || Number(nearDistance) < Number(radius) || Number(nearDistance) > 50000)) {
      setError('Approach distance must be at least the radius and at most 50000 metres.'); return;
    }
    if (action === 'ALARM' && (!Number.isFinite(Number(alarmDuration)) || Number(alarmDuration) < 1 || Number(alarmDuration) > 300)) {
      setError('Alarm duration must be between 1 and 300 seconds.'); return;
    }
    if (sendSms && action === 'REMINDER' && (!/^\+?[1-9]\d{6,14}$/.test(smsRecipient.trim()) || !reminderMessage.trim())) { setError('Enter a valid phone number with country code and a message.'); return; }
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
        nearThresholdMeters: trigger === 'NEAR' ? Number(nearDistance) : null,
        triggerImmediatelyIfInside:
          trigger !== 'NEAR' ? triggerImmediatelyIfInside : false,
      },
      action: {
        type: action,
        alarmDurationSeconds: action === 'ALARM' ? Number(alarmDuration) || 15 : null,
        alarmVibrate: action === 'ALARM',
        soundProfileMode: action === 'SOUND_PROFILE' ? soundMode : null,
        smsRecipient: action === 'REMINDER' && sendSms ? smsRecipient.trim() : null,
        reminderTitle: action === 'REMINDER' ? reminderTitle.trim() : null,
        reminderMessage: action === 'REMINDER' ? reminderMessage.trim() : null,
        exitSoundProfileMode: action === 'SOUND_PROFILE' ? exitMode : null,
        isOneTime: oneTime,
      },
      isActive: active,
    };

    setSaving(true);
    const ok = await saveRule(draft, rule?.id);
    setSaving(false);
    if (ok) onClose();
    else setError('Could not save this automation. Check your connection and try again.');
  }

  return (
    <Modal
      open
      title={rule ? 'Edit automation' : initial ? initial.name : 'Create your automation'}
      onClose={onClose}
      width={780}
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
        <p>Choose a place, decide when to act, then review your settings. Your Android phone runs the automation.</p>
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

        <PlaceSearch onSelect={(place) => {
          setPlaceName(place.name); setAddress(place.address);
          setLat(String(place.lat)); setLng(String(place.lng)); setSelected(true);
          setMapRecenter((value) => value + 1); setError(null);
        }} />
        <p>Tap the map to choose your destination. Drag to pan and use the zoom controls.</p>
        <TileMap height={300} recenterKey={mapRecenter}
          center={!selected && livePosition ? livePosition : { lat: Number(lat) || 0, lng: Number(lng) || 0 }}
          markers={[
            ...(livePosition ? [{ id: 'me', lat: livePosition.lat, lng: livePosition.lng,
              label: livePosition.accuracy > MAX_LIVE_ACCURACY_METERS ? 'You (approximate)' : 'You are here',
              radius: livePosition.accuracy, color: '#315cf4', kind: 'me' as const }] : []),
            ...(selected ? [{ id: 'destination', lat: Number(lat), lng: Number(lng),
              label: placeName || 'Destination', radius: Number(radius) || 150 }] : []),
          ]}
          onSelect={(point) => { setLat(point.lat.toFixed(6)); setLng(point.lng.toFixed(6)); setSelected(true); }}
        />
        <div role="status" className="rule-form__inline">
          <small>{livePosition
            ? 'Blue dot: your location (accuracy ?' + formatAccuracy(livePosition.accuracy) + '). Tap the map to choose your destination.'
            : locationError || (locationStatus === 'locating' ? 'Finding your current location...' : 'Current location is not available. You can still select your destination.')}</small>
          {!livePosition ? <Button type="button" size="sm" variant="ghost" onClick={retryLocation}>Find my location</Button> : null}
        </div>
        <div className="form-grid form-grid--3">
          <Field
            label="Latitude"
            inputMode="decimal"
            value={lat}
            onChange={(event) => { setLat(event.target.value); setSelected(true); }}
          />
          <Field
            label="Longitude"
            inputMode="decimal"
            value={lng}
            onChange={(event) => { setLng(event.target.value); setSelected(true); }}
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
            Alarm checks run while this browser tab is open and precise location is available; background checks require the mobile app.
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

        {trigger === 'NEAR' ? <div className="form-grid">
          <Field label="Estimate alert distance from minutes before arrival" type="number" min="1" placeholder="Minutes (assumes 30 km/h)" onChange={(e) => { const minutes = Number(e.target.value); if (minutes > 0) setNearDistance(String(Math.min(50000, Math.max(Number(radius), Math.round(minutes * 500))))); }} />
          <small>Estimate assumes 30 km/h and straight-line distance. Traffic, train speed and route shape can change actual warning time. Adjust the distance below for your journey.</small>
        </div> : null}
        {trigger === 'NEAR' ? <Field label="Alert distance before destination (metres)" type="number" value={nearDistance} onChange={(e) => setNearDistance(e.target.value)} /> : null}
        {trigger !== 'NEAR' ? (
          <Checkbox
            checked={triggerImmediatelyIfInside}
            onChange={setTriggerImmediatelyIfInside}
          >
            Trigger immediately if already inside radius
          </Checkbox>
        ) : null}
        <small>Approach alerts use distance, not a live arrival-time prediction. Automatic alarms play while this browser tab is open; precise location is recommended, and background alarms require the mobile app and its permissions.</small>
        {action === 'SOUND_PROFILE' && trigger === 'ENTER_AND_EXIT' ? (
          <label className="field"><span>When leaving</span><select className="field__input" value={exitMode} onChange={(e) => setExitMode(e.target.value)}>
            <option value="RESTORE">Restore previous sound</option><option value="NORMAL">Normal sound</option><option value="NONE">Keep current sound</option>
          </select></label>
        ) : null}
        <Checkbox checked={oneTime} onChange={setOneTime}>Run only once</Checkbox>
        {action === 'REMINDER' ? <p>SMS requires the Android app, SMS permission and an active SIM. Carrier charges may apply.</p> : null}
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
              <option value="SILENT">Silent</option>
              <option value="VIBRATE">Vibrate</option>
              <option value="NORMAL">Normal</option>

            </select>
          </label>
        ) : null}

        {action === 'REMINDER' ? <><label><input type="checkbox" checked={sendSms} onChange={(e) => setSendSms(e.target.checked)} /> Send SMS from my Android phone</label>{sendSms ? <Field label="Recipient phone number (with country code)" value={smsRecipient} onChange={(e) => setSmsRecipient(e.target.value)} /> : null}</> : null}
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
