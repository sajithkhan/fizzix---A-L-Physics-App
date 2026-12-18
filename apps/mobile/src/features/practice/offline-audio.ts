import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import type { ExplanationPart } from '@fizzix/shared';
import { fetchExplanationAudio, type AudioLoadError, type AudioPart } from './explanation-audio';

/**
 * ST-24 · explanation audio kept on the phone, so it plays with no internet (ADR-0033).
 *
 * Only audio the student has already unlocked can be saved: each item still goes through
 * get_explanation_audio (answered items only) and Storage's signed links. The files live in
 * the app's own document folder, out of reach of other apps, and are removed on log out so the
 * next person on this phone does not inherit them. The only file system code is here.
 */
export const OFFLINE_INDEX_KEY = 'fizzix.offlineAudio';
const FOLDER = 'explanation-audio';

/** What is saved for one answered item: its parts in play order (empty: no audio exists). */
interface SavedPart {
  part: ExplanationPart;
  ref: number | null;
  file: string;
  durationMs: number;
}
type OfflineIndex = Record<string, SavedPart[]>;

function folder(): Directory {
  return new Directory(Paths.document, FOLDER);
}

/** A Storage path as one safe file name ("v1/c1/theory.mp3" → "v1__c1__theory.mp3"). */
export function fileName(path: string): string {
  return path.replace(/[^a-z0-9._-]/g, '__');
}

async function readIndex(): Promise<OfflineIndex> {
  try {
    const raw = await AsyncStorage.getItem(OFFLINE_INDEX_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as OfflineIndex)
      : {};
  } catch {
    return {};
  }
}

async function writeIndex(index: OfflineIndex): Promise<void> {
  await AsyncStorage.setItem(OFFLINE_INDEX_KEY, JSON.stringify(index));
}

function localFile(name: string): File {
  return new File(folder(), name);
}

function isComplete(parts: SavedPart[]): boolean {
  return parts.every((p) => localFile(p.file).exists);
}

/**
 * The saved parts of one item, ready to play from the phone ([] when it has no audio), or null
 * when it is not saved (or a file has gone missing: then it is fetched online as usual).
 */
export async function savedAudio(itemId: string): Promise<AudioPart[] | null> {
  const saved = (await readIndex())[itemId];
  if (!saved || !isComplete(saved)) return null;
  return saved.map((p) => ({
    part: p.part,
    ref: p.ref,
    uri: localFile(p.file).uri,
    path: p.file,
    durationMs: p.durationMs,
  }));
}

/** ST-22/24 · an item's audio: from the phone when saved, else from the server. */
export async function loadExplanationAudio(
  itemId: string,
): Promise<{ ok: true; parts: AudioPart[] } | { ok: false; error: AudioLoadError }> {
  const saved = await savedAudio(itemId);
  if (saved) return { ok: true, parts: saved };
  return fetchExplanationAudio(itemId);
}

/** Of these items, the ones already on the phone (including those with no audio at all). */
export async function savedItems(itemIds: string[]): Promise<Set<string>> {
  const index = await readIndex();
  return new Set(itemIds.filter((id) => index[id] && isComplete(index[id]!)));
}

export type SaveResult =
  { ok: true; items: number; files: number } | { ok: false; error: AudioLoadError; saved: number };

/**
 * Saves the audio of these answered items, one item at a time (a file shared by several items
 * is downloaded once). Items already saved are skipped, so a retry carries on where it stopped.
 */
export async function saveOffline(
  itemIds: string[],
  onProgress?: (done: number, total: number) => void,
): Promise<SaveResult> {
  const dir = folder();
  try {
    dir.create({ intermediates: true, idempotent: true });
  } catch {
    return { ok: false, error: 'internal', saved: 0 };
  }
  const already = await savedItems(itemIds);
  const todo = itemIds.filter((id) => !already.has(id));
  let done = itemIds.length - todo.length;
  let files = 0;
  onProgress?.(done, itemIds.length);

  for (const itemId of todo) {
    const res = await fetchExplanationAudio(itemId);
    if (!res.ok) return { ok: false, error: res.error, saved: done };
    try {
      for (const part of res.parts) {
        const target = localFile(fileName(part.path));
        if (target.exists) continue;
        await File.downloadFileAsync(part.uri, target, { idempotent: true });
        files += 1;
      }
    } catch {
      return { ok: false, error: 'network', saved: done };
    }
    const index = await readIndex();
    index[itemId] = res.parts.map((p) => ({
      part: p.part,
      ref: p.ref,
      file: fileName(p.path),
      durationMs: p.durationMs,
    }));
    await writeIndex(index);
    done += 1;
    onProgress?.(done, itemIds.length);
  }
  return { ok: true, items: itemIds.length, files };
}

/** Removes every saved file and the list of them (log out). Never throws. */
export async function clearOffline(): Promise<void> {
  try {
    const dir = folder();
    if (dir.exists) dir.delete();
  } catch {
    // Nothing more to do: the folder is private to the app.
  }
  await AsyncStorage.removeItem(OFFLINE_INDEX_KEY).catch(() => undefined);
}
