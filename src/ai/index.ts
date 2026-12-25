import type { AiProvider, Assignment, Category, Todo } from '../store/types';
import { categorizeWithAnthropic, verifyAnthropicKey } from './anthropic';
import { categorizeWithOpenAI, verifyOpenAIKey } from './openai';
import type { CategorizeRequest, CategoryContext, FetchLike } from './types';

export * from './types';

const EXAMPLES_PER_CATEGORY = 5;

export function categorize(request: CategorizeRequest): Promise<Assignment[]> {
  if (request.todos.length === 0) return Promise.resolve([]);
  return request.provider === 'anthropic' ? categorizeWithAnthropic(request) : categorizeWithOpenAI(request);
}

export function verifyKey(provider: AiProvider, apiKey: string, fetchImpl?: FetchLike): Promise<void> {
  return provider === 'anthropic'
    ? verifyAnthropicKey(apiKey, fetchImpl)
    : verifyOpenAIKey(apiKey, fetchImpl);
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
