import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { buildOpenAiChatUrl, createAiClient, resolveAiConfig, getAiModel } from './aiClient.ts';

describe('resolveAiConfig', () => {
  const original = { ...process.env };

  beforeEach(() => {
    delete process.env.OPENCODE_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.AI_PROVIDER;
    delete process.env.OPENCODE_API_BASE_URL;
    delete process.env.OPENCODE_MODEL;
    delete process.env.GEMINI_MODEL;
    delete process.env.AI_API_STYLE;
    delete process.env.OPENCODE_SESSION_ID;
  });

  afterEach(() => {
    process.env = { ...original };
  });

  it('returns null without keys', () => {
    expect(resolveAiConfig()).toBeNull();
  });

  it('returns null for placeholders', () => {
    process.env.GEMINI_API_KEY = 'MY_GEMINI_API_KEY';
    process.env.OPENCODE_API_KEY = 'MY_OPENCODE_API_KEY';
    expect(resolveAiConfig()).toBeNull();
  });

  it('uses Gemini when only Gemini key exists', () => {
    process.env.GEMINI_API_KEY = 'gemini-key';
    const config = resolveAiConfig();
    expect(config?.provider).toBe('gemini');
    expect(config?.baseUrl).toBe('https://generativelanguage.googleapis.com');
    expect(config?.apiKey).toBe('gemini-key');
  });

  it('uses OpenCode when key exists', () => {
    process.env.OPENCODE_API_KEY = 'oc_sk_test';
    const config = resolveAiConfig();
    expect(config?.provider).toBe('opencode');
    expect(config?.baseUrl).toBe('https://opencode.ai/inference/google');
    expect(config?.headers?.Authorization).toBe('Bearer oc_sk_test');
    expect(config?.headers?.['x-opencode-session']).toMatch(/^ses_/);
    expect(config?.headers?.['User-Agent']).toBe('neraca-app/1.0');
  });

  it('detects OpenCode Go endpoints and supports session override', () => {
    process.env.OPENCODE_API_KEY = 'oc_sk_test';
    process.env.OPENCODE_API_BASE_URL = 'https://opencode.ai/inference/go/openai/v1';
    process.env.OPENCODE_SESSION_ID = 'ses_custom123';
    const config = resolveAiConfig();
    expect(config?.apiStyle).toBe('openai');
    expect(config?.headers?.['x-opencode-session']).toBe('ses_custom123');
  });

  it('prefers OpenCode when both keys exist', () => {
    process.env.OPENCODE_API_KEY = 'oc_sk_test';
    process.env.GEMINI_API_KEY = 'gemini-key';
    expect(resolveAiConfig()?.provider).toBe('opencode');
  });

  it('returns null when provider is forced but key missing', () => {
    process.env.AI_PROVIDER = 'opencode';
    expect(resolveAiConfig()).toBeNull();
    process.env.AI_PROVIDER = 'gemini';
    expect(resolveAiConfig()).toBeNull();
  });

  it('trims whitespace and allows overrides', () => {
    process.env.OPENCODE_API_KEY = '  oc_sk_test  ';
    process.env.OPENCODE_API_BASE_URL = '  https://example.test/google  ';
    process.env.OPENCODE_MODEL = '  gemini-override  ';
    const config = resolveAiConfig();
    expect(config?.apiKey).toBe('oc_sk_test');
    expect(config?.baseUrl).toBe('https://example.test/google');
    expect(config?.model).toBe('gemini-override');
    expect(config?.apiStyle).toBe('gemini');
  });

  it('auto-detects OpenAI-compatible endpoint and passes model through', () => {
    process.env.OPENCODE_API_KEY = 'oc_sk_test';
    process.env.OPENCODE_API_BASE_URL = 'https://opencode.ai/inference/openai/v1';
    process.env.OPENCODE_MODEL = 'deepseek-v4.1-flash';
    const config = resolveAiConfig();
    expect(config?.apiStyle).toBe('openai');
    expect(config?.baseUrl).toBe('https://opencode.ai/inference/openai/v1');
    expect(config?.model).toBe('deepseek-v4.1-flash');
  });

  it('allows explicit AI_API_STYLE override', () => {
    process.env.OPENCODE_API_KEY = 'oc_sk_test';
    process.env.OPENCODE_API_BASE_URL = 'https://opencode.ai/inference/google';
    process.env.AI_API_STYLE = 'openai';
    expect(resolveAiConfig()?.apiStyle).toBe('openai');

    process.env.AI_API_STYLE = 'gemini';
    process.env.OPENCODE_API_BASE_URL = 'https://opencode.ai/inference/openai/v1';
    expect(resolveAiConfig()?.apiStyle).toBe('gemini');
  });
});

describe('buildOpenAiChatUrl', () => {
  it('appends /chat/completions and normalizes trailing slash', () => {
    expect(buildOpenAiChatUrl('https://opencode.ai/inference/openai/v1')).toBe(
      'https://opencode.ai/inference/openai/v1/chat/completions',
    );
    expect(buildOpenAiChatUrl('https://opencode.ai/inference/openai/v1/')).toBe(
      'https://opencode.ai/inference/openai/v1/chat/completions',
    );
  });

  it('keeps an existing /chat/completions URL', () => {
    expect(buildOpenAiChatUrl('https://example.test/v1/chat/completions')).toBe(
      'https://example.test/v1/chat/completions',
    );
  });
});

describe('OpenAI-compatible adapter', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends image and json response_format and returns text', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({ choices: [{ message: { content: '{"itemPrice":3000000}' } }] }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const client = createAiClient({
      OPENCODE_API_KEY: 'oc_sk_test',
      OPENCODE_API_BASE_URL: 'https://opencode.ai/inference/openai/v1',
      OPENCODE_MODEL: 'deepseek-v4.1-flash',
      OPENCODE_SESSION_ID: 'ses_test',
    });
    const result = await client?.generateJson({
      systemInstruction: 'sys',
      prompt: 'prompt',
      image: { data: 'abc', mimeType: 'image/png' },
    });

    expect(result).toBe('{"itemPrice":3000000}');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://opencode.ai/inference/openai/v1/chat/completions');
    expect(init?.headers?.['x-opencode-session']).toBe('ses_test');
    const body = JSON.parse(String(init?.body));
    expect(body.model).toBe('deepseek-v4.1-flash');
    expect(body.response_format).toEqual({ type: 'json_object' });
    expect(body.messages[1].content[1].image_url.url).toBe('data:image/png;base64,abc');
  });
});

describe('getAiModel', () => {
  const original = { ...process.env };

  beforeEach(() => {
    delete process.env.OPENCODE_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.AI_PROVIDER;
    delete process.env.OPENCODE_MODEL;
    delete process.env.GEMINI_MODEL;
    delete process.env.AI_API_STYLE;
    delete process.env.OPENCODE_SESSION_ID;
  });

  afterEach(() => {
    process.env = { ...original };
  });

  it('falls back to default model', () => {
    expect(getAiModel()).toBe('gemini-3.5-flash-lite');
  });
});