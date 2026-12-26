import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { createId } from '../lib/id';
import type { CategoryColor } from '../theme/colors';
import {
  type ApplyOrganizeOptions,
  type ApplyOrganizeOutcome,
  applyOrganizeResult,
  cleanCategoryName,
  cleanTodoText,
  fileTodo,
  findCategoryByName,
  MAX_CAPTURE_LENGTH,
  moveTodo,
  nextCategoryColor,
  withNotes,
} from './logic';
import type { AiModel, AiProvider, Category, OrganizeMode, OrganizeResult, Settings, Todo } from './types';

interface AddTodoOptions {
  categoryId?: string | null;
  priority?: boolean;
  /** Exactly as typed or dictated, for AI to turn into clean todos. */
  raw?: boolean;
}

interface TodoState {
  todos: Todo[];
  categories: Category[];
  settings: Settings;

  addTodo: (text: string, options?: AddTodoOptions) => string | null;
  updateTodoText: (id: string, text: string) => void;
  setTodoCategory: (id: string, categoryId: string | null) => void;
  setTodoPriority: (id: string, priority: boolean) => void;
  /** Saves a todo's note. An empty note removes it. */
  setTodoNotes: (id: string, notes: string) => void;
  toggleDone: (id: string) => void;
  deleteTodo: (id: string) => void;
  /** Moves a todo into a board section, before `beforeId` or at its end. */
  moveTodo: (id: string, sectionId: string, beforeId: string | null) => void;
  clearCompleted: () => void;

  addCategory: (name: string, color?: CategoryColor) => string | null;
  updateCategory: (id: string, patch: { name?: string; color?: CategoryColor }) => void;
  deleteCategory: (id: string) => void;

  applyOrganizeResult: (
    result: OrganizeResult,
    options?: Omit<ApplyOrganizeOptions, 'createId'>,
  ) => ApplyOrganizeOutcome;
  setOrganizeMode: (mode: OrganizeMode) => void;
  setAiProvider: (provider: AiProvider) => void;
  /** Picks a model for a provider. `null` goes back to the app's default. */
  setAiModel: (provider: AiProvider, model: AiModel | null) => void;
  setLastCategory: (id: string | null) => void;
  resetAll: () => void;
}

const initialSettings: Settings = {
  organizeMode: 'unset',
  aiProvider: 'anthropic',
  lastCategoryId: null,
  aiModels: {},
};

type PersistedState = Pick<TodoState, 'todos' | 'categories' | 'settings'>;

/** Brings a list saved by an older version of the app up to the current shape. */
export function migrateState(persisted: unknown): PersistedState {
  const state = (persisted ?? {}) as Partial<PersistedState>;
  return {
    // Version 1 had no Priority section.
    todos: (state.todos ?? []).map((todo) => ({ ...todo, priority: todo.priority ?? false })),
    categories: state.categories ?? [],
    // Version 1 always used the built-in model.
    settings: { ...initialSettings, ...state.settings },
  };
}

