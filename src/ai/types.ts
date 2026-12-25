import type { AiModel, AiProvider, Assignment, CapturedTodo, OrganizeResult } from '../store/types';

export type FetchLike = typeof fetch;

export interface CategoryContext {
  name: string;
  /** A few todos already filed here, so the model learns what the user means by it. */
  examples: string[];
}

export interface OrganizeRequest {
  provider: AiProvider;
  apiKey: string;
  /** The model picked in Settings. Defaults to the provider's built-in model. */
  model?: AiModel;
  /** Raw captures to turn into clean todos: split, tidied and filed. */
  entries: { id: string; text: string }[];
  /** Todos already on the list. They are only filed, never reworded. */
  todos: { id: string; text: string }[];
  categories: CategoryContext[];
  /** False while the list is too short to see a pattern worth naming. */
  allowNewCategories: boolean;
  /** The current date in words, so "tomorrow" and "by Friday" can be judged. */
  today: string;
  /** Injected in tests. Defaults to the platform fetch. */
  fetch?: FetchLike;
}

export type AiErrorCode =
  'auth' | 'network' | 'rate_limit' | 'refused' | 'model' | 'bad_response' | 'unknown';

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

/** The model each provider uses until the user picks another. */
export const defaultModels: Record<AiProvider, AiModel> = {
  anthropic: { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', supportsEffort: true },
  openai: { id: 'gpt-5.4-mini', name: 'gpt-5.4-mini' },
};

export type { AiModel, Assignment, CapturedTodo, OrganizeResult };
