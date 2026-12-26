import {
  applyOrganizeResult,
  buildSections,
  cleanNotes,
  fileTodo,
  INBOX_SECTION,
  MAX_NOTES_LENGTH,
  MAX_TODOS_PER_CAPTURE,
  moveTodo,
  nextCategoryColor,
  pendingForAi,
  PRIORITY_SECTION,
  withNotes,
} from '../logic';
import { migrateState } from '../todoStore';
import type { Category, OrganizeResult, Todo } from '../types';

let seq = 0;
const todo = (id: string, categoryId: string | null, patch: Partial<Todo> = {}): Todo => ({
  id,
  text: `todo ${id}`,
  categoryId,
  done: false,
  createdAt: ++seq,
  completedAt: null,
  pinned: false,
  priority: false,
  ...patch,
});
const category = (id: string, name: string, patch: Partial<Category> = {}): Category => ({
  id,
  name,
  color: 'violet',
  createdAt: ++seq,
  ...patch,
});
const ids = (todos: Todo[]) => todos.map((t) => t.id);
const createId = () => `new-${++seq}`;

describe('buildSections', () => {
  const categories = [category('work', 'Work'), category('home', 'Home')];

  it('puts Priority and the Inbox first and keeps empty categories as drop targets', () => {
    const sections = buildSections([todo('a', null), todo('b', 'home')], categories, 'active');
    expect(sections.map((s) => s.id)).toEqual([PRIORITY_SECTION, INBOX_SECTION, 'work', 'home']);
    expect(sections.map((s) => s.kind)).toEqual(['priority', 'inbox', 'category', 'category']);
    expect(sections.map((s) => ids(s.todos))).toEqual([[], ['a'], [], ['b']]);
  });

  it('hides the Inbox when nothing is unfiled', () => {
    const sections = buildSections([todo('a', 'work')], categories, 'active');
    expect(sections.map((s) => s.id)).toEqual([PRIORITY_SECTION, 'work', 'home']);
  });

  it('shows a priority todo under Priority instead of its own group', () => {
    const todos = [
      todo('a', 'work', { priority: true }),
      todo('b', 'work'),
      todo('c', null, { priority: true }),
    ];
    const sections = buildSections(todos, categories, 'active');
    expect(ids(sections[0].todos)).toEqual(['a', 'c']);
    expect(sections.find((s) => s.id === 'work')?.todos.map((t) => t.id)).toEqual(['b']);
    expect(sections.some((s) => s.kind === 'inbox')).toBe(false);
  });

  it('leaves Priority out of a list that has no groups and nothing urgent', () => {
    expect(buildSections([todo('a', null)], [], 'active').map((s) => s.id)).toEqual([INBOX_SECTION]);
    expect(buildSections([todo('a', null, { priority: true })], [], 'active').map((s) => s.id)).toEqual([
      PRIORITY_SECTION,
    ]);
  });

  it('shows only groups with completed items in the done view, newest first, without Priority', () => {
    const todos = [
      todo('a', 'work', { done: true, completedAt: 10, priority: true }),
      todo('b', 'work', { done: true, completedAt: 20 }),
      todo('c', 'home'),
    ];
    const sections = buildSections(todos, categories, 'done');
    expect(sections.map((s) => s.id)).toEqual(['work']);
    expect(ids(sections[0].todos)).toEqual(['b', 'a']);
  });

  it('treats todos of a deleted category as Inbox items', () => {
    const sections = buildSections([todo('a', 'gone')], categories, 'active');
    expect(sections[1]).toMatchObject({ id: INBOX_SECTION, category: null });
    expect(ids(sections[1].todos)).toEqual(['a']);
  });
});

