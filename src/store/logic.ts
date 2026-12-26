import { categoryColorKeys, type CategoryColor } from '../theme/colors';
import type { BoardView, Category, OrganizeResult, Todo } from './types';

/** How many open todos AI needs before it can see a pattern worth naming. */
export const MIN_ITEMS_FOR_PATTERN = 5;

export const MAX_TODO_LENGTH = 280;
/** A raw capture may ramble, especially when dictated. AI boils it down to todos. */
export const MAX_CAPTURE_LENGTH = 1000;
export const MAX_NOTES_LENGTH = 2000;
export const MAX_CATEGORY_NAME_LENGTH = 24;
/** Guards the list against a reply that explodes one capture into dozens of rows. */
export const MAX_TODOS_PER_CAPTURE = 20;

/** Section ids that are not category ids. Category ids never start with "@". */
export const PRIORITY_SECTION = '@priority';
export const INBOX_SECTION = '@inbox';

export interface Section {
  /** `PRIORITY_SECTION`, `INBOX_SECTION` or a category id. */
  id: string;
  kind: 'priority' | 'inbox' | 'category';
  category: Category | null;
  todos: Todo[];
}

export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

export function cleanCategoryName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').slice(0, MAX_CATEGORY_NAME_LENGTH);
}

export function cleanTodoText(text: string, maxLength = MAX_TODO_LENGTH): string {
  return text.trim().replace(/\s+/g, ' ').slice(0, maxLength).trim();
}

/** Tidies a note without flattening it: line breaks and paragraphs are the user's. */
export function cleanNotes(notes: string): string {
  return notes
    .replace(/\r\n?/g, '\n')
    .replace(/[^\S\n]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_NOTES_LENGTH)
    .trim();
}

/** Sets or, with nothing left to say, removes a todo's note. */
export function withNotes(todo: Todo, rawNotes: string): Todo {
  const notes = cleanNotes(rawNotes);
  if ((todo.notes ?? '') === notes) return todo;
  return { ...todo, notes: notes || undefined };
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
 * Active: Priority first, then the Inbox (only when it has items), then every
 * category, including empty ones so they stay available as drop targets. A
 * priority todo shows under Priority instead of its own group.
 * Done: only groups that have completed items, most recently completed first.
 */
export function buildSections(todos: Todo[], categories: Category[], view: BoardView): Section[] {
  const known = new Set(categories.map((c) => c.id));
  const buckets = new Map<string, Todo[]>();
  for (const todo of todos) {
    if (todo.done !== (view === 'done')) continue;
    // A todo pointing at a category that no longer exists belongs in the Inbox.
    const home = todo.categoryId !== null && known.has(todo.categoryId) ? todo.categoryId : INBOX_SECTION;
    const key = view === 'active' && todo.priority ? PRIORITY_SECTION : home;
    const bucket = buckets.get(key);
    if (bucket) bucket.push(todo);
    else buckets.set(key, [todo]);
  }
  if (view === 'done') {
    for (const bucket of buckets.values()) {
      bucket.sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));
    }
  }

  const sections: Section[] = [];
  if (view === 'active') {
    const priority = buckets.get(PRIORITY_SECTION) ?? [];
    // Once the list has groups, Priority stays in place as a drop target, like an empty group does.
    if (priority.length > 0 || categories.length > 0) {
      sections.push({ id: PRIORITY_SECTION, kind: 'priority', category: null, todos: priority });
    }
  }
  const inbox = buckets.get(INBOX_SECTION);
  if (inbox?.length) sections.push({ id: INBOX_SECTION, kind: 'inbox', category: null, todos: inbox });
  for (const category of categories) {
    const bucket = buckets.get(category.id) ?? [];
    if (view === 'done' && bucket.length === 0) continue;
    sections.push({ id: category.id, kind: 'category', category, todos: bucket });
  }
  return sections;
}

/** Puts `moved` directly before `beforeId`, or after the last todo that `sameGroup` accepts. */
function reinsert(
  rest: Todo[],
  moved: Todo,
  beforeId: string | null,
  sameGroup: (todo: Todo) => boolean,
): Todo[] {
  let insertAt = beforeId === null ? -1 : rest.findIndex((t) => t.id === beforeId);
  if (insertAt === -1) {
    let lastInGroup = -1;
    for (let i = 0; i < rest.length; i++) if (sameGroup(rest[i])) lastInGroup = i;
    insertAt = lastInGroup === -1 ? rest.length : lastInGroup + 1;
  }
  return [...rest.slice(0, insertAt), moved, ...rest.slice(insertAt)];
}

/**
 * Moves a todo into a board section, directly before `beforeId`, or to the end
 * of that section when `beforeId` is null. Array order is the display order.
 *
 * Dropping into Priority flags the todo and keeps its group. Dropping into a
 * group or the Inbox files it there by hand and takes it out of Priority.
 */
export function moveTodo(todos: Todo[], id: string, sectionId: string, beforeId: string | null): Todo[] {
  const index = todos.findIndex((t) => t.id === id);
  if (index === -1 || beforeId === id) return todos;
  const rest = [...todos.slice(0, index), ...todos.slice(index + 1)];
  if (sectionId === PRIORITY_SECTION) {
    return reinsert(rest, { ...todos[index], priority: true }, beforeId, (t) => t.priority);
  }
  const categoryId = sectionId === INBOX_SECTION ? null : sectionId;
  const moved: Todo = { ...todos[index], categoryId, priority: false, pinned: true, raw: false };
  return reinsert(rest, moved, beforeId, (t) => !t.priority && t.categoryId === categoryId);
}

