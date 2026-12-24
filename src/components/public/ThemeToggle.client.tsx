'use client';

import { useState, useTransition } from 'react';
import { IconButton } from '@/components/ui/Button';
import { MoonIcon, Sun } from '@/components/ui/icons';
import { copy } from '@/lib/copy';
import { setPublicThemeAction } from '@/app/(public)/actions';
import type { PublicTheme } from './theme-action';

export interface ThemeToggleProps {
  initialTheme?: PublicTheme;
}

export function ThemeToggle({ initialTheme = 'light' }: ThemeToggleProps) {
  const [override, setOverride] = useState<{ forTheme: PublicTheme; next: PublicTheme } | null>(
    null,
  );
  const [, startTransition] = useTransition();
  const theme = override && override.forTheme === initialTheme ? override.next : initialTheme;
  const isDark = theme === 'dark';
  const label = isDark ? copy.themeSwitcher.toggleToLight : copy.themeSwitcher.toggleToDark;

  const handleToggle = () => {
    const nextTheme: PublicTheme = isDark ? 'light' : 'dark';
    setOverride({ forTheme: initialTheme, next: nextTheme });

    const shell = document.querySelector('[data-public-shell]');
    shell?.setAttribute('data-theme', nextTheme);

    const formData = new FormData();
    formData.set('theme', nextTheme);
    startTransition(() => {
      void setPublicThemeAction(formData).catch(() => {
        // Cookie persistence is best-effort; the visual toggle already applied.
      });
    });
  };

  return (
    <IconButton
      label={label}
      variant="secondary"
      onClick={handleToggle}
      aria-pressed={isDark}
    >
      {isDark ? <Sun size={18} aria-hidden="true" /> : <MoonIcon size={18} aria-hidden="true" />}
    </IconButton>
  );
}
