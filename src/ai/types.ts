import type { AiProvider, Assignment } from '../store/types';

export type FetchLike = typeof fetch;

export interface CategoryContext {
  name: string;
  /** A few todos already filed here, so the model learns what the user means by it. */
  examples: string[];
}

export interface CategorizeRequest {
  provider: AiProvider;
  apiKey: string;
  todos: { id: string; text: string }[];
  categories: CategoryContext[];
  /** Injected in tests. Defaults to the platform fetch. */
  fetch?: FetchLike;
}

export type AiErrorCode = 'auth' | 'network' | 'rate_limit' | 'refused' | 'bad_response' | 'unknown';

export class AiError extends Error {
  readonly code: AiErrorCode;

  constructor(code: AiErrorCode, message: string) {
    super(message);
    this.name = 'AiError';
    this.code = code;
  }
}

export const providerLabels: Record<AiProvider, string> = {
  anthropic: 'Claude',
  openai: 'OpenAI',
};

export const providerKeyPages: Record<AiProvider, string> = {
  anthropic: 'https://platform.claude.com/settings/keys',
  openai: 'https://platform.openai.com/api-keys',
};

export const providerKeyHints: Record<AiProvider, string> = {
  anthropic: 'sk-ant-...',
  openai: 'sk-...',
};

export type { Assignment };
