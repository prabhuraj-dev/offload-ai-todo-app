import { useAiStore } from '../store/aiStore';
import { countOpen, MIN_ITEMS_FOR_PATTERN, pendingForAi } from '../store/logic';
import { getApiKey } from '../store/secureKey';
import { useTodoStore } from '../store/todoStore';
import type { Todo } from '../store/types';
import { buildCategoryContext, categorize } from './index';
import { AiError } from './types';

let inFlight = false;

export type OrganizeOutcome = 'skipped' | 'sorted' | 'failed';

/** Which todos a run would send right now. Empty means there is nothing to do yet. */
export function selectTargets(everything: boolean): Todo[] {
  const { todos, categories, settings } = useTodoStore.getState();
  if (settings.organizeMode !== 'ai') return [];
  if (everything) return todos.filter((t) => !t.done);
  // With no categories yet, wait until there is enough on the list to see a
  // pattern. Naming groups from two or three todos produces groups nobody wants.
  if (categories.length === 0 && countOpen(todos) < MIN_ITEMS_FOR_PATTERN) return [];
  const failed = new Set(useAiStore.getState().failedIds);
  return pendingForAi(todos, categories).filter((t) => !failed.has(t.id));
}

/**
 * Files unfiled todos with the configured provider. Safe to call at any time:
 * it does nothing when AI is off, no key is stored, or a run is in progress.
 * `everything` refiles every open todo, including ones the user moved by hand.
 */
export async function organize(options: { everything?: boolean } = {}): Promise<OrganizeOutcome> {
  if (inFlight) return 'skipped';
  const everything = options.everything ?? false;
  const targets = selectTargets(everything);
  if (targets.length === 0) return 'skipped';

  const provider = useTodoStore.getState().settings.aiProvider;
  inFlight = true;
  const targetIds = targets.map((t) => t.id);
  try {
    const apiKey = await getApiKey(provider);
    if (!apiKey) return 'skipped';
    useAiStore.setState({ status: 'working', error: null, sortingIds: targetIds });

    const { todos, categories } = useTodoStore.getState();
    const assignments = await categorize({
      provider,
      apiKey,
      todos: targets.map(({ id, text }) => ({ id, text })),
      categories: buildCategoryContext(categories, todos, new Set(targetIds)),
    });
    const created = useTodoStore.getState().applyAssignments(assignments, { force: everything });

    // Anything the model skipped stays in the Inbox. Remember it so the next
    // automatic pass does not send the same todo forever.
    const assigned = new Set(assignments.map((a) => a.todoId));
    const skipped = targetIds.filter((id) => !assigned.has(id));
    useAiStore.setState((s) => ({
      status: 'idle',
      sortingIds: [],
      lastResult: { sorted: assigned.size, created: created.map((c) => c.name), at: Date.now() },
      failedIds: skipped.length ? [...new Set([...s.failedIds, ...skipped])] : s.failedIds,
    }));
    return 'sorted';
  } catch (error) {
    const aiError = error instanceof AiError ? error : new AiError('unknown', 'Sorting failed. Try again.');
    useAiStore.setState((s) => ({
      status: 'error',
      error: { code: aiError.code, message: aiError.message },
      sortingIds: [],
      failedIds: [...new Set([...s.failedIds, ...targetIds])],
    }));
    return 'failed';
  } finally {
    inFlight = false;
  }
}

export function retryOrganize(): Promise<OrganizeOutcome> {
  useAiStore.getState().clearFailures();
  return organize();
}
