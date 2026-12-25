import { createContext, type RefObject, useContext } from 'react';
import type { DerivedValue, SharedValue } from 'react-native-reanimated';

export interface BoardContextValue {
  /** Target top offset of every row, recomputed on the UI thread as the order changes. */
  positions: DerivedValue<Record<string, number>>;
  dragKey: SharedValue<string | null>;
  /** Live top offset of the row under the finger. */
  dragTop: SharedValue<number>;
  beginDrag: (key: string, top: number, fingerY: number) => void;
  moveDrag: (translationY: number, fingerY: number) => void;
  /** Ends the drag and returns the offset the row should settle at. */
  endDrag: () => number;
  /** True during the first paint, when rows cascade in. */
  stagger: RefObject<boolean>;
}

export const BoardContext = createContext<BoardContextValue | null>(null);

export function useBoard(): BoardContextValue {
  const value = useContext(BoardContext);
  if (!value) throw new Error('Board rows must render inside <Board>.');
  return value;
}
