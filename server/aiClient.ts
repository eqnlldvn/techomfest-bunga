import { randomUUID } from 'node:crypto';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const DEFAULT_SESSION_ID = `ses_${randomUUID().replace(/-/g, '')}`;

export type AiProvider = 'opencode' | 'gemini';
export type AiApiStyle = 'gemini' | 'openai';

export interface AiConfig {
  provider: AiProvider;
  apiStyle: AiApiStyle;
  apiKey: string;
  baseUrl: string;
  apiVersion: string;
  model: string;
  headers?: Record<string, string>;
}

export interface AiClient {
  generateText(input: {
    systemInstruction: string;
    prompt: string;
  }): Promise<string>;
  generateJson(input: {
    systemInstruction: string;
    prompt: string;
    image?: { data: string; mimeType: string };
  }): Promise<string>;
}

export function isPlaceholder(value: string | undefined): boolean {
  const trimmed = value?.trim();
  return !trimmed || trimmed === 'MY_GEMINI_API_KEY' || trimmed === 'MY_OPENCODE_API_KEY';
}

function resolveApiStyle(
  rawStyle: string | undefined,
  baseUrl: string,
): AiApiStyle {
  const style = rawStyle?.trim().toLowerCase();
  if (style === 'openai' || style === 'gemini') {
    return style;
  }
  const normalized = baseUrl.trim().toLowerCase();
  if (/\/openai(\/|$)/.test(normalized) || /\/v1\/?$/.test(normalized)) {
    return 'openai';
  }
  return 'gemini';
}

export function buildOpenAiChatUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (/\/chat\/completions$/i.test(trimmed)) {
    return trimmed;
  }
  return `${trimmed}/chat/completions`;
}

export function resolveAiConfig(env: NodeJS.ProcessEnv = process.env): AiConfig | null {
  const providerPreference = env.AI_PROVIDER?.trim().toLowerCase() || 'auto';
  const openCodeKey = env.OPENCODE_API_KEY?.trim();
  const geminiKey = env.GEMINI_API_KEY?.trim();

  const useOpenCode =
    (providerPreference === 'opencode' ||
      (providerPreference === 'auto' && !isPlaceholder(openCodeKey))) &&
    !isPlaceholder(openCodeKey);

  if (useOpenCode && openCodeKey) {
    const baseUrl =
      env.OPENCODE_API_BASE_URL?.trim() || 'https://opencode.ai/inference/google';
    return {
      provider: 'opencode',
      apiStyle: resolveApiStyle(env.AI_API_STYLE, baseUrl),
      apiKey: openCodeKey,
      baseUrl,
      apiVersion: 'v1beta',
      model:
        env.OPENCODE_MODEL?.trim() ||
        env.GEMINI_MODEL?.trim() ||
        'gemini-3.5-flash-lite',
      headers: {
        Authorization: `Bearer ${openCodeKey}`,
        'x-opencode-session':
          env.OPENCODE_SESSION_ID?.trim() || DEFAULT_SESSION_ID,
        'User-Agent': 'neraca-app/1.0',
      },
    };
  }

  const useGemini =
    providerPreference === 'gemini' ||
    (providerPreference === 'auto' && !isPlaceholder(geminiKey));

  if (useGemini && !isPlaceholder(geminiKey) && geminiKey) {
    return {
      provider: 'gemini',
      apiStyle: resolveApiStyle(env.AI_API_STYLE, 'https://generativelanguage.googleapis.com'),
      apiKey: geminiKey,
      baseUrl: 'https://generativelanguage.googleapis.com',
      apiVersion: 'v1beta',
      model: env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite',
      headers: { 'User-Agent': 'aistudio-build' },
    };
  }

  return null;
}