describe('moveTodo', () => {
  const todos = [todo('a', 'work'), todo('b', 'work'), todo('c', 'home'), todo('d', 'home')];

  it('reorders within a group', () => {
    expect(ids(moveTodo(todos, 'b', 'work', 'a'))).toEqual(['b', 'a', 'c', 'd']);
  });

  it('moves across groups before a specific todo and pins it', () => {
    const next = moveTodo(todos, 'a', 'home', 'd');
    expect(ids(next)).toEqual(['b', 'c', 'a', 'd']);
    expect(next.find((t) => t.id === 'a')).toMatchObject({ categoryId: 'home', pinned: true });
  });

  it('appends to the end of the target group when there is no anchor', () => {
    expect(ids(moveTodo(todos, 'd', 'work', null))).toEqual(['a', 'b', 'd', 'c']);
  });

  it('appends to the list when the target group is empty', () => {
    const next = moveTodo(todos, 'a', 'errands', null);
    expect(ids(next)).toEqual(['b', 'c', 'd', 'a']);
    expect(next[3].categoryId).toBe('errands');
  });

  it('unfiles a todo dropped on the Inbox', () => {
    const next = moveTodo(todos, 'a', INBOX_SECTION, null);
    expect(next.find((t) => t.id === 'a')).toMatchObject({ categoryId: null, pinned: true });
  });

  it('flags a todo dropped on Priority and keeps its group', () => {
    const next = moveTodo(todos, 'c', PRIORITY_SECTION, null);
    expect(next.find((t) => t.id === 'c')).toMatchObject({
      categoryId: 'home',
      priority: true,
      pinned: false,
    });
  });

  it('orders Priority by where the todo was dropped', () => {
    const urgent = [
      todo('a', 'work', { priority: true }),
      todo('b', 'home'),
      todo('c', null, { priority: true }),
    ];
    expect(ids(moveTodo(urgent, 'b', PRIORITY_SECTION, 'a'))).toEqual(['b', 'a', 'c']);
    expect(ids(moveTodo(urgent, 'b', PRIORITY_SECTION, null))).toEqual(['a', 'c', 'b']);
  });

  it('takes a todo out of Priority when it is dropped on a group', () => {
    const urgent = [todo('a', 'work', { priority: true }), todo('b', 'home')];
    const next = moveTodo(urgent, 'a', 'home', null);
    expect(next.find((t) => t.id === 'a')).toMatchObject({ categoryId: 'home', priority: false });
    expect(ids(next)).toEqual(['b', 'a']);
  });

  it('ignores unknown ids', () => {
    expect(moveTodo(todos, 'zzz', 'work', null)).toBe(todos);
  });
});

describe('fileTodo', () => {
  it('files by hand without touching priority', () => {
    const todos = [todo('a', null, { priority: true, raw: true }), todo('b', 'work')];
    const next = fileTodo(todos, 'a', 'work');
    expect(ids(next)).toEqual(['b', 'a']);
    expect(next[1]).toMatchObject({ categoryId: 'work', priority: true, pinned: true, raw: false });
  });

  it('does nothing when the todo is already there', () => {
    const todos = [todo('a', 'work')];
    expect(fileTodo(todos, 'a', 'work')).toBe(todos);
  });
});

