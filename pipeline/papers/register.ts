/**
 * AD-02 · Register the past papers waiting in the inbox (ADR-0035).
 *
 * For each file in past-papers/inbox/:
 *   name → year, medium, kind (bad names stay in the inbox)
 *   bytes → must be a PDF; sha-256 for duplicate checks
 *   move to <year>/<new id>.pdf, then record it (pipeline_register_past_paper)
 *   if recording fails, move it back so nothing is lost
 * Storage and the database are passed in, so this is tested without a network.
 */
import { type Kind, type Medium, parsePaperName } from './names.ts';

export type InboxFile = { name: string; size: number };

export interface PaperStore {
  list(): Promise<InboxFile[]>;
  /** Full object path, e.g. inbox/2026_ta_paper1.pdf */
  download(path: string): Promise<Uint8Array>;
  move(from: string, to: string): Promise<void>;
}

export type Registration = { id: string; duplicate_of: string | null; same_file_as: string | null };

export type Registrar = (args: {
  id: string;
  year: number;
  medium: Medium | null;
  kind: Kind;
  path: string;
  sha256: string;
  originalName: string;
  sizeBytes: number;
  runBy: string;
}) => Promise<Registration>;

export type Result =
  | { file: string; status: 'ready'; year: number; medium: Medium | null; kind: Kind }
  | ({
      file: string;
      status: 'registered';
      year: number;
      medium: Medium | null;
      kind: Kind;
    } & Registration)
  | { file: string; status: 'skipped'; reason: 'bad_name' | 'bad_year' | 'not_pdf' | 'too_large' }
  | { file: string; status: 'failed'; reason: string };

export const MAX_BYTES = 50 * 1024 * 1024;

/** Error codes the database may return; anything else is reported as "internal". */
const KNOWN_CODES = new Set([
  'already_registered',
  'file_not_found',
  'invalid_year',
  'invalid_medium',
  'invalid_kind',
  'invalid_path',
  'invalid_hash',
  'invalid_file',
]);

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function isPdf(bytes: Uint8Array): boolean {
  return bytes.length >= 5 && new TextDecoder().decode(bytes.subarray(0, 5)) === '%PDF-';
}

function code(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  return KNOWN_CODES.has(message) ? message : 'internal';
}

export async function registerInbox(opts: {
  store: PaperStore;
  register: Registrar;
  newId: () => string;
  /** This year in Sri Lanka. */
  year: number;
  runBy: string;
  dryRun?: boolean;
}): Promise<Result[]> {
  const files = (await opts.store.list()).sort((a, b) => a.name.localeCompare(b.name));
  const results: Result[] = [];

  for (const file of files) {
    const parsed = parsePaperName(file.name, opts.year);
    if (!parsed.ok) {
      results.push({ file: file.name, status: 'skipped', reason: parsed.reason });
      continue;
    }
    if (file.size > MAX_BYTES) {
      results.push({ file: file.name, status: 'skipped', reason: 'too_large' });
      continue;
    }
    const inboxPath = `inbox/${file.name}`;
    const bytes = await opts.store.download(inboxPath);
    if (!isPdf(bytes)) {
      results.push({ file: file.name, status: 'skipped', reason: 'not_pdf' });
      continue;
    }
    const what = { year: parsed.year, medium: parsed.medium, kind: parsed.kind };
    if (opts.dryRun) {
      results.push({ file: file.name, status: 'ready', ...what });
      continue;
    }

    const id = opts.newId();
    const path = `${parsed.year}/${id}.pdf`;
    const sha256 = await sha256Hex(bytes);
    await opts.store.move(inboxPath, path);
    try {
      const registration = await opts.register({
        id,
        ...what,
        path,
        sha256,
        originalName: file.name,
        sizeBytes: bytes.length,
        runBy: opts.runBy,
      });
      results.push({ file: file.name, status: 'registered', ...what, ...registration });
    } catch (error) {
      await opts.store.move(path, inboxPath);
      results.push({ file: file.name, status: 'failed', reason: code(error) });
    }
  }
  return results;
}

const MEDIUM_NAMES = { ta: 'Tamil', si: 'Sinhala' } as const;
const KIND_NAMES = { paper: 'Paper', answers: 'Answers' } as const;
const SKIP_TEXT = {
  bad_name: 'Name not understood',
  bad_year: 'Year out of range',
  not_pdf: 'Not a PDF',
  too_large: 'Larger than 50 MB',
} as const;

/** A table for the GitHub job summary. No ids of people, no secrets. */
export function summaryMarkdown(results: Result[]): string {
  const rows = results.map((r) => {
    if (r.status === 'skipped')
      return `| ${r.file} | | | | ✗ ${SKIP_TEXT[r.reason]}, left in the inbox |`;
    if (r.status === 'failed')
      return `| ${r.file} | | | | ✗ Not recorded (${r.reason}), left in the inbox |`;
    const cells = `| ${r.file} | ${r.year} | ${r.medium ? MEDIUM_NAMES[r.medium] : 'Both'} | ${KIND_NAMES[r.kind]} |`;
    if (r.status === 'ready') return `${cells} Ready (dry run) |`;
    if (r.same_file_as) return `${cells} ⚠ Registered, same file as an earlier upload |`;
    if (r.duplicate_of) return `${cells} ⚠ Registered, duplicate of an earlier upload |`;
    return `${cells} ✓ Registered |`;
  });
  const registered = results.filter((r) => r.status === 'registered').length;
  const duplicates = results.filter(
    (r) => r.status === 'registered' && (r.duplicate_of || r.same_file_as),
  ).length;
  const left = results.filter((r) => r.status === 'skipped' || r.status === 'failed').length;
  return [
    '## Past papers',
    '',
    results.length === 0
      ? 'The inbox is empty.'
      : `${registered} registered, ${duplicates} duplicate, ${left} left in the inbox`,
    '',
    '| File | Year | Medium | Kind | Result |',
    '| --- | --- | --- | --- | --- |',
    ...rows,
    '',
  ].join('\n');
}
