import { z } from 'zod';

import type { Assignment } from '../store/types';
import { AiError, type CategorizeRequest } from './types';

export const SYSTEM_PROMPT = `You organize a personal to-do list inside Offload, a to-do app. People type things in quickly and never file them, so the app relies on you to keep the list grouped in a way that feels obvious to its owner.

You receive the categories the list already has (possibly none), a few todos already filed under each so you can see how this person uses them, and the new todos to file. Return exactly one assignment for every new todo.

How to choose:
- Reuse an existing category whenever the todo reasonably fits it, and copy its name exactly. The user has already seen those groups, and a stable list matters more to them than a perfect taxonomy.
- Create a new category only when nothing existing fits. Name it for a broad area of life the user will keep adding to, such as Work, Home, Errands, Health, Money, People, Learning or Ideas, in one or two words of Title Case with no emoji or punctuation.
- Keep the list small. A typical list has three to six categories, and a category that would hold a single todo is usually a sign that a broader one fits better.
- Write new category names in the language the todos are written in.`;

export const AssignmentsSchema = z.object({
  assignments: z.array(
    z.object({
      id: z.string().describe('The id of the todo, copied from the input.'),
      category: z.string().describe('The category name to file this todo under.'),
    }),
  ),
});

export type AssignmentsPayload = z.infer<typeof AssignmentsSchema>;

/**
 * Todos are sent under short positional ids. They cost fewer tokens than the
 * real ids and cannot be mangled into another todo's id.
 */
export function buildUserMessage(request: Pick<CategorizeRequest, 'todos' | 'categories'>): string {
  return JSON.stringify({
    existing_categories: request.categories,
    todos: request.todos.map((todo, index) => ({ id: String(index + 1), text: todo.text })),
  });
}

export function toAssignments(
  payload: AssignmentsPayload | null | undefined,
  todos: CategorizeRequest['todos'],
): Assignment[] {
  if (!payload) throw new AiError('bad_response', 'The AI reply could not be read.');
  const assignments: Assignment[] = [];
  const seen = new Set<string>();
  for (const { id, category } of payload.assignments) {
    const todo = todos[Number(id) - 1];
    const categoryName = category.trim();
    if (!todo || !categoryName || seen.has(todo.id)) continue;
    seen.add(todo.id);
    assignments.push({ todoId: todo.id, categoryName });
  }
  return assignments;
}
