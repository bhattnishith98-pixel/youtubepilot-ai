import { decryptSecret } from '../utils/crypto.js';
import type { StoredCredential } from './stateStore.js';

export interface ProviderMeta {
  id: StoredCredential['provider'];
  name: string;
  defaultBaseUrl: string;
  models: string[];
}

export const AI_PROVIDERS: ProviderMeta[] = [
  {
    id: 'openai',
    name: 'OpenAI',
    defaultBaseUrl: 'https://api.openai.com/v1',
    models: ['gpt-4o', 'gpt-4o-mini', 'gpt-4.1', 'gpt-4.1-mini', 'o3-mini'],
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    defaultBaseUrl: 'https://api.anthropic.com/v1',
    models: ['claude-sonnet-4-20250514', 'claude-3-5-sonnet-latest', 'claude-3-5-haiku-latest'],
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    models: ['gemini-2.5-pro', 'gemini-2.5-flash', 'gemini-2.0-flash'],
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    models: ['openai/gpt-4o-mini', 'anthropic/claude-3.5-sonnet', 'google/gemini-2.5-flash'],
  },
  {
    id: 'custom',
    name: 'Custom (OpenAI-compatible)',
    defaultBaseUrl: '',
    models: ['default'],
  },
];

export interface CompletionRequest {
  credential: StoredCredential;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
}

export interface CompletionResponse {
  text: string;
  provider: string;
  model: string;
}

/**
 * Calls the user's configured AI provider using their encrypted API key.
 * Keys are decrypted in-memory only for the duration of the outbound HTTPS request.
 */
export async function callAiProvider(req: CompletionRequest): Promise<CompletionResponse> {
  const apiKey = decryptSecret({
    ciphertext: req.credential.encryptedApiKey,
    iv: req.credential.iv,
    authTag: req.credential.authTag,
  });

  const provider = req.credential.provider;
  const model = req.model || req.credential.defaultModel;

  if (provider === 'anthropic') {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: 2048,
        system: req.systemPrompt,
        messages: [{ role: 'user', content: req.userPrompt }],
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Anthropic API error (${res.status}): ${errText.slice(0, 300)}`);
    }
    const data = (await res.json()) as { content?: Array<{ text?: string }> };
    return {
      text: data.content?.[0]?.text ?? '',
      provider,
      model,
    };
  }

  if (provider === 'gemini') {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: req.systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: req.userPrompt }] }],
        generationConfig: { temperature: req.temperature ?? 0.6 },
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 300)}`);
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    return {
      text: data.candidates?.[0]?.content?.parts?.[0]?.text ?? '',
      provider,
      model,
    };
  }

  // OpenAI, OpenRouter, or custom OpenAI-compatible endpoint
  const meta = AI_PROVIDERS.find((p) => p.id === provider);
  const baseUrl = (req.credential.baseUrl || meta?.defaultBaseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: req.temperature ?? 0.6,
      messages: [
        { role: 'system', content: req.systemPrompt },
        { role: 'user', content: req.userPrompt },
      ],
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`${provider} API error (${res.status}): ${errText.slice(0, 300)}`);
  }
  const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  return {
    text: data.choices?.[0]?.message?.content ?? '',
    provider,
    model,
  };
}
