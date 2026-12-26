import { useAiStore } from '../../store/aiStore';
import { useTodoStore } from '../../store/todoStore';
import type { Todo } from '../../store/types';
import { selectTargets } from '../organizer';
import { buildUserMessage } from '../prompt';

const todo = (id: string, patch: Partial<Todo> = {}): Todo => ({
  id,
  text: `todo ${id}`,
  categoryId: null,
  done: false,
  createdAt: 1,
  completedAt: null,
  pinned: false,
  priority: false,
  ...patch,
});
const work = { id: 'work', name: 'Work', color: 'violet' as const, createdAt: 1 };
const ids = (todos: Todo[]) => todos.map((t) => t.id);

function setList(todos: Todo[], categories = [work], organizeMode: 'ai' | 'manual' | 'unset' = 'ai') {
  useTodoStore.setState((s) => ({ todos, categories, settings: { ...s.settings, organizeMode } }));
}

beforeEach(() => {
  useTodoStore.getState().resetAll();
  useAiStore.setState({ failedIds: [] });
});

describe('selectTargets', () => {
  it('sends nothing while AI is off', () => {
    setList([todo('a', { raw: true }), todo('b')], [work], 'manual');
    expect(selectTargets()).toEqual({ entries: [], todos: [], allowCreate: false });
    expect(selectTargets({ everything: true })).toEqual({ entries: [], todos: [], allowCreate: false });
  });

  it('splits what is pending into captures to tidy and todos to file', () => {
    setList([
      todo('cap', { raw: true }),
      todo('loose'),
      todo('filed', { categoryId: 'work' }),
      todo('mine', { pinned: true }),
      todo('finished', { raw: true, done: true }),
    ]);
    const targets = selectTargets();
    expect(ids(targets.entries)).toEqual(['cap']);
    expect(ids(targets.todos)).toEqual(['loose']);
    expect(targets.allowCreate).toBe(true);
  });

  it('tidies captures straight away but waits for a pattern before filing', () => {
    setList([todo('cap', { raw: true }), todo('loose')], []);
    expect(selectTargets()).toMatchObject({ allowCreate: false, todos: [] });
    expect(ids(selectTargets().entries)).toEqual(['cap']);

    setList(
      ['a', 'b', 'c', 'd', 'e'].map((id) => todo(id)),
      [],
    );
    expect(ids(selectTargets().todos)).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(selectTargets().allowCreate).toBe(true);
  });

  it('does not resend what already failed', () => {
    setList([todo('cap', { raw: true }), todo('loose')]);
    useAiStore.setState({ failedIds: ['cap', 'loose'] });
    expect(selectTargets()).toMatchObject({ entries: [], todos: [] });
  });

  it('takes exactly the picked todos, filed and pinned ones included', () => {
    setList([
      todo('cap', { raw: true }),
      todo('filed', { categoryId: 'work' }),
      todo('mine', { pinned: true }),
      todo('other'),
      todo('finished', { done: true }),
    ]);
    const targets = selectTargets({ ids: ['cap', 'filed', 'mine', 'finished', 'gone'] });
    expect(ids(targets.entries)).toEqual(['cap']);
    expect(ids(targets.todos)).toEqual(['filed', 'mine']);
    expect(targets.allowCreate).toBe(true);
  });

  it('takes every open todo when asked to sort everything again', () => {
    setList([todo('a', { categoryId: 'work' }), todo('b', { pinned: true }), todo('c', { done: true })]);
    expect(ids(selectTargets({ everything: true }).todos)).toEqual(['a', 'b']);
  });
});

describe('choosing to sort by hand', () => {
  it('settles raw captures as written', () => {
    setList([todo('cap', { raw: true })]);
    useTodoStore.getState().setOrganizeMode('manual');
    expect(useTodoStore.getState().todos[0].raw).toBe(false);
    useTodoStore.getState().setOrganizeMode('ai');
    expect(selectTargets().entries).toEqual([]);
  });
});

describe('notes', () => {
  it('are saved without settling a capture, and never offered to AI', () => {
    setList([todo('cap', { raw: true, text: 'call the bank' })]);
    useTodoStore.getState().setTodoNotes('cap', ' Account ends 4412 ');
    expect(useTodoStore.getState().todos[0]).toMatchObject({ notes: 'Account ends 4412', raw: true });
    const { entries, todos } = selectTargets();
    expect(entries).toHaveLength(1);
    const sent = buildUserMessage({
      entries,
      todos,
      categories: [],
      allowNewCategories: true,
      today: 'Friday, 25 December 2026',
    });
    expect(sent).toContain('call the bank');
    expect(sent).not.toContain('4412');
  });
});
