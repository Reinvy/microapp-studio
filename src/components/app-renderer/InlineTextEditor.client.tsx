'use client';

import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import styles from './AppRenderer.module.css';

export interface InlineTextEditorProps {
  nodeId: string;
  initialValue: string;
  onChange?: (nodeId: string, value: string) => void;
  onCommit?: (nodeId: string, value: string) => void;
  onCancel?: () => void;
}

export function InlineTextEditor({ nodeId, initialValue, onChange, onCommit, onCancel }: InlineTextEditorProps) {
  const [value, setValue] = useState(initialValue);

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      onCancel?.();
    } else if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      onCommit?.(nodeId, value);
    }
  };

  return (
    <textarea
      className={styles.inlineEditor}
      value={value}
      autoFocus
      rows={2}
      onClick={(event) => event.stopPropagation()}
      onChange={(event) => {
        setValue(event.currentTarget.value);
        onChange?.(nodeId, event.currentTarget.value);
      }}
      onBlur={() => onCommit?.(nodeId, value)}
      onKeyDown={handleKeyDown}
    />
  );
}
