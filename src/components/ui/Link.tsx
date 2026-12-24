import NextLink from 'next/link';
import type { ComponentProps } from 'react';
import { cx } from './cx';
import styles from './ui.module.css';

type NextLinkProps = ComponentProps<typeof NextLink>;

export interface LinkProps extends Omit<NextLinkProps, 'className'> {
  variant?: 'inline' | 'subtle' | 'cta' | 'ctaSecondary' | 'wordmark';
  className?: string;
}

export function Link({ variant = 'inline', className, rel, target, href, ...props }: LinkProps) {
  const hrefString = typeof href === 'string' ? href : '';
  const isExternalHttp = /^https:\/\//i.test(hrefString);
  const needsSafeRel = isExternalHttp || target === '_blank';

  let safeRel = rel;
  if (needsSafeRel) {
    const tokens = new Set((rel ?? '').split(/\s+/).filter(Boolean));
    tokens.add('noopener');
    tokens.add('noreferrer');
    safeRel = [...tokens].join(' ');
  }

  return (
    <NextLink
      prefetch={false}
      {...props}
      href={href}
      target={target}
      rel={safeRel}
      className={cx(styles.link, styles[`link_${variant}`], className)}
    />
  );
}