describe('applyOrganizeResult', () => {
  const filed = (...items: [string, string, boolean?][]): OrganizeResult => ({
    captured: [],
    filed: items.map(([todoId, categoryName, priority = false]) => ({ todoId, categoryName, priority })),
  });
  const captured = (
    entryId: string,
    ...items: [string, string, boolean?][]
  ): OrganizeResult['captured'][number] => ({
    entryId,
    todos: items.map(([text, categoryName, priority = false]) => ({ text, categoryName, priority })),
  });

  it('reuses categories case-insensitively and creates missing ones', () => {
    const todos = [todo('a', null), todo('b', null)];
    const result = applyOrganizeResult(
      todos,
      [category('work', 'Work')],
      filed(['a', ' work '], ['b', 'Errands']),
      { createId },
    );
    expect(result.created.map((c) => c.name)).toEqual(['Errands']);
    expect(result.todos[0].categoryId).toBe('work');
    expect(result.todos[1].categoryId).toBe(result.created[0].id);
    expect(result).toMatchObject({ added: 0, placed: 2, unfiledIds: [] });
  });

  it('never overrides a todo the user filed by hand unless forced', () => {
    const todos = [todo('a', null, { pinned: true }), todo('b', 'home')];
    const categories = [category('work', 'Work'), category('home', 'Home')];
    const result = filed(['a', 'Work'], ['b', 'Work']);
    expect(applyOrganizeResult(todos, categories, result, { createId }).todos).toBe(todos);
    const forced = applyOrganizeResult(todos, categories, result, { createId, force: true });
    expect(forced.todos.map((t) => t.categoryId)).toEqual(['work', 'work']);
  });

  it('gives each new category a distinct color', () => {
    const result = applyOrganizeResult(
      [todo('a', null), todo('b', null), todo('c', null)],
      [],
      filed(['a', 'Work'], ['b', 'Home'], ['c', 'Health']),
      { createId },
    );
    expect(new Set(result.categories.map((c) => c.color)).size).toBe(3);
  });

  it('skips unknown todos and reports blank names as unfiled', () => {
    const todos = [todo('a', null)];
    const result = applyOrganizeResult(todos, [], filed(['nope', 'Work'], ['a', '   ']), { createId });
    expect(result).toEqual({ todos, categories: [], created: [], added: 0, placed: 0, unfiledIds: ['a'] });
  });

  it('does not name new groups while the list is too short for a pattern', () => {
    const todos = [todo('a', null), todo('b', null)];
    const categories = [category('work', 'Work')];
    const result = applyOrganizeResult(todos, categories, filed(['a', 'Errands'], ['b', 'Work']), {
      createId,
      allowCreate: false,
    });
    expect(result.created).toEqual([]);
    expect(result.categories).toBe(categories);
    expect(result.todos.map((t) => t.categoryId)).toEqual([null, 'work']);
    expect(result.unfiledIds).toEqual(['a']);
  });

  it('promotes a todo to Priority but never demotes one', () => {
    const todos = [todo('a', 'work'), todo('b', 'work', { priority: true })];
    const result = applyOrganizeResult(
      todos,
      [category('work', 'Work')],
      filed(['a', 'Work', true], ['b', 'Work', false]),
      { createId, force: true },
    );
    expect(result.todos.map((t) => t.priority)).toEqual([true, true]);
    expect(result.placed).toBe(0);
  });

  it('replaces a raw capture in place with the todos it held', () => {
    const todos = [
      todo('x', 'work'),
      todo('cap', null, { raw: true, text: 'work: slides, also call mum today' }),
      todo('y', null),
    ];
    const result = applyOrganizeResult(
      todos,
      [category('work', 'Work')],
      {
        captured: [captured('cap', ['Prepare slides', 'Work'], ['Call mum today', 'People', true])],
        filed: [],
      },
      { createId, now: 99 },
    );
    expect(result.todos.map((t) => t.text)).toEqual(['todo x', 'Prepare slides', 'Call mum today', 'todo y']);
    const [, first, second] = result.todos;
    // The first todo carries the capture's row on. The rest are new rows.
    expect(first).toMatchObject({ id: 'cap', categoryId: 'work', raw: false, priority: false });
    expect(second).toMatchObject({ categoryId: result.created[0].id, priority: true, createdAt: 99 });
    expect(second.id).not.toBe('cap');
    expect(result).toMatchObject({ added: 2, placed: 2, unfiledIds: [] });
  });

  it("keeps a note on the todo that takes the capture's place", () => {
    const todos = [todo('cap', null, { raw: true, text: 'slides and call mum', notes: 'Deck is in Drive' })];
    const result = applyOrganizeResult(
      todos,
      [category('work', 'Work')],
      { captured: [captured('cap', ['Prepare slides', 'Work'], ['Call mum', 'Work'])], filed: [] },
      { createId, now: 99 },
    );
    expect(result.todos.map((t) => t.notes)).toEqual(['Deck is in Drive', undefined]);
  });

  it('tidies a capture even when it cannot be filed yet', () => {
    const todos = [todo('cap', null, { raw: true, text: 'um buy oat milk' })];
    const result = applyOrganizeResult(
      todos,
      [],
      { captured: [captured('cap', ['Buy oat milk', 'Errands'])], filed: [] },
      { createId, allowCreate: false },
    );
    expect(result.todos).toEqual([
      expect.objectContaining({ id: 'cap', text: 'Buy oat milk', categoryId: null, raw: false }),
    ]);
    expect(result).toMatchObject({ added: 1, placed: 0, unfiledIds: ['cap'], created: [] });
  });

  it('keeps what was typed when nothing usable comes back', () => {
    const todos = [todo('cap', null, { raw: true, text: 'hmm' })];
    const result = applyOrganizeResult(
      todos,
      [],
      { captured: [captured('cap', ['   ', 'Work'])], filed: [] },
      { createId },
    );
    expect(result.todos).toEqual([{ ...todos[0], raw: false }]);
  });

  it('leaves a capture alone once the user has edited, filed or finished it', () => {
    const todos = [
      todo('edited', null, { raw: true, text: 'new wording' }),
      todo('settled', null, { raw: false }),
      todo('done', null, { raw: true, done: true }),
    ];
    const result = applyOrganizeResult(
      todos,
      [],
      {
        captured: [
          captured('edited', ['Old wording', 'Work']),
          captured('settled', ['Reworded', 'Work']),
          captured('done', ['Reworded', 'Work']),
        ],
        filed: [],
      },
      { createId, sentText: { edited: 'old wording' } },
    );
    expect(result.todos).toBe(todos);
    expect(result.created).toEqual([]);
  });

  it('drops repeats and caps how many todos one capture can become', () => {
    const many = Array.from({ length: MAX_TODOS_PER_CAPTURE + 5 }, (_, i): [string, string] => [
      `Task ${i}`,
      '',
    ]);
    const result = applyOrganizeResult(
      [todo('cap', null, { raw: true })],
      [],
      { captured: [captured('cap', ['Buy milk', ''], ['buy milk', ''], ...many)], filed: [] },
      { createId },
    );
    expect(result.todos).toHaveLength(MAX_TODOS_PER_CAPTURE);
    expect(result.todos.filter((t) => t.text.toLowerCase() === 'buy milk')).toHaveLength(1);
  });

  it('keeps a capture in Priority when the user had already put it there', () => {
    const result = applyOrganizeResult(
      [todo('cap', null, { raw: true, priority: true })],
      [],
      { captured: [captured('cap', ['Send the invoice', '', false])], filed: [] },
      { createId },
    );
    expect(result.todos[0].priority).toBe(true);
  });
});

