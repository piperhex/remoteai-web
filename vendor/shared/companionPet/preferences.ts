import { useSyncExternalStore } from 'react';

const PREFERENCE_EVENT = 'remoteai:companion-pet-preferences';
const ENABLED_KEY = 'remoteai:companion-pet-enabled';
const APPEARANCE_KEY = 'remoteai:companion-pet-appearance';
const SIZE_KEY = 'remoteai:companion-pet-size';
const USAGE_KEY = 'remoteai:companion-pet-usage';
const REMINDER_KEY = 'remoteai:companion-pet-reminder';
const SHORTCUT_KEY = 'remoteai:companion-pet-shortcut';
export const PET_SIZES = [100, 150, 200, 250] as const;
export type CompanionPetSize = typeof PET_SIZES[number];
export const DEFAULT_PET_SIZE: CompanionPetSize = 150;

function readPreference(key: string) {
  try { return localStorage.getItem(key); }
  catch { return null; }
}

function writePreference(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    window.dispatchEvent(new Event(PREFERENCE_EVENT));
    return true;
  } catch { return false; }
}

function subscribe(listener: () => void) {
  const changed = ({ key }: StorageEvent) => {
    if (!key || [ENABLED_KEY, APPEARANCE_KEY, SIZE_KEY, USAGE_KEY, SHORTCUT_KEY, REMINDER_KEY].includes(key)) listener();
  };
  window.addEventListener('storage', changed);
  window.addEventListener(PREFERENCE_EVENT, listener);
  return () => {
    window.removeEventListener('storage', changed);
    window.removeEventListener(PREFERENCE_EVENT, listener);
  };
}

export const getCompanionPetEnabled = () => readPreference(ENABLED_KEY) === 'true';
export const setCompanionPetEnabled = (enabled: boolean) => writePreference(ENABLED_KEY, enabled ? 'true' : null);
export const useCompanionPetEnabled = () => useSyncExternalStore(subscribe, getCompanionPetEnabled, () => false);

export const toggleCompanionPet = () => setCompanionPetEnabled(!getCompanionPetEnabled());
export const getPetShortcut = () => readPreference(SHORTCUT_KEY);
export const setPetShortcut = (shortcut: string | null) => writePreference(SHORTCUT_KEY, shortcut);
export const usePetShortcut = () => useSyncExternalStore(subscribe, getPetShortcut, () => null);

export type PetAppearanceChoice = 'dragon' | 'whale' | 'claude' | 'imported';
interface PetAppearance { choice: PetAppearanceChoice; importedId: string | null }
const defaultAppearance: PetAppearance = { choice: 'dragon', importedId: null };
const getAppearance = () => readPreference(APPEARANCE_KEY);

function decodeAppearance(raw: string | null): PetAppearance {
  if (!raw) return defaultAppearance;
  // Earlier versions stored only the imported pack's IndexedDB key.
  if (!raw.startsWith('{')) return { choice: 'imported', importedId: raw };
  try {
    const { choice, importedId } = JSON.parse(raw);
    if (choice === 'dragon' || choice === 'whale' || choice === 'claude') {
      return { choice, importedId: typeof importedId === 'string' ? importedId : null };
    }
  } catch { /* Fall back to the bundled dragon if the preference is damaged. */ }
  return defaultAppearance;
}

export const setPetAppearance = (id: string | null) => writePreference(APPEARANCE_KEY, id);
export function selectPetAppearance(choice: PetAppearanceChoice) {
  const { importedId } = decodeAppearance(getAppearance());
  if (choice === 'imported') return !!importedId && setPetAppearance(importedId);
  if (choice === 'dragon' && !importedId) return setPetAppearance(null);
  return writePreference(APPEARANCE_KEY, JSON.stringify({ choice, importedId }));
}
export const usePetAppearance = () => decodeAppearance(useSyncExternalStore(subscribe, getAppearance, () => null));

export function getCompanionPetSize(): CompanionPetSize {
  const stored = readPreference(SIZE_KEY);
  return PET_SIZES.find(size => String(size) === stored) ?? DEFAULT_PET_SIZE;
}

export function setCompanionPetSize(size: CompanionPetSize) {
  return PET_SIZES.includes(size) && writePreference(SIZE_KEY, String(size));
}

export const useCompanionPetSize = () => useSyncExternalStore(subscribe, getCompanionPetSize, () => DEFAULT_PET_SIZE);

export const getCompanionPetUsageEnabled = () => readPreference(USAGE_KEY) !== 'false';
export const setCompanionPetUsageEnabled = (enabled: boolean) => writePreference(USAGE_KEY, enabled ? null : 'false');
export const useCompanionPetUsageEnabled = () => useSyncExternalStore(subscribe, getCompanionPetUsageEnabled, () => true);

export interface PetReminderSettings {
  enabled: boolean;
  minutes: number;
  message: string;
}

export const MAX_REMINDER_MINUTES = 1440;
export const MAX_REMINDER_LENGTH = 60;
export const DEFAULT_REMINDER_MESSAGE = '🧍 💧';
const defaultReminder: PetReminderSettings = { enabled: false, minutes: 45, message: '' };
const readReminder = () => readPreference(REMINDER_KEY);

export function validReminderMinutes(minutes: number) {
  return Number.isInteger(minutes) && minutes >= 1 && minutes <= MAX_REMINDER_MINUTES;
}

function decodeReminder(raw: string | null): PetReminderSettings {
  if (!raw) return defaultReminder;
  try {
    const { enabled, minutes, message } = JSON.parse(raw);
    if (!validReminderMinutes(minutes)) return defaultReminder;
    return { enabled: enabled === true, minutes,
      message: typeof message === 'string' ? message.slice(0, MAX_REMINDER_LENGTH) : '' };
  } catch { return defaultReminder; }
}

export function updatePetReminder(changes: Partial<PetReminderSettings>) {
  const next = { ...decodeReminder(readReminder()), ...changes };
  return validReminderMinutes(next.minutes) && next.message.length <= MAX_REMINDER_LENGTH
    && writePreference(REMINDER_KEY, JSON.stringify(next));
}

export function usePetReminderSettings() {
  return decodeReminder(useSyncExternalStore(subscribe, readReminder, () => null));
}
