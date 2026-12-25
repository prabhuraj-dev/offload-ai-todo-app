import { describeToday, listModels, organizeTodos, verifyKey } from '../index';
import { isOpenAISortingModel } from '../openai';
import { AiError, type FetchLike, type OrganizeRequest } from '../types';

const entries = [{ id: 'cap-1', text: 'work: prepare slides, and um call the bank tomorrow' }];
const todos = [
  { id: 'todo-x', text: 'Email the Q3 report to Dana' },
  { id: 'todo-y', text: 'Buy oat milk' },
];
const categories = [{ name: 'Work', examples: ['Book the offsite'] }];
const reply = {
  captured: [
    { entry: 'e1', text: ' Prepare slides ', category: 'Work', priority: false },
    { entry: 'e1', text: 'Call the bank tomorrow', category: 'Money', priority: true },
    { entry: 'e1', text: '   ', category: 'Work', priority: false },
    { entry: 'e7', text: 'From nowhere', category: 'Ghost', priority: false },
  ],
  filed: [
    { id: 't1', category: 'Work', priority: false },
    { id: 't2', category: '', priority: true },
    { id: 't2', category: 'Twice', priority: false },
    { id: 't9', category: 'Ghost', priority: false },
    { id: 'e1', category: 'Wrong list', priority: false },
  ],
};
const expected = {
  captured: [
    {
      entryId: 'cap-1',
      todos: [
        { text: 'Prepare slides', categoryName: 'Work', priority: false },
        { text: 'Call the bank tomorrow', categoryName: 'Money', priority: true },
      ],
    },
  ],
  filed: [
    { todoId: 'todo-x', categoryName: 'Work', priority: false },
    { todoId: 'todo-y', categoryName: '', priority: true },
  ],
};

