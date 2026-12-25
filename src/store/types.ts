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
}

export type OrganizeMode = 'unset' | 'ai' | 'manual';
export type AiProvider = 'anthropic' | 'openai';
export type BoardView = 'active' | 'done';

export interface Settings {
  organizeMode: OrganizeMode;
  aiProvider: AiProvider;
  /** Category preselected in the composer when filing by hand. */
  lastCategoryId: string | null;
}

export interface Assignment {
  todoId: string;
  categoryName: string;
}
