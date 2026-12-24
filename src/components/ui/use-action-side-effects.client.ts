'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import type { ActionResult } from '@/lib/errors';

export function useActionSideEffects(state: ActionResult<unknown> | null): void {
  const router = useRouter();
  useEffect(() => {
    if (!state) return;
    if (state.ok) {
      router.refresh();
      return;
    }
    if (state.code === 'UNAUTHENTICATED') {
      router.replace(
        `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`,
      );
    }
  }, [state, router]);
}