function createGeminiAdapter(config: AiConfig): AiClient {
  const client = new GoogleGenAI({
    apiKey: config.apiKey,
    httpOptions: {
      baseUrl: config.baseUrl,
      apiVersion: config.apiVersion,
      headers: config.headers,
    },
  });

  return {
    async generateText({ systemInstruction, prompt }) {
      const response = await client.models.generateContent({
        model: config.model,
        contents: prompt,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        },
      });
      return response.text ?? '';
    },
    async generateJson({ systemInstruction, prompt, image }) {
      const parts = image
        ? [
            { inlineData: { mimeType: image.mimeType, data: image.data } },
            { text: prompt },
          ]
        : [{ text: prompt }];
      const response = await client.models.generateContent({
        model: config.model,
        contents: { parts },
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              itemPrice: {
                type: Type.NUMBER,
                nullable: true,
                description: 'Harga barang atau pokok pinjaman dalam IDR, atau null.',
              },
              cashReceived: {
                type: Type.NUMBER,
                nullable: true,
                description: 'Dana bersih yang diterima dalam IDR jika berbeda dari harga, atau null.',
              },
              tenor: {
                type: Type.INTEGER,
                nullable: true,
                description: 'Jumlah periode tenor (bilangan bulat), atau null.',
              },
              tenorUnit: {
                type: Type.STRING,
                enum: ['month', 'day'],
                nullable: true,
                description: "Satuan tenor: 'month' atau 'day', atau null.",
              },
              installment: {
                type: Type.NUMBER,
                nullable: true,
                description: 'Nominal cicilan per periode dalam IDR, atau null.',
              },
              upfrontFee: {
                type: Type.NUMBER,
                nullable: true,
                description: 'Biaya awal/admin/provisi yang dibebankan di muka dalam IDR, atau null.',
              },
              recurringFee: {
                type: Type.NUMBER,
                nullable: true,
                description: 'Biaya rutin per periode di luar cicilan pokok dalam IDR, atau null.',
              },
              singlePayment: {
                type: Type.BOOLEAN,
                nullable: true,
                description: 'true jika pelunasan satu kali sekaligus, false jika cicilan berkala, atau null.',
              },
              totalRepayment: {
                type: Type.NUMBER,
                nullable: true,
                description: 'Total yang dibayar kembali untuk penawaran bayar sekali, dalam IDR, atau null.',
              },
              lateFeeNote: {
                type: Type.STRING,
                nullable: true,
                description: 'Catatan denda keterlambatan jika tertulis pada gambar, atau null.',
              },
            },
          },
        },
      });
      return response.text ?? '';
    },
  };
}

const OPENAI_JSON_SHAPE_HINT =
  'Balas hanya JSON object dengan field: itemPrice, cashReceived, tenor, tenorUnit, installment, upfrontFee, recurringFee, singlePayment, totalRepayment, lateFeeNote. Gunakan null jika tidak jelas.';

function createOpenAiAdapter(config: AiConfig): AiClient {
  const url = buildOpenAiChatUrl(config.baseUrl);
  const headers = {
    'Content-Type': 'application/json',
    ...(config.headers ?? { Authorization: `Bearer ${config.apiKey}` }),
  };

  async function chat(
    messages: Array<{ role: string; content: unknown }>,
    responseFormat?: { type: string },
  ): Promise<string> {
    const body: Record<string, unknown> = {
      model: config.model,
      messages,
    };
    if (responseFormat) {
      body.response_format = responseFormat;
    }

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(30_000),
      });
    } catch (error) {
      console.error(
        `[ai] ${config.provider}/${config.apiStyle} fetch failed model=${config.model}:`,
        error instanceof Error ? error.cause ?? error : error,
      );
      throw error;
    }
    const text = await response.text();
    if (!response.ok) {
      console.error(
        `[ai] ${config.provider}/${config.apiStyle} request failed (${response.status}) model=${config.model}: ${text.slice(0, 300)}`,
      );
      throw new Error(`AI request failed (${response.status}): ${text.slice(0, 200)}`);
    }

    let parsed: { choices?: Array<{ message?: { content?: unknown } }> };
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error('AI response is not valid JSON.');
    }

    const content = parsed.choices?.[0]?.message?.content;
    if (typeof content === 'string') {
      return content;
    }
    if (Array.isArray(content)) {
      return content
        .map((part) => (part && typeof part === 'object' && 'text' in part ? String(part.text ?? '') : ''))
        .join('');
    }
    return '';
  }

  return {
    async generateText({ systemInstruction, prompt }) {
      return chat([
        { role: 'system', content: systemInstruction },
        { role: 'user', content: prompt },
      ]);
    },
    async generateJson({ systemInstruction, prompt, image }) {
      const userContent = image
        ? [
            { type: 'text', text: prompt },
            {
              type: 'image_url',
              image_url: { url: `data:${image.mimeType};base64,${image.data}` },
            },
          ]
        : prompt;
      return chat(
        [
          { role: 'system', content: `${systemInstruction} ${OPENAI_JSON_SHAPE_HINT}` },
          { role: 'user', content: userContent },
        ],
        { type: 'json_object' },
      );
    },
  };
}

export function createAiClient(env: NodeJS.ProcessEnv = process.env): AiClient | null {
  const config = resolveAiConfig(env);
  if (!config) return null;
  return config.apiStyle === 'openai'
    ? createOpenAiAdapter(config)
    : createGeminiAdapter(config);
}

export function getAiModel(env: NodeJS.ProcessEnv = process.env): string {
  return resolveAiConfig(env)?.model || 'gemini-3.5-flash-lite';
}
