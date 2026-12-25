import { create } from 'zustand';

import type { AiErrorCode } from '../ai/types';
import { deleteApiKey, forgetKeysFromPreviousInstall, getApiKey, setApiKey } from './secureKey';
import type { AiProvider } from './types';

interface AiState {
  /** Whether a key is stored per provider. The keys themselves stay in the Keychain. */
  hasKey: Record<AiProvider, boolean>;
  keysLoaded: boolean;
  status: 'idle' | 'working' | 'error';
  error: { code: AiErrorCode; message: string } | null;
  /** Todos currently out with the model. */
  sortingIds: string[];
  /** How many of those are raw captures being turned into todos, not just filed. */
  capturing: number;
  /** Todos a failed run already tried, so a broken key cannot cause a retry loop. */
  failedIds: string[];
  /** Outcome of the latest successful run, for a brief confirmation. */
  lastResult: {
    /** Todos made from raw captures. */
    added: number;
    /** Todos put into a group. */
    placed: number;
    created: string[];
    /** The user asked for this run, so it deserves an answer even when nothing moved. */
    requested: boolean;
    at: number;
  } | null;

  loadKeys: () => Promise<void>;
  saveKey: (provider: AiProvider, key: string) => Promise<void>;
  removeKey: (provider: AiProvider) => Promise<void>;
  clearFailures: () => void;
}

export const useAiStore = create<AiState>()((set) => ({
  hasKey: { anthropic: false, openai: false },
  keysLoaded: false,
  status: 'idle',
  error: null,
  sortingIds: [],
  capturing: 0,
  failedIds: [],
  lastResult: null,

  loadKeys: async () => {
    await forgetKeysFromPreviousInstall().catch(() => undefined);
    const [anthropic, openai] = await Promise.all([
      getApiKey('anthropic').catch(() => null),
      getApiKey('openai').catch(() => null),
    ]);
    set({ hasKey: { anthropic: !!anthropic, openai: !!openai }, keysLoaded: true });
  },

  saveKey: async (provider, key) => {
    await setApiKey(provider, key.trim());
    set((s) => ({ hasKey: { ...s.hasKey, [provider]: true }, failedIds: [], error: null, status: 'idle' }));
  },

  removeKey: async (provider) => {
    await deleteApiKey(provider);
    set((s) => ({ hasKey: { ...s.hasKey, [provider]: false }, failedIds: [], error: null, status: 'idle' }));
  },

  clearFailures: () => set({ failedIds: [], error: null, status: 'idle' }),
}));
