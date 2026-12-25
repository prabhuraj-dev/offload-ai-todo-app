import type { Section } from '../../store/logic';
import type { Todo } from '../../store/types';

export const HEADER_HEIGHT = 40;
export const ROW_HEIGHT = 56;
export const ROW_GAP = 8;
export const SECTION_GAP = 14;

export type BoardRow =
  | { key: string; kind: 'header'; section: Section }
  | { key: string; kind: 'todo'; todo: Todo; section: Section };

const HEADER_PREFIX = 'h:';
const TODO_PREFIX = 't:';
export const INBOX_KEY = '@inbox';

export const headerKey = (categoryId: string | null) => `${HEADER_PREFIX}${categoryId ?? INBOX_KEY}`;
export const todoKey = (id: string) => `${TODO_PREFIX}${id}`;

export function isHeaderKey(key: string): boolean {
  'worklet';
  return key.charCodeAt(0) === 104; // 'h'
}

/** Flattens grouped sections into the single ordered list the board lays out. */
export function buildRows(sections: Section[]): BoardRow[] {
  const rows: BoardRow[] = [];
  for (const section of sections) {
    rows.push({ key: headerKey(section.categoryId), kind: 'header', section });
    for (const todo of section.todos) rows.push({ key: todoKey(todo.id), kind: 'todo', todo, section });
  }
  return rows;
}

/** The vertical space a row occupies, including the gap that leads into it. */
export function slotSize(key: string, index: number): number {
  'worklet';
  if (isHeaderKey(key)) return (index > 0 ? SECTION_GAP : 0) + HEADER_HEIGHT;
  return ROW_HEIGHT + ROW_GAP;
}

/** Top offset of every row for a given order. Runs on both threads. */
export function computeOffsets(keys: string[]): { offsets: Record<string, number>; total: number } {
  'worklet';
  const offsets: Record<string, number> = {};
  let y = 0;
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if (isHeaderKey(key)) {
      if (i > 0) y += SECTION_GAP;
      offsets[key] = y;
      y += HEADER_HEIGHT;
    } else {
      offsets[key] = y;
      y += ROW_HEIGHT + ROW_GAP;
    }
  }
  return { offsets, total: y };
}

/**
 * Where a dragged row belongs, given the vertical center of the row under the
 * finger. Returns the index it should move to in `keys`.
 *
 * The row takes the place of whichever slot its center is over. Crossing a
 * header moves it into the neighbouring group. It can never go above the first
 * header, because every todo must sit under one.
 */
export function resolveDropIndex(keys: string[], dragKey: string, center: number): number {
  'worklet';
  const from = keys.indexOf(dragKey);
  if (from === -1) return -1;
  let target = keys.length - 1;
  let y = 0;
  for (let i = 0; i < keys.length; i++) {
    const size = slotSize(keys[i], i);
    if (center < y + size) {
      target = i;
      break;
    }
    y += size;
  }
  return Math.max(1, target);
}

export function moveKey(keys: string[], from: number, to: number): string[] {
  'worklet';
  const next = keys.slice();
  const [key] = next.splice(from, 1);
  next.splice(to, 0, key);
  return next;
}

/** Translates a final row order back into a store move for one todo. */
export function describeDrop(
  keys: string[],
  dragKey: string,
): { todoId: string; categoryId: string | null; beforeId: string | null } | null {
  const index = keys.indexOf(dragKey);
  if (index < 1) return null;
  let categoryId: string | null = null;
  for (let i = index - 1; i >= 0; i--) {
    if (isHeaderKey(keys[i])) {
      const raw = keys[i].slice(HEADER_PREFIX.length);
      categoryId = raw === INBOX_KEY ? null : raw;
      break;
    }
  }
  const next = keys[index + 1];
  const beforeId = next && !isHeaderKey(next) ? next.slice(TODO_PREFIX.length) : null;
  return { todoId: dragKey.slice(TODO_PREFIX.length), categoryId, beforeId };
}
