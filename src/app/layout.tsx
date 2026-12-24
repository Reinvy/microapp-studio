import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import '@fontsource/gloock/latin-400.css';
import '@fontsource/geist-sans/latin-400.css';
import '@fontsource/geist-sans/latin-500.css';
import '@fontsource/geist-sans/latin-600.css';
import '@fontsource/geist-mono/latin-400.css';
import '@fontsource/geist-mono/latin-500.css';
import '@/styles/tokens.css';
import '@/styles/base.css';
import { copy } from '@/lib/copy';

export const metadata: Metadata = {
  title: {
    default: copy.meta.defaultTitle,
    template: `%s — ${copy.meta.siteName}`,
  },
  description: copy.meta.defaultDescription,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
