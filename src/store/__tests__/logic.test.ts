import { applyAssignments, buildSections, moveTodo, nextCategoryColor, pendingForAi } from '../logic';
import type { Category, Todo } from '../types';

let seq = 0;
const todo = (id: string, categoryId: string | null, patch: Partial<Todo> = {}): Todo => ({
  id,
  text: `todo ${id}`,
  categoryId,
  done: false,
  createdAt: ++seq,
  completedAt: null,
  pinned: false,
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

describe('buildSections', () => {
  const categories = [category('work', 'Work'), category('home', 'Home')];

  it('puts the Inbox first and keeps empty categories as drop targets', () => {
    const sections = buildSections([todo('a', null), todo('b', 'home')], categories, 'active');
    expect(sections.map((s) => s.categoryId)).toEqual([null, 'work', 'home']);
    expect(sections.map((s) => ids(s.todos))).toEqual([['a'], [], ['b']]);
  });

  it('hides the Inbox when nothing is unfiled', () => {
    const sections = buildSections([todo('a', 'work')], categories, 'active');
    expect(sections.map((s) => s.categoryId)).toEqual(['work', 'home']);
  });

  it('shows only groups with completed items in the done view, newest first', () => {
    const todos = [
      todo('a', 'work', { done: true, completedAt: 10 }),
      todo('b', 'work', { done: true, completedAt: 20 }),
      todo('c', 'home'),
    ];
    const sections = buildSections(todos, categories, 'done');
    expect(sections.map((s) => s.categoryId)).toEqual(['work']);
    expect(ids(sections[0].todos)).toEqual(['b', 'a']);
  });

  it('treats todos of a deleted category as Inbox items', () => {
    const sections = buildSections([todo('a', 'gone')], categories, 'active');
    expect(sections[0]).toMatchObject({ categoryId: null });
    expect(ids(sections[0].todos)).toEqual(['a']);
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

  it('ignores unknown ids', () => {
    expect(moveTodo(todos, 'zzz', 'work', null)).toBe(todos);
  });
});

describe('applyAssignments', () => {
  const createId = () => `new-${++seq}`;

  it('reuses categories case-insensitively and creates missing ones', () => {
    const todos = [todo('a', null), todo('b', null)];
    const result = applyAssignments(
      todos,
      [category('work', 'Work')],
      [
        { todoId: 'a', categoryName: ' work ' },
        { todoId: 'b', categoryName: 'Errands' },
      ],
      { createId },
    );
    expect(result.created.map((c) => c.name)).toEqual(['Errands']);
    expect(result.todos[0].categoryId).toBe('work');
    expect(result.todos[1].categoryId).toBe(result.created[0].id);
  });

  it('never overrides a todo the user filed by hand unless forced', () => {
    const todos = [todo('a', null, { pinned: true }), todo('b', 'home')];
    const categories = [category('work', 'Work'), category('home', 'Home')];
    const assignments = [
      { todoId: 'a', categoryName: 'Work' },
      { todoId: 'b', categoryName: 'Work' },
    ];
    expect(applyAssignments(todos, categories, assignments, { createId }).todos).toBe(todos);
    const forced = applyAssignments(todos, categories, assignments, { createId, force: true });
    expect(forced.todos.map((t) => t.categoryId)).toEqual(['work', 'work']);
  });

  it('gives each new category a distinct color', () => {
    const result = applyAssignments(
      [todo('a', null), todo('b', null), todo('c', null)],
      [],
      [
        { todoId: 'a', categoryName: 'Work' },
        { todoId: 'b', categoryName: 'Home' },
        { todoId: 'c', categoryName: 'Health' },
      ],
      { createId },
    );
    expect(new Set(result.categories.map((c) => c.color)).size).toBe(3);
  });

  it('skips unknown todos and blank names', () => {
    const todos = [todo('a', null)];
    const result = applyAssignments(
      todos,
      [],
      [
        { todoId: 'nope', categoryName: 'Work' },
        { todoId: 'a', categoryName: '   ' },
      ],
      { createId },
    );
    expect(result).toEqual({ todos, categories: [], created: [] });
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
    ];
    expect(ids(pendingForAi(todos, [category('work', 'Work')]))).toEqual(['a', 'e']);
  });
});
