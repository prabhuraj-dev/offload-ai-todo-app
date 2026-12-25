import { useEffect } from 'react';

import { useAiStore } from '../store/aiStore';
import { countOpen, pendingForAi } from '../store/logic';
import { useTodoStore } from '../store/todoStore';
import { organize } from './organizer';

/** Lets a burst of quick entries land before spending a request on them. */
const SETTLE_MS = 900;

/** Watches the list and files new todos in the background while AI is on. */
export function useAutoOrganize(): void {
  const mode = useTodoStore((s) => s.settings.organizeMode);
  const provider = useTodoStore((s) => s.settings.aiProvider);
  const pending = useTodoStore((s) => pendingForAi(s.todos, s.categories).length);
  const open = useTodoStore((s) => countOpen(s.todos));
  const hasKey = useAiStore((s) => s.hasKey[provider]);
  const working = useAiStore((s) => s.status === 'working');
  const failures = useAiStore((s) => s.failedIds.length);

  useEffect(() => {
    if (mode !== 'ai' || !hasKey || working || pending === 0) return;
    const timer = setTimeout(() => void organize(), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [mode, provider, hasKey, working, pending, open, failures]);
}