describe('notes', () => {
  it('keeps line breaks and paragraphs but trims the edges', () => {
    expect(cleanNotes('  Gate code 4412  \r\nRing twice\n\n\n\nAsk for Sam \n ')).toBe(
      'Gate code 4412\nRing twice\n\nAsk for Sam',
    );
  });

  it('caps a note at the length limit', () => {
    expect(cleanNotes('x'.repeat(MAX_NOTES_LENGTH + 50))).toHaveLength(MAX_NOTES_LENGTH);
  });

  it('sets a note, and removes it when nothing is left', () => {
    const plain = todo('a', null);
    const noted = withNotes(plain, ' Bring the receipt ');
    expect(noted.notes).toBe('Bring the receipt');
    expect(withNotes(noted, '   \n ')).not.toHaveProperty('notes', expect.anything());
    expect(JSON.parse(JSON.stringify(withNotes(noted, '')))).not.toHaveProperty('notes');
  });

  it('returns the same todo when the note is unchanged', () => {
    const noted = todo('a', null, { notes: 'Bring the receipt' });
    expect(withNotes(noted, 'Bring the receipt  ')).toBe(noted);
    const plain = todo('b', null);
    expect(withNotes(plain, '  ')).toBe(plain);
  });
});

describe('helpers', () => {
  it('nextCategoryColor prefers the least used color', () => {
    expect(nextCategoryColor([category('a', 'A', { color: 'violet' })])).toBe('blue');
  });

  it('pendingForAi excludes done, pinned and filed todos', () => {
    const todos = [
      todo('a', null),
      todo('b', null, { pinned: true }),
      todo('c', null, { done: true }),
      todo('d', 'work'),
      todo('e', 'deleted'),
      todo('f', null, { raw: true }),
    ];
    expect(ids(pendingForAi(todos, [category('work', 'Work')]))).toEqual(['a', 'e', 'f']);
  });
});

describe('migrateState', () => {
  it('brings a version 1 list up to date without losing anything', () => {
    const { priority: _priority, ...old } = todo('a', 'work');
    const work = category('work', 'Work');
    const migrated = migrateState({
      todos: [old],
      categories: [work],
      settings: { organizeMode: 'ai', aiProvider: 'openai', lastCategoryId: 'work' },
    });
    expect(migrated.todos).toEqual([{ ...old, priority: false }]);
    expect(migrated.categories).toEqual([work]);
    expect(migrated.settings).toEqual({
      organizeMode: 'ai',
      aiProvider: 'openai',
      lastCategoryId: 'work',
      aiModels: {},
    });
  });

  it('survives an empty or missing saved state', () => {
    expect(migrateState(undefined)).toMatchObject({ todos: [], categories: [] });
    expect(migrateState({}).settings.organizeMode).toBe('unset');
  });
});
