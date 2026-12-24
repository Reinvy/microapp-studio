import type { CanvasNode } from '@/modules/apps/node-schema';
import { isContainerComponentType } from '@/modules/apps/node-schema';
import { findNodeLocation } from '@/modules/canvas/tree';
import type { DropIndicator, RectGeometry } from './types';

export interface DropTargetResolution {
  targetParentId: string | null;
  index: number;
  slot?: string;
  indicator: DropIndicator;
}

function queryNodeElement(root: HTMLElement, id: string): HTMLElement | null {
  const all = root.querySelectorAll<HTMLElement>('[data-node-id]');
  for (const el of all) {
    if (el.getAttribute('data-node-id') === id) return el;
  }
  return null;
}

export function toArtboardRect(
  rect: DOMRect | { left: number; top: number; width: number; height: number },
  artboardRect: { left: number; top: number },
  zoom: number,
): RectGeometry {
  const safeZoom = zoom > 0 ? zoom : 1;
  return {
    left: (rect.left - artboardRect.left) / safeZoom,
    top: (rect.top - artboardRect.top) / safeZoom,
    width: rect.width / safeZoom,
    height: rect.height / safeZoom,
  };
}

export function getNodeRectsRelativeToArtboard(
  artboardInner: HTMLElement | null,
  ids: readonly string[],
  zoom: number,
): Record<string, RectGeometry> {
  const map: Record<string, RectGeometry> = {};
  if (!artboardInner) return map;
  const artboardRect = artboardInner.getBoundingClientRect();
  for (const id of ids) {
    const el = queryNodeElement(artboardInner, id);
    if (el) map[id] = toArtboardRect(el.getBoundingClientRect(), artboardRect, zoom);
  }
  return map;
}

export function measurePositionsForNodes(
  ids: readonly string[],
  artboardInner: HTMLElement | null,
  pageNodes: readonly CanvasNode[],
  zoom: number,
): Record<string, { x: number; y: number; width: number }> {
  const positions: Record<string, { x: number; y: number; width: number }> = {};
  if (!artboardInner) return positions;
  const safeZoom = zoom > 0 ? zoom : 1;
  for (const id of ids) {
    const el = queryNodeElement(artboardInner, id);
    if (!el) continue;
    const loc = findNodeLocation(pageNodes, id);
    const parentEl =
      loc?.parent ? queryNodeElement(artboardInner, loc.parent.id) : artboardInner;
    const r = el.getBoundingClientRect();
    const pr = (parentEl ?? artboardInner).getBoundingClientRect();
    const cs = parentEl ? window.getComputedStyle(parentEl) : null;
    const borderLeft = cs ? Number.parseFloat(cs.borderLeftWidth || '0') || 0 : 0;
    const borderTop = cs ? Number.parseFloat(cs.borderTopWidth || '0') || 0 : 0;
    positions[id] = {
      x: Math.round((r.left - pr.left) / safeZoom - borderLeft),
      y: Math.round((r.top - pr.top) / safeZoom - borderTop),
      width: Math.max(24, Math.round(r.width / safeZoom)),
    };
  }
  return positions;
}

