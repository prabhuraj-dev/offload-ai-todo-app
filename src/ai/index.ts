import type { AiModel, AiProvider, Category, OrganizeResult, Todo } from '../store/types';
import { listAnthropicModels, organizeWithAnthropic, verifyAnthropicKey } from './anthropic';
import { listOpenAIModels, organizeWithOpenAI, verifyOpenAIKey } from './openai';
import { type CategoryContext, defaultModels, type FetchLike, type OrganizeRequest } from './types';

export * from './types';

const EXAMPLES_PER_CATEGORY = 5;

/** Turns raw captures into clean todos and files existing ones, in a single request. */
export function organizeTodos(request: OrganizeRequest): Promise<OrganizeResult> {
  if (request.entries.length === 0 && request.todos.length === 0) {
    return Promise.resolve({ captured: [], filed: [] });
  }
  return request.provider === 'anthropic' ? organizeWithAnthropic(request) : organizeWithOpenAI(request);
}

export function verifyKey(provider: AiProvider, apiKey: string, fetchImpl?: FetchLike): Promise<void> {
  return provider === 'anthropic'
    ? verifyAnthropicKey(apiKey, fetchImpl)
    : verifyOpenAIKey(apiKey, fetchImpl);
}

/** The provider's models that can sort todos. The app's default is always among them, first. */
export async function listModels(
  provider: AiProvider,
  apiKey: string,
  fetchImpl?: FetchLike,
): Promise<AiModel[]> {
  const listed = await (provider === 'anthropic'
    ? listAnthropicModels(apiKey, fetchImpl)
    : listOpenAIModels(apiKey, fetchImpl));
  const fallback = defaultModels[provider];
  const preferred = listed.find((model) => model.id === fallback.id) ?? fallback;
  return [preferred, ...listed.filter((model) => model.id !== fallback.id)];
}

/** Describes existing categories to the model, with recent examples from each. */
export function buildCategoryContext(
  categories: Category[],
  todos: Todo[],
  excludeIds: Set<string>,
): CategoryContext[] {
  return categories.map((category) => {
    const examples: string[] = [];
    for (let i = todos.length - 1; i >= 0 && examples.length < EXAMPLES_PER_CATEGORY; i--) {
      const todo = todos[i];
      if (todo.categoryId === category.id && !excludeIds.has(todo.id)) examples.push(todo.text);
    }
    return { name: category.name, examples };
  });
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** The date in words, in English because the prompt is: "Friday, 25 December 2026". */
export function describeToday(now = new Date()): string {
  return `${WEEKDAYS[now.getDay()]}, ${now.getDate()} ${MONTHS[now.getMonth()]} ${now.getFullYear()}`;
}
