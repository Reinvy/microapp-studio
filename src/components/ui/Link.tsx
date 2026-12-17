import NextLink from 'next/link';
import type { ComponentProps } from 'react';
import { cx } from './cx';
import styles from './ui.module.css';

type NextLinkProps = ComponentProps<typeof NextLink>;

export interface LinkProps extends Omit<NextLinkProps, 'className'> {
  variant?: 'inline' | 'subtle' | 'cta' | 'ctaSecondary' | 'wordmark';
  className?: string;
}

export function Link({ variant = 'inline', className, ...props }: LinkProps) {
  return (
    <NextLink
      prefetch={false}
      {...props}
      className={cx(styles.link, styles[`link_${variant}`], className)}
    />
  );
}
