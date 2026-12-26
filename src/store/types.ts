import type { CategoryColor } from '../theme/colors';

export interface Category {
  id: string;
  name: string;
  color: CategoryColor;
  createdAt: number;
}

export interface Todo {
  id: string;
  text: string;
  /** `null` means the Inbox: not yet filed anywhere. */
  categoryId: string | null;
  done: boolean;
  createdAt: number;
  completedAt: number | null;
  /** Set once the user files a todo by hand, so AI never overrides that choice. */
  pinned: boolean;
  /** Shown in the Priority section while open. The todo keeps its group. */
  priority: boolean;
  /**
   * Captured while AI is on and still exactly as typed or dictated. AI turns it
   * into one or more clean todos. Without AI it simply stays as it is.
   */
  raw?: boolean;
  /** Free-form detail the user added. Stays on the device: it is never sent to AI. */
  notes?: string;
}

export type OrganizeMode = 'unset' | 'ai' | 'manual';
export type AiProvider = 'anthropic' | 'openai';
export type BoardView = 'active' | 'done';

/** A model the user picked from their provider's list. */
export interface AiModel {
  id: string;
  name: string;
  /** Whether the model accepts an effort level. Unknown models get none. */
  supportsEffort?: boolean;
}

export interface Settings {
  organizeMode: OrganizeMode;
  aiProvider: AiProvider;
  /** Category preselected in the composer when filing by hand. */
  lastCategoryId: string | null;
  /** The model picked for each provider. A missing entry means the app's default. */
  aiModels: Partial<Record<AiProvider, AiModel>>;
}

/** Where AI wants an existing todo to go. */
export interface Assignment {
  todoId: string;
  /** Empty when the todo should stay unfiled. */
  categoryName: string;
  priority: boolean;
}

/** A clean todo AI made from a raw capture. */
export interface CapturedTodo {
  text: string;
  /** Empty when the todo should stay unfiled. */
  categoryName: string;
  priority: boolean;
}

export interface OrganizeResult {
  /** For each raw capture, the todos it turned into. */
  captured: { entryId: string; todos: CapturedTodo[] }[];
  filed: Assignment[];
}
