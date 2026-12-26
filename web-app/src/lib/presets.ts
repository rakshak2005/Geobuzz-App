import type { RuleDraft } from './types';

export const PRESETS = [
  { id: 'bus', title: 'Bus destination alarm', detail: 'Alert before your stop', action: 'ALARM', trigger: 'NEAR', distance: 1000 },
  { id: 'train', title: 'Train destination alarm', detail: 'Alert as you approach your station', action: 'ALARM', trigger: 'NEAR', distance: 3000 },
  { id: 'quiet', title: 'Auto silent and restore', detail: 'Silent on arrival, restore sound on leaving', action: 'SOUND_PROFILE', trigger: 'ENTER_AND_EXIT', distance: 300 },
  { id: 'arrived', title: 'Send reached SMS', detail: 'Text someone when you arrive', action: 'REMINDER', trigger: 'ENTER', distance: 300 },
  { id: 'nearby', title: 'Send almost there SMS', detail: 'Text someone before you arrive', action: 'REMINDER', trigger: 'NEAR', distance: 500 },
] as const;
export type Preset = typeof PRESETS[number];
export function presetDraft(preset: Preset): RuleDraft {
  return {
    name: preset.title, location: { name: '', latitude: 12.9716, longitude: 77.5946 },
    radius: 150, trigger: { type: preset.trigger, nearThresholdMeters: preset.distance },
    action: { type: preset.action, soundProfileMode: 'SILENT', exitSoundProfileMode: 'RESTORE',
      alarmDurationSeconds: 30, alarmVibrate: true,
      reminderTitle: preset.title,
      reminderMessage: preset.id === 'nearby' ? 'Come down, I am almost there.' : 'I have reached.',
      smsRecipient: preset.action === 'REMINDER' ? '' : null,
      isOneTime: preset.action !== 'SOUND_PROFILE' },
    isActive: true,
  };
}
