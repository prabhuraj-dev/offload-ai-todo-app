import { useAiStore } from '../store/aiStore';
import { countOpen, MIN_ITEMS_FOR_PATTERN, pendingForAi } from '../store/logic';
import { getApiKey } from '../store/secureKey';
import { useTodoStore } from '../store/todoStore';
import type { Todo } from '../store/types';
import { buildCategoryContext, describeToday, organizeTodos } from './index';
import { AiError } from './types';

export type OrganizeOutcome = 'skipped' | 'sorted' | 'failed';

export interface OrganizeOptions {
  /** Go over every open todo again, including ones the user filed by hand. */
  everything?: boolean;
  /** Go over just these todos again, including ones the user filed by hand. */
  ids?: string[];
}

interface Targets {
  /** Raw captures to turn into clean todos. */
  entries: Todo[];
  /** Existing todos to file. */
  todos: Todo[];
  /** Whether this run may name new groups. */
  allowCreate: boolean;
}

const NOTHING: Targets = { entries: [], todos: [], allowCreate: false };

const isRaw = (todo: Todo) => todo.raw === true && !todo.pinned;

/** What a run would send right now. Two empty lists mean there is nothing to do yet. */
export function selectTargets(options: OrganizeOptions = {}): Targets {
  const { todos, categories, settings } = useTodoStore.getState();
  if (settings.organizeMode !== 'ai') return NOTHING;

  if (options.everything || options.ids) {
    const wanted = options.ids ? new Set(options.ids) : null;
    const pool = todos.filter((t) => !t.done && (!wanted || wanted.has(t.id)));
    // The user asked for these by name, so any group that fits may be created.
    return { entries: pool.filter(isRaw), todos: pool.filter((t) => !isRaw(t)), allowCreate: true };
  }

  // With no categories yet, wait until there is enough on the list to see a
  // pattern. Naming groups from two or three todos produces groups nobody wants.
  const allowCreate = categories.length > 0 || countOpen(todos) >= MIN_ITEMS_FOR_PATTERN;
  const failed = new Set(useAiStore.getState().failedIds);
  const pending = pendingForAi(todos, categories).filter((t) => !failed.has(t.id));
  return {
    // Captures are tidied up straight away, even while they cannot be filed yet.
    entries: pending.filter(isRaw),
    todos: allowCreate ? pending.filter((t) => !isRaw(t)) : [],
    allowCreate,
  };
}

async function run(options: OrganizeOptions): Promise<OrganizeOutcome> {
  const explicit = !!(options.everything || options.ids);
  const { entries, todos: toFile, allowCreate } = selectTargets(options);
  if (entries.length === 0 && toFile.length === 0) return 'skipped';

  const { settings } = useTodoStore.getState();
  const provider = settings.aiProvider;
  const targetIds = [...entries, ...toFile].map((t) => t.id);
  try {
    const apiKey = await getApiKey(provider);
    if (!apiKey) return 'skipped';
    useAiStore.setState({ status: 'working', error: null, sortingIds: targetIds, capturing: entries.length });

    const { todos, categories } = useTodoStore.getState();
    const result = await organizeTodos({
      provider,
      apiKey,
      model: settings.aiModels[provider],
      entries: entries.map(({ id, text }) => ({ id, text })),
      todos: toFile.map(({ id, text }) => ({ id, text })),
      categories: buildCategoryContext(categories, todos, new Set(targetIds)),
      allowNewCategories: allowCreate,
      today: describeToday(),
    });
    const outcome = useTodoStore.getState().applyOrganizeResult(result, {
      force: explicit,
      allowCreate,
      sentText: Object.fromEntries(entries.map((entry) => [entry.id, entry.text])),
    });

    // Remember what the model skipped or left unfiled, so the next automatic
    // pass does not send the same todo forever.
    const captured = new Set(result.captured.map((c) => c.entryId));
    const filed = new Set(result.filed.map((f) => f.todoId));
    const skipped = [
      ...entries.filter((entry) => !captured.has(entry.id)).map((entry) => entry.id),
      ...toFile.filter((todo) => !filed.has(todo.id)).map((todo) => todo.id),
      // While groups cannot be created yet, staying unfiled is the expected result.
      ...(allowCreate ? outcome.unfiledIds : []),
    ];
    useAiStore.setState((s) => ({
      status: 'idle',
      sortingIds: [],
      capturing: 0,
      lastResult: {
        added: outcome.added,
        placed: outcome.placed,
        created: outcome.created.map((c) => c.name),
        requested: explicit,
        at: Date.now(),
      },
      failedIds: skipped.length ? [...new Set([...s.failedIds, ...skipped])] : s.failedIds,
    }));
    return 'sorted';
  } catch (error) {
    const aiError = error instanceof AiError ? error : new AiError('unknown', 'Sorting failed. Try again.');
    useAiStore.setState((s) => ({
      status: 'error',
      error: { code: aiError.code, message: aiError.message },
      sortingIds: [],
      capturing: 0,
      failedIds: [...new Set([...s.failedIds, ...targetIds])],
    }));
    return 'failed';
  }
}

let queue: Promise<unknown> = Promise.resolve();
let waiting = 0;

/**
 * Tidies and files todos with the configured provider. Safe to call at any
 * time: it does nothing when AI is off or no key is stored.
 *
 * Called with no options it picks up raw captures and unfiled todos, and is
 * skipped while another run is going, since that run's result triggers the next
 * pass anyway. A run the user asked for (`everything` or `ids`) waits its turn.
 */
export function organize(options: OrganizeOptions = {}): Promise<OrganizeOutcome> {
  const explicit = !!(options.everything || options.ids);
  if (waiting > 0 && !explicit) return Promise.resolve('skipped');
  waiting++;
  const result = queue.then(() => run(options)).finally(() => waiting--);
  queue = result.catch(() => undefined);
  return result;
}

export function retryOrganize(): Promise<OrganizeOutcome> {
  useAiStore.getState().clearFailures();
  return organize();
}
