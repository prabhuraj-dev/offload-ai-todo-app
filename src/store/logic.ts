import { categoryColorKeys, type CategoryColor } from '../theme/colors';
import type { Assignment, BoardView, Category, Todo } from './types';

/** How many open todos AI needs before it can see a pattern worth naming. */
export const MIN_ITEMS_FOR_PATTERN = 5;

export const MAX_TODO_LENGTH = 280;
export const MAX_CATEGORY_NAME_LENGTH = 24;

export interface Section {
  categoryId: string | null;
  category: Category | null;
  todos: Todo[];
}

export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

export function cleanCategoryName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').slice(0, MAX_CATEGORY_NAME_LENGTH);
}

export function findCategoryByName(categories: Category[], name: string): Category | undefined {
  const target = normalizeName(name);
  return categories.find((c) => normalizeName(c.name) === target);
}

/** Picks the least used palette color so neighbouring groups stay distinguishable. */
export function nextCategoryColor(categories: Category[]): CategoryColor {
  const usage = new Map<CategoryColor, number>(categoryColorKeys.map((key) => [key, 0]));
  for (const category of categories) usage.set(category.color, (usage.get(category.color) ?? 0) + 1);
  let best = categoryColorKeys[0];
  for (const key of categoryColorKeys) {
    if ((usage.get(key) ?? 0) < (usage.get(best) ?? 0)) best = key;
  }
  return best;
}

/**
 * Groups todos for a board view.
 * Active: Inbox first (only when it has items), then every category, including
 * empty ones so they stay available as drop targets.
 * Done: only groups that have completed items, most recently completed first.
 */
export function buildSections(todos: Todo[], categories: Category[], view: BoardView): Section[] {
  const known = new Set(categories.map((c) => c.id));
  const byCategory = new Map<string | null, Todo[]>();
  for (const todo of todos) {
    if (todo.done !== (view === 'done')) continue;
    // A todo pointing at a category that no longer exists belongs in the Inbox.
    const key = todo.categoryId !== null && known.has(todo.categoryId) ? todo.categoryId : null;
    const bucket = byCategory.get(key);
    if (bucket) bucket.push(todo);
    else byCategory.set(key, [todo]);
  }
  if (view === 'done') {
    for (const bucket of byCategory.values()) {
      bucket.sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));
    }
  }

  const sections: Section[] = [];
  const inbox = byCategory.get(null);
  if (inbox?.length) sections.push({ categoryId: null, category: null, todos: inbox });
  for (const category of categories) {
    const bucket = byCategory.get(category.id) ?? [];
    if (view === 'done' && bucket.length === 0) continue;
    sections.push({ categoryId: category.id, category, todos: bucket });
  }
  return sections;
}

/**
 * Moves a todo into `categoryId`, directly before `beforeId`, or to the end of
 * that group when `beforeId` is null. Array order is the display order.
 */
export function moveTodo(
  todos: Todo[],
  id: string,
  categoryId: string | null,
  beforeId: string | null,
): Todo[] {
  const index = todos.findIndex((t) => t.id === id);
  if (index === -1 || beforeId === id) return todos;
  const moved: Todo = { ...todos[index], categoryId, pinned: true };
  const rest = [...todos.slice(0, index), ...todos.slice(index + 1)];

  let insertAt = beforeId === null ? -1 : rest.findIndex((t) => t.id === beforeId);
  if (insertAt === -1) {
    let lastInGroup = -1;
    for (let i = 0; i < rest.length; i++) if (rest[i].categoryId === categoryId) lastInGroup = i;
    insertAt = lastInGroup === -1 ? rest.length : lastInGroup + 1;
  }
  return [...rest.slice(0, insertAt), moved, ...rest.slice(insertAt)];
}

/**
 * Applies AI assignments: reuses categories by name (case-insensitive), creates
 * the missing ones, and files each todo. Pinned or already filed todos are left
 * alone unless `force` is set (used by "reorganize everything").
 */
export function applyAssignments(
  todos: Todo[],
  categories: Category[],
  assignments: Assignment[],
  options: { force?: boolean; now?: number; createId: () => string },
): { todos: Todo[]; categories: Category[]; created: Category[] } {
  const nextCategories = [...categories];
  const created: Category[] = [];
  const target = new Map<string, string>();
  const todoById = new Map(todos.map((t) => [t.id, t]));

  for (const { todoId, categoryName } of assignments) {
    const todo = todoById.get(todoId);
    const name = cleanCategoryName(categoryName);
    if (!todo || !name) continue;
    if (!options.force && (todo.pinned || todo.categoryId !== null)) continue;
    let category = findCategoryByName(nextCategories, name);
    if (!category) {
      category = {
        id: options.createId(),
        name,
        color: nextCategoryColor(nextCategories),
        createdAt: options.now ?? Date.now(),
      };
      nextCategories.push(category);
      created.push(category);
    }
    target.set(todoId, category.id);
  }

  if (target.size === 0) return { todos, categories, created: [] };
  const nextTodos = todos.map((t) => {
    const categoryId = target.get(t.id);
    return categoryId === undefined || categoryId === t.categoryId ? t : { ...t, categoryId };
  });
  return { todos: nextTodos, categories: nextCategories, created };
}

/** Open todos that AI is still allowed to file. */
export function pendingForAi(todos: Todo[], categories: Category[]): Todo[] {
  const known = new Set(categories.map((c) => c.id));
  return todos.filter((t) => !t.done && !t.pinned && (t.categoryId === null || !known.has(t.categoryId)));
}

export function countOpen(todos: Todo[]): number {
  let count = 0;
  for (const todo of todos) if (!todo.done) count++;
  return count;
}