export function resolveDropTargetAtPoint(
  artboardInner: HTMLElement | null,
  clientX: number,
  clientY: number,
  pageNodes: readonly CanvasNode[],
  zoom: number,
  movingIds: readonly string[] = [],
): DropTargetResolution | null {
  if (!artboardInner) return null;
  const artboardRect = artboardInner.getBoundingClientRect();
  const movingSet = new Set(movingIds);

  const elements =
    typeof document.elementsFromPoint === 'function'
      ? document.elementsFromPoint(clientX, clientY)
      : fallbackElementsAtPoint(artboardInner, clientX, clientY);

  let candidateEl: HTMLElement | null = null;
  let candidateLoc: ReturnType<typeof findNodeLocation> = null;

  for (const raw of elements) {
    const el = raw instanceof HTMLElement ? raw.closest<HTMLElement>('[data-node-id]') : null;
    if (!el || !artboardInner.contains(el)) continue;
    const id = el.getAttribute('data-node-id');
    if (!id) continue;
    const loc = findNodeLocation(pageNodes, id);
    if (!loc) continue;
    if (movingSet.has(id)) continue;
    if (loc.ancestors.some((ancestor) => movingSet.has(ancestor.id))) continue;
    candidateEl = el;
    candidateLoc = loc;
    break;
  }

  // If pointer is on the artboard padding/background, drop at page root end.
  if (!candidateEl || !candidateLoc) {
    const insideArtboard =
      clientX >= artboardRect.left &&
      clientX <= artboardRect.right &&
      clientY >= artboardRect.top &&
      clientY <= artboardRect.bottom + 200;
    if (!insideArtboard) return null;
    const width = Math.min(
      artboardRect.width / zoom,
      640,
    );
    const left = 24;
    const top = Math.max(0, (artboardRect.height / zoom) - 8);
    return {
      targetParentId: null,
      index: pageNodes.length,
      indicator: {
        kind: 'line',
        orientation: 'horizontal',
        rect: { left, top, width: Math.max(80, width - left * 2), height: 4 },
      },
    };
  }

  const rect = candidateEl.getBoundingClientRect();
  const relY = rect.height > 0 ? (clientY - rect.top) / rect.height : 0.5;
  const node = candidateLoc.node;
  const isContainer =
    isContainerComponentType(node.type) &&
    (candidateEl.getAttribute('data-node-container') === 'true' || isContainerComponentType(node.type));

  if (isContainer && relY >= 0.2 && relY <= 0.8) {
    const childEls: Array<{ id: string; el: HTMLElement; rect: DOMRect }> = [];
    for (const child of node.children) {
      if (movingSet.has(child.id)) continue;
      const childEl = queryNodeElement(candidateEl, child.id);
      if (childEl && candidateEl.contains(childEl)) {
        childEls.push({ id: child.id, el: childEl, rect: childEl.getBoundingClientRect() });
      }
    }
    const cs = window.getComputedStyle(candidateEl);
    const horizontal = (cs.flexDirection ?? '').startsWith('row') && cs.display !== 'grid';
    let targetIndex = node.children.length;
    for (const child of childEls) {
      const before = horizontal
        ? clientX < child.rect.left + child.rect.width / 2
        : clientY < child.rect.top + child.rect.height / 2;
      if (before) {
        const idx = node.children.findIndex((c) => c.id === child.id);
        if (idx >= 0) {
          targetIndex = idx;
          break;
        }
      }
    }
    const slot =
      node.type === 'tabs' ? (node.props.tabs[0]?.id ?? undefined) : undefined;
    return {
      targetParentId: node.id,
      index: targetIndex,
      ...(slot !== undefined ? { slot } : {}),
      indicator: {
        kind: 'inside',
        rect: toArtboardRect(rect, artboardRect, zoom),
      },
    };
  }

  const parentEl = candidateLoc.parent
    ? queryNodeElement(artboardInner, candidateLoc.parent.id)
    : artboardInner;
  const parentCs = parentEl ? window.getComputedStyle(parentEl) : null;
  const horizontal =
    parentCs && parentCs.display !== 'grid'
      ? (parentCs.flexDirection ?? '').startsWith('row')
      : false;

  const after = horizontal
    ? clientX >= rect.left + rect.width / 2
    : clientY >= rect.top + rect.height / 2;
  const targetIndex = after ? candidateLoc.index + 1 : candidateLoc.index;
  const baseRect = toArtboardRect(rect, artboardRect, zoom);
  const indicatorRect: RectGeometry = horizontal
    ? {
        left: after ? baseRect.left + baseRect.width - 2 : baseRect.left - 2,
        top: baseRect.top,
        width: 4,
        height: baseRect.height,
      }
    : {
        left: baseRect.left,
        top: after ? baseRect.top + baseRect.height - 2 : baseRect.top - 2,
        width: baseRect.width,
        height: 4,
      };

  const slot =
    candidateLoc.parent?.type === 'tabs'
      ? (node.slot ?? candidateLoc.parent.props.tabs[0]?.id)
      : undefined;

  return {
    targetParentId: candidateLoc.parent?.id ?? null,
    index: targetIndex,
    ...(slot !== undefined ? { slot } : {}),
    indicator: {
      kind: 'line',
      orientation: horizontal ? 'vertical' : 'horizontal',
      rect: indicatorRect,
    },
  };
}

function fallbackElementsAtPoint(
  root: HTMLElement,
  clientX: number,
  clientY: number,
): Element[] {
  const out: Element[] = [];
  const all = root.querySelectorAll('[data-node-id]');
  for (const el of all) {
    const r = el.getBoundingClientRect();
    if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
      out.push(el);
    }
  }
  out.sort((a, b) => {
    const ra = a.getBoundingClientRect();
    const rb = b.getBoundingClientRect();
    return ra.width * ra.height - rb.width * rb.height;
  });
  return out;
}
