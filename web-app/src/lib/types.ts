
// Shared API types. Field names mirror the Express responses exactly
// (`backend/routes/rules.js` → `formatRule`).

export type TriggerType = 'ENTER' | 'EXIT' | 'ENTER_AND_EXIT' | 'NEAR';

export type ActionType =
  | 'ALARM'
  | 'SOUND_PROFILE'
  | 'WIFI'
  | 'BLUETOOTH'
  | 'REMINDER';

export interface User {
  id: string;
  name: string;
  email: string;
  createdAt?: string;
}

export interface GeoLocation {
  name: string;
  latitude: number;
  longitude: number;
  address?: string;
}

export interface RuleTrigger {
  type: TriggerType;
  nearThresholdMeters?: number | null;
  triggerImmediatelyIfInside?: boolean;
}

export interface RuleAction {
  type: ActionType;
  soundProfileMode?: string | null;
  exitSoundProfileMode?: string | null;
  alarmDurationSeconds?: number | null;
  alarmVibrate?: boolean | null;
  smsRecipient?: string | null;
  reminderTitle?: string | null;
  reminderMessage?: string | null;
  isOneTime?: boolean | null;
}

export interface Rule {
  id: string;
  userId: string;
  name: string;
  location: GeoLocation;
  radius: number;
  trigger: RuleTrigger;
  action: RuleAction;
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface RuleDraft {
  name: string;
  location: GeoLocation;
  radius: number;
  trigger: RuleTrigger;
  action: RuleAction;
  isActive: boolean;
}

export interface HistoryEntry {
  id: string;
  user_id?: string;
  rule_id?: string | null;
  rule_name: string;
  location_name: string;
  trigger_type: string;
  action_type: string;
  status: string;
  message: string;
  timestamp: string;
}

export interface AuthResponse {
  success: boolean;
  token: string;
  user: User;
  message?: string;
}

export const ACTION_LABEL: Record<ActionType, string> = {
  ALARM: 'Alarm',
  SOUND_PROFILE: 'Sound profile',
  WIFI: 'Wi-Fi controls',
  BLUETOOTH: 'Bluetooth controls',
  REMINDER: 'Reminder',
};

export const TRIGGER_LABEL: Record<TriggerType, string> = {
  ENTER: 'When you arrive',
  EXIT: 'When you leave',
  ENTER_AND_EXIT: 'On arrival or leaving',
  NEAR: 'When you approach',
};

export const BRAND_ACCENT = '#14563F';
