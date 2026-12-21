/**
 * AD-03 · A small client for the Claude Messages API (no SDK: one POST, retries, JSON out).
 * The API key comes from the environment (a GitHub Actions secret) and is never logged:
 * errors carry the HTTP status only.
 */

export type Block =
  | { type: 'text'; text: string }
  | {
      type: 'image';
      source: { type: 'base64'; media_type: 'image/png' | 'image/jpeg'; data: string };
    };

export interface Usage {
  input_tokens: number;
  output_tokens: number;
}

export interface ClaudeOptions {
  apiKey: string;
  model: string;
  fetch?: typeof fetch;
  /** Waits between retries, in ms (tests pass 0). */
  backoffMs?: number;
  maxAttempts?: number;
}

/**
 * The status and the API's own reason (for example "credit balance is too low" or "image
 * exceeds 5 MB"), so a failed run says why. The reason never holds the key: anything that
 * looks like one is cut out, and it is kept short.
 */
export class ClaudeError extends Error {
  constructor(
    readonly status: number,
    readonly detail = '',
  ) {
    super(detail ? `claude_http_${status}: ${detail}` : `claude_http_${status}`);
  }
}

export function errorDetail(body: unknown): string {
  const err = (body as { error?: { type?: unknown; message?: unknown } } | null)?.error;
  const text = [err?.type, err?.message].filter((x) => typeof x === 'string').join(': ');
  return text.replace(/sk-ant-[A-Za-z0-9_-]+|sk-[A-Za-z0-9_-]{10,}/g, '[key]').slice(0, 200);
}

const RETRY = new Set([408, 409, 429, 500, 502, 503, 504, 529]);

export function imageBlock(bytes: Uint8Array, mediaType: 'image/png' | 'image/jpeg'): Block {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return { type: 'image', source: { type: 'base64', media_type: mediaType, data: btoa(binary) } };
}

/** The JSON object in a reply, even if the model wrapped it in text or a code fence. */
export function parseJsonReply(text: string): unknown {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('no_json');
  return JSON.parse(text.slice(start, end + 1));
}

export function claudeClient(opts: ClaudeOptions) {
  const doFetch = opts.fetch ?? fetch;
  const usage: Usage = { input_tokens: 0, output_tokens: 0 };

  async function ask(content: Block[], maxTokens = 8000): Promise<unknown> {
    const attempts = opts.maxAttempts ?? 5;
    for (let attempt = 1; ; attempt++) {
      const res = await doFetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'x-api-key': opts.apiKey,
          'anthropic-version': '2023-06-01',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          model: opts.model,
          max_tokens: maxTokens,
          messages: [{ role: 'user', content }],
        }),
      });
      if (res.ok) {
        const body = (await res.json()) as {
          content: Array<{ type: string; text?: string }>;
          usage?: Usage;
        };
        usage.input_tokens += body.usage?.input_tokens ?? 0;
        usage.output_tokens += body.usage?.output_tokens ?? 0;
        const text = body.content
          .filter((c) => c.type === 'text')
          .map((c) => c.text ?? '')
          .join('');
        return parseJsonReply(text);
      }
      const detail = errorDetail(await res.json().catch(() => null));
      if (!RETRY.has(res.status) || attempt >= attempts) throw new ClaudeError(res.status, detail);
      const wait = (opts.backoffMs ?? 2000) * 2 ** (attempt - 1);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    }
  }

  return { ask, usage };
}

export type Claude = ReturnType<typeof claudeClient>;
