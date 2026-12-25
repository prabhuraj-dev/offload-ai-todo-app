import { categorize, verifyKey } from '../index';
import { AiError, type FetchLike } from '../types';

const todos = [
  { id: 'todo-x', text: 'Email the Q3 report to Dana' },
  { id: 'todo-y', text: 'Buy oat milk' },
];
const categories = [{ name: 'Work', examples: ['Prepare slides'] }];
const reply = {
  assignments: [
    { id: '1', category: 'Work' },
    { id: '2', category: 'Errands' },
    { id: '9', category: 'Ghost' },
  ],
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

function mockFetch(handler: (url: string, body: any, headers: Headers) => Response) {
  const calls: { url: string; body: any; headers: Headers }[] = [];
  const impl: FetchLike = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    const headers = new Headers(init?.headers);
    calls.push({ url, body, headers });
    return handler(url, body, headers);
  };
  return { impl, calls };
}

describe('Claude provider', () => {
  const message = (overrides: object = {}) => ({
    id: 'msg_1',
    type: 'message',
    role: 'assistant',
    model: 'claude-opus-5-5',
    content: [{ type: 'text', text: JSON.stringify(reply) }],
    stop_reason: 'end_turn',
    stop_sequence: null,
    usage: { input_tokens: 10, output_tokens: 10 },
    ...overrides,
  });

  it('sends a structured-output request and maps the reply back to todo ids', async () => {
    const { impl, calls } = mockFetch(() => json(message()));
    const result = await categorize({
      provider: 'anthropic',
      apiKey: 'sk-ant-test',
      todos,
      categories,
      fetch: impl,
    });

    expect(result).toEqual([
      { todoId: 'todo-x', categoryName: 'Work' },
      { todoId: 'todo-y', categoryName: 'Errands' },
    ]);
    const [{ url, body, headers }] = calls;
    expect(url).toContain('/v1/messages');
    // The SDK decides how the key travels. Only assert that it is sent.
    expect(`${headers.get('x-api-key')} ${headers.get('authorization')}`).toContain('sk-ant-test');
    expect(headers.get('anthropic-beta')).toContain('server-side-fallback-2026-07-01');
    expect(body.model).toBe('claude-opus-5-5');
    expect(body.fallbacks).toBe('default');
    expect(body.output_config.effort).toBe('low');
    expect(body.output_config.format.type).toBe('json_schema');
    expect(body.thinking).toBeUndefined();
    const sent = JSON.parse(body.messages[0].content);
    expect(sent.todos).toEqual([
      { id: '1', text: todos[0].text },
      { id: '2', text: todos[1].text },
    ]);
    expect(sent.existing_categories).toEqual(categories);
  });

  it('reports a refusal instead of reading the content', async () => {
    const { impl } = mockFetch(() => json(message({ stop_reason: 'refusal', content: [] })));
    await expect(
      categorize({ provider: 'anthropic', apiKey: 'k', todos, categories, fetch: impl }),
    ).rejects.toMatchObject({ code: 'refused' });
  });

  it('maps a rejected key to an auth error', async () => {
    const { impl } = mockFetch(() =>
      json({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }, 401),
    );
    const attempt = verifyKey('anthropic', 'bad', impl);
    await expect(attempt).rejects.toBeInstanceOf(AiError);
    await expect(attempt).rejects.toMatchObject({ code: 'auth' });
  });

  it('accepts a working key', async () => {
    const { impl, calls } = mockFetch(() =>
      json({ data: [], has_more: false, first_id: null, last_id: null }),
    );
    await expect(verifyKey('anthropic', 'good', impl)).resolves.toBeUndefined();
    expect(calls[0].url).toContain('/v1/models');
  });
});

describe('OpenAI provider', () => {
  const completion = (messageOverrides: object = {}) => ({
    id: 'chatcmpl_1',
    object: 'chat.completion',
    created: 1,
    model: 'gpt-5.4-mini',
    choices: [
      {
        index: 0,
        finish_reason: 'stop',
        logprobs: null,
        message: { role: 'assistant', content: JSON.stringify(reply), refusal: null, ...messageOverrides },
      },
    ],
  });

  it('sends a structured-output request and maps the reply back to todo ids', async () => {
    const { impl, calls } = mockFetch(() => json(completion()));
    const result = await categorize({
      provider: 'openai',
      apiKey: 'sk-test',
      todos,
      categories,
      fetch: impl,
    });

    expect(result).toEqual([
      { todoId: 'todo-x', categoryName: 'Work' },
      { todoId: 'todo-y', categoryName: 'Errands' },
    ]);
    const [{ url, body, headers }] = calls;
    expect(url).toContain('/chat/completions');
    expect(headers.get('authorization')).toBe('Bearer sk-test');
    expect(body.response_format.type).toBe('json_schema');
  });

  it('reports a refusal', async () => {
    const { impl } = mockFetch(() => json(completion({ content: null, refusal: 'No.' })));
    await expect(
      categorize({ provider: 'openai', apiKey: 'k', todos, categories, fetch: impl }),
    ).rejects.toMatchObject({ code: 'refused' });
  });

  it('maps a rejected key to an auth error', async () => {
    const { impl } = mockFetch(() =>
      json({ error: { message: 'Incorrect API key', type: 'invalid_request_error' } }, 401),
    );
    await expect(verifyKey('openai', 'bad', impl)).rejects.toMatchObject({ code: 'auth' });
  });
});

it('skips the network entirely when there is nothing to file', async () => {
  const { impl, calls } = mockFetch(() => json({}));
  await expect(
    categorize({ provider: 'anthropic', apiKey: 'k', todos: [], categories, fetch: impl }),
  ).resolves.toEqual([]);
  expect(calls).toHaveLength(0);
});
