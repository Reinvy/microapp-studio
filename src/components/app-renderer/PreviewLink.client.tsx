'use client';

import type { CSSProperties, MouseEvent, ReactNode } from 'react';

export interface PreviewLinkProps {
  nodeId?: string;
  nodeType?: string;
  href: string;
  pageId: string;
  onNavigate: (pageId: string) => void;
  ariaCurrent?: 'page';
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}

export function PreviewLink({
  nodeId,
  nodeType,
  href,
  pageId,
  onNavigate,
  ariaCurrent,
  className,
  style,
  children,
}: PreviewLinkProps) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>): void => {
    event.preventDefault();
    event.stopPropagation();
    onNavigate(pageId);
  };

  return (
    <a
      id={nodeId}
      data-node-id={nodeId}
      data-node-type={nodeType}
      href={href}
      aria-current={ariaCurrent}
      className={className}
      style={style}
      onClick={handleClick}
    >
      {children}
    </a>
  );
}
