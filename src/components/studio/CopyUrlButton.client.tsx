'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { copy } from '@/lib/copy';

export function CopyUrlButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // Clipboard can be unavailable in restricted browser contexts.
    }
  };

  return (
    <Button
      type="button"
      variant="secondary"
      onClick={() => {
        void handleCopy();
      }}
    >
      {copied ? copy.appSettings.copied : copy.appSettings.copyUrl}
    </Button>
  );
}
