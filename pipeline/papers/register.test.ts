/**
 * AD-02 · Upload past papers
 * AC1 The original file is stored, with its year, medium and part.
 * AC2 Duplicate year and medium uploads are flagged.
 * registerInbox moves each good file out of the inbox and records it; bad files stay put.
 */
import { deepStrictEqual as assertEquals, ok as assert } from 'node:assert/strict';
import {
  type InboxFile,
  type PaperStore,
  registerInbox,
  type Registrar,
  summaryMarkdown,
} from './register.ts';

const PDF = new TextEncoder().encode('%PDF-1.7 fake paper');
const PDF_SHA = await sha(PDF);

async function sha(bytes: Uint8Array): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function fakeStore(files: Record<string, Uint8Array>) {
  const objects = new Map(Object.entries(files).map(([n, b]) => ['inbox/' + n, b]));
  const moves: [string, string][] = [];
  const store: PaperStore = {
    list: () =>
      Promise.resolve(
        [...objects.keys()]
          .filter((k) => k.startsWith('inbox/'))
          .map((k): InboxFile => ({ name: k.slice(6), size: objects.get(k)!.length })),
      ),
    download: (path) => Promise.resolve(objects.get(path)!),
    move: (from, to) => {
      objects.set(to, objects.get(from)!);
      objects.delete(from);
      moves.push([from, to]);
      return Promise.resolve();
    },
  };
  return { store, objects, moves };
}

function fakeRegistrar(answer: (args: Parameters<Registrar>[0]) => ReturnType<Registrar>) {
  const calls: Parameters<Registrar>[0][] = [];
  const registrar: Registrar = (args) => {
    calls.push(args);
    return answer(args);
  };
  return { registrar, calls };
}

let n = 0;
const ids = () => `a0000000-0000-0000-0000-00000000000${++n}`;
const ok = (args: Parameters<Registrar>[0]) =>
  Promise.resolve({ id: args.id, duplicate_of: null, same_file_as: null });

Deno.test('a good file is moved to <year>/<id>.pdf and registered with its checksum', async () => {
  n = 0;
  const { store, objects } = fakeStore({ '2026_ta_paper1.pdf': PDF });
  const { registrar, calls } = fakeRegistrar(ok);

  const results = await registerInbox({
    store,
    register: registrar,
    newId: ids,
    year: 2026,
    runBy: 'sajith',
  });

  assertEquals(results, [
    {
      file: '2026_ta_paper1.pdf',
      status: 'registered',
      year: 2026,
      medium: 'ta',
      kind: 'paper',
      id: 'a0000000-0000-0000-0000-000000000001',
      duplicate_of: null,
      same_file_as: null,
    },
  ]);
  assertEquals(calls, [
    {
      id: 'a0000000-0000-0000-0000-000000000001',
      year: 2026,
      medium: 'ta',
      kind: 'paper',
      path: '2026/a0000000-0000-0000-0000-000000000001.pdf',
      sha256: PDF_SHA,
      originalName: '2026_ta_paper1.pdf',
      sizeBytes: PDF.length,
      runBy: 'sajith',
    },
  ]);
  assert(
    objects.has('2026/a0000000-0000-0000-0000-000000000001.pdf'),
    'stored under its year and id',
  );
  assert(!objects.has('inbox/2026_ta_paper1.pdf'), 'gone from the inbox');
});

Deno.test('a duplicate is registered and flagged', async () => {
  n = 0;
  const { store } = fakeStore({ '2026_ta_paper1.pdf': PDF });
  const { registrar } = fakeRegistrar((a) =>
    Promise.resolve({ id: a.id, duplicate_of: 'old-id', same_file_as: 'old-id' }),
  );
  const [r] = await registerInbox({
    store,
    register: registrar,
    newId: ids,
    year: 2026,
    runBy: 'x',
  });
  assertEquals(r?.status, 'registered');
  assertEquals(r?.status === 'registered' && r.duplicate_of, 'old-id');
});

Deno.test('badly named or non-PDF files stay in the inbox and are reported', async () => {
  n = 0;
  const { store, objects, moves } = fakeStore({
    'scan.pdf': PDF,
    '2026_si_paper1.pdf': new TextEncoder().encode('<html>not a pdf'),
  });
  const { registrar, calls } = fakeRegistrar(ok);

  const results = await registerInbox({
    store,
    register: registrar,
    newId: ids,
    year: 2026,
    runBy: 'x',
  });

  assertEquals(results, [
    { file: '2026_si_paper1.pdf', status: 'skipped', reason: 'not_pdf' },
    { file: 'scan.pdf', status: 'skipped', reason: 'bad_name' },
  ]);
  assertEquals(calls.length, 0);
  assertEquals(moves.length, 0);
  assert(objects.has('inbox/scan.pdf') && objects.has('inbox/2026_si_paper1.pdf'));
});

Deno.test('if recording fails, the file goes back to the inbox', async () => {
  n = 0;
  const { store, objects } = fakeStore({ '2026_answers.pdf': PDF });
  const { registrar } = fakeRegistrar(() => Promise.reject(new Error('already_registered')));

  const results = await registerInbox({
    store,
    register: registrar,
    newId: ids,
    year: 2026,
    runBy: 'x',
  });

  assertEquals(results, [
    { file: '2026_answers.pdf', status: 'failed', reason: 'already_registered' },
  ]);
  assert(objects.has('inbox/2026_answers.pdf'), 'back in the inbox');
  assertEquals([...objects.keys()].length, 1);
});

Deno.test('an unexpected error is reported by code only', async () => {
  n = 0;
  const { store } = fakeStore({ '2026_answers.pdf': PDF });
  const { registrar } = fakeRegistrar(() =>
    Promise.reject(new Error('connection to 10.0.0.1 failed: secret=abc')),
  );
  const [r] = await registerInbox({
    store,
    register: registrar,
    newId: ids,
    year: 2026,
    runBy: 'x',
  });
  assertEquals(r, { file: '2026_answers.pdf', status: 'failed', reason: 'internal' });
});

Deno.test('dry run checks the files but moves and records nothing', async () => {
  n = 0;
  const { store, moves } = fakeStore({ '2026_ta_paper1.pdf': PDF });
  const { registrar, calls } = fakeRegistrar(ok);
  const results = await registerInbox({
    store,
    register: registrar,
    newId: ids,
    year: 2026,
    runBy: 'x',
    dryRun: true,
  });
  assertEquals(results, [
    { file: '2026_ta_paper1.pdf', status: 'ready', year: 2026, medium: 'ta', kind: 'paper' },
  ]);
  assertEquals(calls.length + moves.length, 0);
});

Deno.test('the summary lists every file and flags duplicates', () => {
  const md = summaryMarkdown([
    {
      file: '2026_ta_paper1.pdf',
      status: 'registered',
      year: 2026,
      medium: 'ta',
      kind: 'paper',
      id: 'new',
      duplicate_of: 'old',
      same_file_as: null,
    },
    { file: 'scan.pdf', status: 'skipped', reason: 'bad_name' },
  ]);
  assert(
    md.includes(
      '| 2026_ta_paper1.pdf | 2026 | Tamil | Paper | ⚠ Registered, duplicate of an earlier upload |',
    ),
    md,
  );
  assert(md.includes('| scan.pdf | | | | ✗ Name not understood, left in the inbox |'), md);
  assert(md.includes('1 registered, 1 duplicate, 1 left in the inbox'), md);
});
