import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { createId } from '../lib/id';
import type { CategoryColor } from '../theme/colors';
import {
  applyAssignments,
  cleanCategoryName,
  findCategoryByName,
  MAX_TODO_LENGTH,
  moveTodo,
  nextCategoryColor,
} from './logic';
import type { AiProvider, Assignment, Category, OrganizeMode, Settings, Todo } from './types';

interface TodoState {
  todos: Todo[];
  categories: Category[];
  settings: Settings;

  addTodo: (text: string, categoryId?: string | null) => string | null;
  updateTodoText: (id: string, text: string) => void;
  setTodoCategory: (id: string, categoryId: string | null) => void;
  toggleDone: (id: string) => void;
  deleteTodo: (id: string) => void;
  moveTodo: (id: string, categoryId: string | null, beforeId: string | null) => void;
  clearCompleted: () => void;

  addCategory: (name: string, color?: CategoryColor) => string | null;
  updateCategory: (id: string, patch: { name?: string; color?: CategoryColor }) => void;
  deleteCategory: (id: string) => void;

  applyAssignments: (assignments: Assignment[], options?: { force?: boolean }) => Category[];
  setOrganizeMode: (mode: OrganizeMode) => void;
  setAiProvider: (provider: AiProvider) => void;
  setLastCategory: (id: string | null) => void;
  resetAll: () => void;
}

const initialSettings: Settings = { organizeMode: 'unset', aiProvider: 'anthropic', lastCategoryId: null };

export const useTodoStore = create<TodoState>()(
  persist(
    (set, get) => ({
      todos: [],
      categories: [],
      settings: initialSettings,

      addTodo: (rawText, categoryId = null) => {
        const text = rawText.trim().replace(/\s+/g, ' ').slice(0, MAX_TODO_LENGTH);
        if (!text) return null;
        const { categories } = get();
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
        };
        set((s) => ({ todos: [...s.todos, todo] }));
        return todo.id;
      },

      updateTodoText: (id, rawText) => {
        const text = rawText.trim().replace(/\s+/g, ' ').slice(0, MAX_TODO_LENGTH);
        if (!text) return;
        set((s) => ({ todos: s.todos.map((t) => (t.id === id && t.text !== text ? { ...t, text } : t)) }));
      },

      setTodoCategory: (id, categoryId) =>
        set((s) => {
          const todo = s.todos.find((t) => t.id === id);
          if (!todo || todo.categoryId === categoryId) return s;
          return { todos: moveTodo(s.todos, id, categoryId, null) };
        }),

      toggleDone: (id) =>
        set((s) => ({
          todos: s.todos.map((t) =>
            t.id === id ? { ...t, done: !t.done, completedAt: t.done ? null : Date.now() } : t,
          ),
        })),

      deleteTodo: (id) => set((s) => ({ todos: s.todos.filter((t) => t.id !== id) })),

      moveTodo: (id, categoryId, beforeId) =>
        set((s) => ({ todos: moveTodo(s.todos, id, categoryId, beforeId) })),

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

      applyAssignments: (assignments, options) => {
        const { todos, categories } = get();
        const result = applyAssignments(todos, categories, assignments, { force: options?.force, createId });
        if (result.todos !== todos || result.categories !== categories) {
          set({ todos: result.todos, categories: result.categories });
        }
        return result.created;
      },

      setOrganizeMode: (organizeMode) => set((s) => ({ settings: { ...s.settings, organizeMode } })),
      setAiProvider: (aiProvider) => set((s) => ({ settings: { ...s.settings, aiProvider } })),
      setLastCategory: (lastCategoryId) => set((s) => ({ settings: { ...s.settings, lastCategoryId } })),
      resetAll: () => set({ todos: [], categories: [], settings: initialSettings }),
    }),
    {
      name: 'offload.store.v1',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ todos, categories, settings }) => ({ todos, categories, settings }),
    },
  ),
);
