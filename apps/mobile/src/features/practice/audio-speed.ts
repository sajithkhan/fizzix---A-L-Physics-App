import AsyncStorage from '@react-native-async-storage/async-storage';

/** ST-23 · the speeds the speed button cycles through, in order. */
export const SPEEDS = [1, 1.25, 1.5] as const;
export type Speed = (typeof SPEEDS)[number];
export const SPEED_STORAGE_KEY = 'fizzix.audioSpeed';

export function nextSpeed(speed: Speed): Speed {
  return SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]!;
}

function isSpeed(value: unknown): value is Speed {
  return SPEEDS.includes(value as Speed);
}

/** The speed chosen on this device last time (1x on first use or if the value is corrupt). */
export async function loadSpeed(): Promise<Speed> {
  try {
    const value = Number(await AsyncStorage.getItem(SPEED_STORAGE_KEY));
    return isSpeed(value) ? value : 1;
  } catch {
    return 1;
  }
}

/** Remembers the choice on this device; a failed write only means 1x next time. */
export async function saveSpeed(speed: Speed): Promise<void> {
  try {
    await AsyncStorage.setItem(SPEED_STORAGE_KEY, String(speed));
  } catch {
    // Not worth bothering the student about.
  }
}

/** "1x", "1.25x", "1.5x". */
export function speedLabel(speed: Speed): string {
  return `${speed}x`;
}