const request = (
  overrides: Partial<OrganizeRequest> & Pick<OrganizeRequest, 'provider'>,
): OrganizeRequest => ({
  apiKey: 'test-key',
  entries,
  todos,
  categories,
  allowNewCategories: true,
  today: 'Friday, 25 December 2026',
  ...overrides,
});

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
  const modelInfo = (id: string, name: string, structured: boolean, effort: boolean) => ({
    type: 'model',
    id,
    display_name: name,
    created_at: '2026-01-01T00:00:00Z',
    capabilities: {
      structured_outputs: { supported: structured },
      effort: { supported: effort, low: { supported: effort } },
    },
  });

  it('sends a structured-output request and maps the reply back to real ids', async () => {
    const { impl, calls } = mockFetch(() => json(message()));
    const result = await organizeTodos(
      request({ provider: 'anthropic', apiKey: 'sk-ant-test', fetch: impl }),
    );

    expect(result).toEqual(expected);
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
    expect(JSON.parse(body.messages[0].content)).toEqual({
      today: 'Friday, 25 December 2026',
      existing_categories: categories,
      can_create_categories: true,
      entries: [{ id: 'e1', text: entries[0].text }],
      todos: [
        { id: 't1', text: todos[0].text },
        { id: 't2', text: todos[1].text },
      ],
    });
  });

  it('uses the picked model, without the options that model does not take', async () => {
    const { impl, calls } = mockFetch(() => json(message({ model: 'claude-haiku-4-5' })));
    await organizeTodos(
      request({
        provider: 'anthropic',
        model: { id: 'claude-haiku-4-5', name: 'Claude Haiku 4.5', supportsEffort: false },
        allowNewCategories: false,
        fetch: impl,
      }),
    );
    const [{ body, headers }] = calls;
    expect(body.model).toBe('claude-haiku-4-5');
    expect(body.fallbacks).toBeUndefined();
    expect(headers.get('anthropic-beta') ?? '').not.toContain('server-side-fallback');
    expect(body.output_config.effort).toBeUndefined();
    expect(body.output_config.format.type).toBe('json_schema');
    expect(JSON.parse(body.messages[0].content).can_create_categories).toBe(false);
  });

  it('says so when the picked model cannot do the job', async () => {
    const { impl } = mockFetch(() =>
      json({ type: 'error', error: { type: 'invalid_request_error', message: 'unsupported' } }, 400),
    );
    const attempt = organizeTodos(
      request({ provider: 'anthropic', model: { id: 'claude-old', name: 'Claude Old' }, fetch: impl }),
    );
    await expect(attempt).rejects.toMatchObject({ code: 'model' });
    await expect(attempt).rejects.toThrow('Claude Old');
  });

  it('reports a refusal instead of reading the content', async () => {
    const { impl } = mockFetch(() => json(message({ stop_reason: 'refusal', content: [] })));
    await expect(organizeTodos(request({ provider: 'anthropic', fetch: impl }))).rejects.toMatchObject({
      code: 'refused',
    });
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

  it('lists the models that can sort, with the recommended one first', async () => {
    const { impl, calls } = mockFetch(() =>
      json({
        data: [
          modelInfo('claude-sonnet-5-5', 'Claude Sonnet 5.5', true, true),
          modelInfo('claude-opus-5-5', 'Claude Opus 5.5', true, true),
          modelInfo('claude-haiku-4-5', 'Claude Haiku 4.5', true, false),
          modelInfo('claude-ancient', 'Claude Ancient', false, false),
        ],
        has_more: false,
        first_id: 'claude-sonnet-5-5',
        last_id: 'claude-ancient',
      }),
    );
    await expect(listModels('anthropic', 'good', impl)).resolves.toEqual([
      { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', supportsEffort: true },
      { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', supportsEffort: true },
      { id: 'claude-haiku-4-5', name: 'Claude Haiku 4.5', supportsEffort: false },
    ]);
    expect(calls[0].url).toContain('/v1/models');
  });

  it('still offers the recommended model when the key does not list it', async () => {
    const { impl } = mockFetch(() =>
      json({
        data: [modelInfo('claude-sonnet-5-5', 'Claude Sonnet 5.5', true, true)],
        has_more: false,
        first_id: null,
        last_id: null,
      }),
    );
    const models = await listModels('anthropic', 'good', impl);
    expect(models.map((m) => m.id)).toEqual(['claude-opus-5-5', 'claude-sonnet-5-5']);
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

  it('sends a structured-output request and maps the reply back to real ids', async () => {
    const { impl, calls } = mockFetch(() => json(completion()));
    const result = await organizeTodos(request({ provider: 'openai', apiKey: 'sk-test', fetch: impl }));

    expect(result).toEqual(expected);
    const [{ url, body, headers }] = calls;
    expect(url).toContain('/chat/completions');
    expect(headers.get('authorization')).toBe('Bearer sk-test');
    expect(body.model).toBe('gpt-5.4-mini');
    expect(body.response_format.type).toBe('json_schema');
    expect(JSON.parse(body.messages[1].content).entries).toEqual([{ id: 'e1', text: entries[0].text }]);
  });

  it('uses the picked model', async () => {
    const { impl, calls } = mockFetch(() => json(completion()));
    await organizeTodos(request({ provider: 'openai', model: { id: 'gpt-6', name: 'gpt-6' }, fetch: impl }));
    expect(calls[0].body.model).toBe('gpt-6');
  });

  it('says so when the picked model is gone', async () => {
    const { impl } = mockFetch(() =>
      json({ error: { message: 'The model does not exist', type: 'invalid_request_error' } }, 404),
    );
    await expect(
      organizeTodos(request({ provider: 'openai', model: { id: 'gpt-0', name: 'gpt-0' }, fetch: impl })),
    ).rejects.toMatchObject({ code: 'model' });
  });

  it('reports a refusal', async () => {
    const { impl } = mockFetch(() => json(completion({ content: null, refusal: 'No.' })));
    await expect(organizeTodos(request({ provider: 'openai', fetch: impl }))).rejects.toMatchObject({
      code: 'refused',
    });
  });

  it('maps a rejected key to an auth error', async () => {
    const { impl } = mockFetch(() =>
      json({ error: { message: 'Incorrect API key', type: 'invalid_request_error' } }, 401),
    );
    await expect(verifyKey('openai', 'bad', impl)).rejects.toMatchObject({ code: 'auth' });
  });

  it('lists only the models that can sort, newest first after the recommended one', async () => {
    const model = (id: string, created: number) => ({ id, created, object: 'model', owned_by: 'openai' });
    const { impl } = mockFetch(() =>
      json({
        object: 'list',
        data: [
          model('gpt-5.4', 30),
          model('gpt-5.4-mini', 20),
          model('gpt-6', 40),
          model('gpt-5.4-mini-2026-03-01', 21),
          model('whisper-1', 5),
          model('text-embedding-3-large', 6),
          model('gpt-6-realtime', 41),
          model('o5', 35),
        ],
      }),
    );
    await expect(listModels('openai', 'good', impl)).resolves.toEqual([
      { id: 'gpt-5.4-mini', name: 'gpt-5.4-mini' },
      { id: 'gpt-6', name: 'gpt-6' },
      { id: 'o5', name: 'o5' },
      { id: 'gpt-5.4', name: 'gpt-5.4' },
    ]);
  });

  it('recognises which model ids are for text', () => {
    const accepted = ['gpt-5.4-mini', 'gpt-6', 'gpt-4o', 'gpt-4.1-nano', 'o3', 'o4-mini'];
    const rejected = [
      'gpt-4',
      'gpt-4-turbo',
      'gpt-3.5-turbo',
      'gpt-4o-audio-preview',
      'gpt-4o-2024-08-06',
      'gpt-4o-mini-tts',
      'gpt-image-1',
      'dall-e-3',
      'o1-mini',
      'omni-moderation-latest',
      'gpt-5-codex',
    ];
    expect(accepted.filter(isOpenAISortingModel)).toEqual(accepted);
    expect(rejected.filter(isOpenAISortingModel)).toEqual([]);
  });
});

it('skips the network entirely when there is nothing to do', async () => {
  const { impl, calls } = mockFetch(() => json({}));
  await expect(
    organizeTodos(request({ provider: 'anthropic', entries: [], todos: [], fetch: impl })),
  ).resolves.toEqual({ captured: [], filed: [] });
  expect(calls).toHaveLength(0);
});

it('writes the date in words', () => {
  expect(describeToday(new Date(2026, 11, 25))).toBe('Friday, 25 December 2026');
});