/** Files a todo under a group by hand, at the end of that group. Its priority is left alone. */
export function fileTodo(todos: Todo[], id: string, categoryId: string | null): Todo[] {
  const index = todos.findIndex((t) => t.id === id);
  if (index === -1 || todos[index].categoryId === categoryId) return todos;
  const rest = [...todos.slice(0, index), ...todos.slice(index + 1)];
  const moved: Todo = { ...todos[index], categoryId, pinned: true, raw: false };
  return reinsert(rest, moved, null, (t) => t.categoryId === categoryId);
}

export interface ApplyOrganizeOptions {
  /** Refile todos the user filed by hand too. Used when they ask for a re-sort. */
  force?: boolean;
  /** Whether a category name the list does not have yet may become a new group. */
  allowCreate?: boolean;
  /** The text each raw capture had when it was sent. One edited since then is left alone. */
  sentText?: Record<string, string>;
  now?: number;
  createId: () => string;
}

export interface ApplyOrganizeOutcome {
  todos: Todo[];
  categories: Category[];
  created: Category[];
  /** Todos that raw captures turned into. */
  added: number;
  /** Todos, new or existing, that this run put into a group. */
  placed: number;
  /** Todos AI looked at and left without a group. */
  unfiledIds: string[];
}

/**
 * Applies what AI returned.
 *
 * Each raw capture is replaced, in place, by the clean todos it turned into.
 * The first one keeps the capture's id so its row carries on. Existing todos
 * are filed: categories are reused by name (case-insensitive) and created when
 * missing. Pinned or already filed todos are left alone unless `force` is set.
 * AI may add a todo to Priority but never takes one out of it.
 */
export function applyOrganizeResult(
  todos: Todo[],
  categories: Category[],
  result: OrganizeResult,
  options: ApplyOrganizeOptions,
): ApplyOrganizeOutcome {
  const allowCreate = options.allowCreate ?? true;
  const now = options.now ?? Date.now();
  const known = new Set(categories.map((c) => c.id));
  const nextCategories = [...categories];
  const created: Category[] = [];
  const todoById = new Map(todos.map((t) => [t.id, t]));
  const replacements = new Map<string, Todo[]>();
  const unfiledIds: string[] = [];
  let added = 0;
  let placed = 0;

  const resolveCategory = (rawName: string): string | null => {
    const name = cleanCategoryName(rawName);
    if (!name) return null;
    let category = findCategoryByName(nextCategories, name);
    if (!category) {
      if (!allowCreate) return null;
      category = {
        id: options.createId(),
        name,
        color: nextCategoryColor(nextCategories),
        createdAt: now,
      };
      nextCategories.push(category);
      created.push(category);
    }
    return category.id;
  };

  for (const { entryId, todos: items } of result.captured) {
    const entry = todoById.get(entryId);
    if (!entry || replacements.has(entryId)) continue;
    // The capture changed hands while the request was out: it is the user's now.
    if (!entry.raw || entry.done || entry.pinned) continue;
    const sent = options.sentText?.[entryId];
    if (sent !== undefined && sent !== entry.text) continue;

    const next: Todo[] = [];
    const seen = new Set<string>();
    for (const item of items) {
      const text = cleanTodoText(item.text);
      const key = text.toLocaleLowerCase();
      if (!text || seen.has(key) || next.length >= MAX_TODOS_PER_CAPTURE) continue;
      seen.add(key);
      const first = next.length === 0;
      next.push({
        id: first ? entry.id : options.createId(),
        text,
        categoryId: resolveCategory(item.categoryName),
        done: false,
        createdAt: first ? entry.createdAt : now,
        completedAt: null,
        pinned: false,
        priority: entry.priority || item.priority,
        raw: false,
        // A note written on the capture stays with the todo that takes its place.
        notes: first ? entry.notes : undefined,
      });
    }
    // Nothing usable came back: keep what the person wrote, as an ordinary todo.
    if (next.length === 0) next.push({ ...entry, raw: false });
    replacements.set(entryId, next);
    added += next.length;
    for (const todo of next) {
      if (todo.categoryId === null) unfiledIds.push(todo.id);
      else placed++;
    }
  }

  for (const { todoId, categoryName, priority } of result.filed) {
    const todo = todoById.get(todoId);
    if (!todo || replacements.has(todoId)) continue;
    const alreadyFiled = todo.categoryId !== null && known.has(todo.categoryId);
    if (!options.force && (todo.pinned || alreadyFiled)) continue;
    const categoryId = resolveCategory(categoryName);
    if (categoryId === null && !alreadyFiled) unfiledIds.push(todoId);
    const next: Todo = {
      ...todo,
      categoryId: categoryId ?? todo.categoryId,
      priority: todo.priority || priority,
    };
    if (next.categoryId === todo.categoryId && next.priority === todo.priority) continue;
    if (next.categoryId !== todo.categoryId) placed++;
    replacements.set(todoId, [next]);
  }

  if (replacements.size === 0) {
    return { todos, categories, created: [], added: 0, placed: 0, unfiledIds };
  }
  return {
    todos: todos.flatMap((t) => replacements.get(t.id) ?? [t]),
    categories: created.length > 0 ? nextCategories : categories,
    created,
    added,
    placed,
    unfiledIds,
  };
}

/** Open todos that AI is still allowed to work on: raw captures and anything unfiled. */
export function pendingForAi(todos: Todo[], categories: Category[]): Todo[] {
  const known = new Set(categories.map((c) => c.id));
  return todos.filter((t) => !t.done && !t.pinned && (t.categoryId === null || !known.has(t.categoryId)));
}

export function countOpen(todos: Todo[]): number {
  let count = 0;
  for (const todo of todos) if (!todo.done) count++;
  return count;
}