export const useTodoStore = create<TodoState>()(
  persist(
    (set, get) => ({
      todos: [],
      categories: [],
      settings: initialSettings,

      addTodo: (rawText, options = {}) => {
        const raw = options.raw ?? false;
        // A raw capture is kept word for word, so nothing is lost if AI never gets to it.
        const text = raw ? rawText.trim().slice(0, MAX_CAPTURE_LENGTH).trim() : cleanTodoText(rawText);
        if (!text) return null;
        const { categories } = get();
        const categoryId = options.categoryId ?? null;
        const filed = categoryId !== null && categories.some((c) => c.id === categoryId) ? categoryId : null;
        const todo: Todo = {
          id: createId(),
          text,
          categoryId: filed,
          done: false,
          createdAt: Date.now(),
          completedAt: null,
          // Picking a category by hand is a decision AI should not second-guess.
          pinned: filed !== null,
          priority: options.priority ?? false,
          raw: raw && filed === null,
        };
        set((s) => ({ todos: [...s.todos, todo] }));
        return todo.id;
      },

      updateTodoText: (id, rawText) => {
        // A capture that was never tidied may be longer than an ordinary todo. Editing must not cut it.
        const text = cleanTodoText(rawText, MAX_CAPTURE_LENGTH);
        if (!text) return;
        set((s) => ({
          todos: s.todos.map((t) =>
            // Wording the user settled by hand is no longer a raw capture.
            t.id === id && t.text !== text ? { ...t, text, raw: false } : t,
          ),
        }));
      },

      setTodoCategory: (id, categoryId) => set((s) => ({ todos: fileTodo(s.todos, id, categoryId) })),

      setTodoPriority: (id, priority) =>
        set((s) => ({
          todos: s.todos.map((t) => (t.id === id && t.priority !== priority ? { ...t, priority } : t)),
        })),

      setTodoNotes: (id, notes) =>
        set((s) => ({ todos: s.todos.map((t) => (t.id === id ? withNotes(t, notes) : t)) })),

      toggleDone: (id) =>
        set((s) => ({
          todos: s.todos.map((t) =>
            t.id === id ? { ...t, done: !t.done, completedAt: t.done ? null : Date.now() } : t,
          ),
        })),

      deleteTodo: (id) => set((s) => ({ todos: s.todos.filter((t) => t.id !== id) })),

      moveTodo: (id, sectionId, beforeId) =>
        set((s) => ({ todos: moveTodo(s.todos, id, sectionId, beforeId) })),

      clearCompleted: () => set((s) => ({ todos: s.todos.filter((t) => !t.done) })),

      addCategory: (rawName, color) => {
        const name = cleanCategoryName(rawName);
        if (!name) return null;
        const { categories } = get();
        const existing = findCategoryByName(categories, name);
        if (existing) return existing.id;
        const category: Category = {
          id: createId(),
          name,
          color: color ?? nextCategoryColor(categories),
          createdAt: Date.now(),
        };
        set({ categories: [...categories, category] });
        return category.id;
      },

      updateCategory: (id, patch) =>
        set((s) => {
          const name = patch.name === undefined ? undefined : cleanCategoryName(patch.name);
          const clash = name ? findCategoryByName(s.categories, name) : undefined;
          return {
            categories: s.categories.map((c) =>
              c.id === id
                ? {
                    ...c,
                    name: name && (!clash || clash.id === id) ? name : c.name,
                    color: patch.color ?? c.color,
                  }
                : c,
            ),
          };
        }),

      deleteCategory: (id) =>
        set((s) => ({
          categories: s.categories.filter((c) => c.id !== id),
          // Pin the orphans: the user just removed this group on purpose, so AI
          // should not immediately recreate it around the same items.
          todos: s.todos.map((t) => (t.categoryId === id ? { ...t, categoryId: null, pinned: true } : t)),
          settings: s.settings.lastCategoryId === id ? { ...s.settings, lastCategoryId: null } : s.settings,
        })),

      applyOrganizeResult: (result, options) => {
        const { todos, categories } = get();
        const outcome = applyOrganizeResult(todos, categories, result, { ...options, createId });
        if (outcome.todos !== todos || outcome.categories !== categories) {
          set({ todos: outcome.todos, categories: outcome.categories });
        }
        return outcome;
      },

      setOrganizeMode: (organizeMode) =>
        set((s) => ({
          settings: { ...s.settings, organizeMode },
          // Sorting by hand settles every todo as written: AI will not reword it later.
          todos:
            organizeMode === 'manual' && s.todos.some((t) => t.raw)
              ? s.todos.map((t) => (t.raw ? { ...t, raw: false } : t))
              : s.todos,
        })),
      setAiProvider: (aiProvider) => set((s) => ({ settings: { ...s.settings, aiProvider } })),
      setAiModel: (provider, model) =>
        set((s) => {
          const aiModels = { ...s.settings.aiModels };
          if (model) aiModels[provider] = model;
          else delete aiModels[provider];
          return { settings: { ...s.settings, aiModels } };
        }),
      setLastCategory: (lastCategoryId) => set((s) => ({ settings: { ...s.settings, lastCategoryId } })),
      resetAll: () => set({ todos: [], categories: [], settings: initialSettings }),
    }),
    {
      name: 'offload.store.v1',
      version: 2,
      migrate: (persisted) => migrateState(persisted),
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ todos, categories, settings }) => ({ todos, categories, settings }),
    },
  ),
);
