/** AD-03 · the Claude client: JSON out, retries, and no key in errors. */
import { deepStrictEqual as assertEquals, ok as assert, rejects } from 'node:assert/strict';
import { claudeClient, errorDetail, imageBlock, parseJsonReply } from './claude.ts';

function fakeFetch(replies: Array<{ status: number; body?: unknown }>) {
  const sent: Array<{ url: string; init: RequestInit }> = [];
  const f = ((url: string, init: RequestInit) => {
    sent.push({ url, init });
    const r = replies.shift()!;
    return Promise.resolve(new Response(JSON.stringify(r.body ?? {}), { status: r.status }));
  }) as unknown as typeof fetch;
  return { f, sent };
}

const ok = (text: string) => ({
  status: 200,
  body: { content: [{ type: 'text', text }], usage: { input_tokens: 10, output_tokens: 5 } },
});

Deno.test('sends the image and prompt with the key in a header, and returns the JSON', async () => {
  const { f, sent } = fakeFetch([
    ok('Here you go:\n```json\n{"found": false, "answers": {}}\n```'),
  ]);
  const claude = claudeClient({ apiKey: 'sk-test', model: 'claude-test', fetch: f, backoffMs: 0 });
  const reply = await claude.ask([
    imageBlock(new Uint8Array([1, 2, 3]), 'image/jpeg'),
    { type: 'text', text: 'read' },
  ]);
  assertEquals(reply, { found: false, answers: {} });
  assertEquals(sent[0]!.url, 'https://api.anthropic.com/v1/messages');
  assertEquals((sent[0]!.init.headers as Record<string, string>)['x-api-key'], 'sk-test');
  const body = JSON.parse(sent[0]!.init.body as string);
  assertEquals(body.model, 'claude-test');
  assertEquals(body.messages[0].content[0].source, {
    type: 'base64',
    media_type: 'image/jpeg',
    data: 'AQID',
  });
  assertEquals(claude.usage, { input_tokens: 10, output_tokens: 5 });
});

Deno.test('retries when the API is busy, then succeeds', async () => {
  const { f, sent } = fakeFetch([{ status: 529 }, { status: 429 }, ok('{"a": 1}')]);
  const claude = claudeClient({ apiKey: 'sk-test', model: 'm', fetch: f, backoffMs: 0 });
  assertEquals(await claude.ask([{ type: 'text', text: 'x' }]), { a: 1 });
  assertEquals(sent.length, 3);
});

Deno.test('gives up with the status and the API reason, never the key', async () => {
  const { f } = fakeFetch([
    {
      status: 400,
      body: {
        type: 'error',
        error: { type: 'invalid_request_error', message: 'Your credit balance is too low' },
      },
    },
  ]);
  const claude = claudeClient({
    apiKey: 'sk-ant-api03-secret',
    model: 'm',
    fetch: f,
    backoffMs: 0,
  });
  await rejects(claude.ask([{ type: 'text', text: 'x' }]), (e: Error) => {
    assert(!e.message.includes('secret'));
    return e.message === 'claude_http_400: invalid_request_error: Your credit balance is too low';
  });
});

Deno.test('an error reason never carries a key, and is kept short', () => {
  const detail = errorDetail({
    error: {
      type: 'authentication_error',
      message: `bad key sk-ant-api03-AbC_123 ${'x'.repeat(400)}`,
    },
  });
  assert(!detail.includes('AbC_123'));
  assert(detail.includes('[key]'));
  assertEquals(detail.length, 200);
  assertEquals(errorDetail({ error: 'odd' }), '');
  assertEquals(errorDetail(null), '');
});

Deno.test('a reply without JSON is an error the caller can skip', () => {
  assert(
    /no_json/.test(
      (() => {
        try {
          parseJsonReply('sorry');
          return '';
        } catch (e) {
          return (e as Error).message;
        }
      })(),
    ),
  );
});
