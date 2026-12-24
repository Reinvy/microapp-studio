import type { CanvasNode } from '@/modules/apps/node-schema';
import {
  MAX_NODE_DEPTH,
  isContainerComponentType,
} from '@/modules/apps/node-schema';

export interface NodeLocation {
  node: CanvasNode;
  parent: CanvasNode | null;
  siblings: CanvasNode[];
  index: number;
  ancestors: CanvasNode[];
  /** 0 for direct children of the page root, 1 for their children, etc. */
  depth: number;
}

export type TreeFailureReason =
  | 'not_found'
  | 'locked'
  | 'not_container'
  | 'cycle'
  | 'max_depth'
  | 'max_children'
  | 'invalid_index';

export type TreeResult =
  | { ok: true; nodes: CanvasNode[] }
  | { ok: false; reason: TreeFailureReason };

const MAX_CHILDREN = 120;

export function findNodeLocation(
  nodes: readonly CanvasNode[],
  id: string,
  ancestors: CanvasNode[] = [],
  parent: CanvasNode | null = null,
  depth = 0,
): NodeLocation | null {
  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index];
    if (!node) continue;
    if (node.id === id) {
      return { node, parent, siblings: [...nodes], index, ancestors, depth };
    }
    if (node.children.length > 0) {
      const found = findNodeLocation(node.children, id, [...ancestors, node], node, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

export function findNodeById(nodes: readonly CanvasNode[], id: string): CanvasNode | undefined {
  for (const node of nodes) {
    if (node.id === id) return node;
    if (node.children.length > 0) {
      const child = findNodeById(node.children, id);
      if (child) return child;
    }
  }
  return undefined;
}

export function isDescendantOf(candidate: CanvasNode, ancestorId: string): boolean {
  for (const child of candidate.children) {
    if (child.id === ancestorId || isDescendantOf(child, ancestorId)) return true;
  }
  return false;
}

export function subtreeHeight(node: CanvasNode): number {
  if (node.children.length === 0) return 1;
  return 1 + Math.max(...node.children.map(subtreeHeight));
}

export function measureMaxDepth(nodes: readonly CanvasNode[], parentDepth = 0): number {
  let max = parentDepth;
  for (const node of nodes) {
    max = Math.max(max, parentDepth + 1);
    if (node.children.length > 0) {
      max = Math.max(max, measureMaxDepth(node.children, parentDepth + 1));
    }
  }
  return max;
}

export function countNodes(nodes: readonly CanvasNode[]): number {
  let total = nodes.length;
  for (const node of nodes) total += countNodes(node.children);
  return total;
}

export function walkNodes(
  nodes: readonly CanvasNode[],
  visit: (node: CanvasNode, ancestors: CanvasNode[], depth: number) => void,
  ancestors: CanvasNode[] = [],
  depth = 0,
): void {
  for (const node of nodes) {
    visit(node, ancestors, depth);
    if (node.children.length > 0) {
      walkNodes(node.children, visit, [...ancestors, node], depth + 1);
    }
  }
}

export function mapNodeById(
  nodes: readonly CanvasNode[],
  id: string,
  updater: (node: CanvasNode) => CanvasNode,
): CanvasNode[] {
  return nodes.map((node) => {
    if (node.id === id) return updater(node);
    if (node.children.length === 0) return node;
    return { ...node, children: mapNodeById(node.children, id, updater) } as CanvasNode;
  });
}

export function updateNodeProps(
  nodes: readonly CanvasNode[],
  id: string,
  patch: Record<string, unknown>,
): CanvasNode[] {
  return mapNodeById(nodes, id, (node): CanvasNode => {
    return { ...node, props: { ...node.props, ...patch } } as CanvasNode;
  });
}

export function getChildrenContainer(
  nodes: readonly CanvasNode[],
  parentId: string | null,
): { container: CanvasNode | null; children: readonly CanvasNode[]; depth: number } | null {
  if (parentId === null) return { container: null, children: nodes, depth: -1 };
  const loc = findNodeLocation(nodes, parentId);
  if (!loc) return null;
  return { container: loc.node, children: loc.node.children, depth: loc.depth };
}

export function canAcceptChildren(
  target: { container: CanvasNode | null; children: readonly CanvasNode[]; depth: number },
  subtreeHeights: readonly number[],
): TreeFailureReason | null {
  if (target.container && !isContainerComponentType(target.container.type)) return 'not_container';
  if (target.container?.locked) return 'locked';
  if (target.children.length + subtreeHeights.length > MAX_CHILDREN) return 'max_children';
  const maxH = subtreeHeights.length > 0 ? Math.max(...subtreeHeights) : 1;
  if (target.depth + 1 + maxH > MAX_NODE_DEPTH) return 'max_depth';
  return null;
}

export function insertNodesAt(
  nodes: readonly CanvasNode[],
  parentId: string | null,
  newNodes: readonly CanvasNode[],
  index?: number,
): TreeResult {
  if (newNodes.length === 0) return { ok: true, nodes: [...nodes] };
  const target = getChildrenContainer(nodes, parentId);
  if (!target) return { ok: false, reason: 'not_found' };
  const reason = canAcceptChildren(
    target,
    newNodes.map((node) => subtreeHeight(node)),
  );
  if (reason) return { ok: false, reason };

  const resolvedIndex =
    index === undefined
      ? target.children.length
      : Math.max(0, Math.min(index, target.children.length));

  const insertInto = (list: readonly CanvasNode[]): CanvasNode[] => {
    if (parentId === null) {
      return [...list.slice(0, resolvedIndex), ...newNodes, ...list.slice(resolvedIndex)] as CanvasNode[];
    }
    return list.map((node) => {
      if (node.id === parentId) {
        const nextChildren = [
          ...node.children.slice(0, resolvedIndex),
          ...newNodes,
          ...node.children.slice(resolvedIndex),
        ];
        return { ...node, children: nextChildren } as CanvasNode;
      }
      if (node.children.length === 0) return node;
      return { ...node, children: insertInto(node.children) } as CanvasNode;
    });
  };

  return { ok: true, nodes: insertInto(nodes) };
}

export function removeNodes(
  nodes: readonly CanvasNode[],
  ids: readonly string[],
  options: { respectLock?: boolean } = {},
): { nodes: CanvasNode[]; removed: CanvasNode[]; skippedLocked: string[] } {
  const idSet = new Set(ids);
  const removed: CanvasNode[] = [];
  const skippedLocked: string[] = [];

  // Only remove top-most selected ids (ignore ids nested inside another removed subtree).
  const topIds = new Set<string>();
  for (const id of idSet) {
    const loc = findNodeLocation(nodes, id);
    if (!loc) continue;
    if (options.respectLock !== false && loc.node.locked) {
      skippedLocked.push(id);
      continue;
    }
    const hasSelectedAncestor = loc.ancestors.some(
      (ancestor) => idSet.has(ancestor.id) && topIds.has(ancestor.id),
    );
    // Re-evaluate top-most membership robustly below.
    if (!hasSelectedAncestor) topIds.add(id);
  }
  // Exact top-most filter independent of iteration order:
  const effectiveIds = new Set(
    [...topIds].filter((id) => {
      const loc = findNodeLocation(nodes, id);
      return !loc?.ancestors.some((ancestor) => topIds.has(ancestor.id));
    }),
  );

  const strip = (list: readonly CanvasNode[]): CanvasNode[] => {
    const kept: CanvasNode[] = [];
    for (const node of list) {
      if (effectiveIds.has(node.id)) {
        removed.push(node);
      } else if (node.children.length > 0) {
        kept.push({ ...node, children: strip(node.children) } as CanvasNode);
      } else {
        kept.push(node);
      }
    }
    return kept;
  };

  return { nodes: strip(nodes), removed, skippedLocked };
}

/**
 * Moves one or more nodes to `targetParentId` (`null` = page root).
 * `targetIndex` is the slot in the target's CURRENT children array (before removal),
 * expressed as "insert before the item currently at this index" (or end).
 */
export function moveNodes(
  nodes: readonly CanvasNode[],
  ids: readonly string[],
  targetParentId: string | null,
  targetIndex: number,
  slot?: string,
): TreeResult {
  if (ids.length === 0) return { ok: true, nodes: [...nodes] };

  const target = getChildrenContainer(nodes, targetParentId);
  if (!target) return { ok: false, reason: 'not_found' };

  const movingRoots: CanvasNode[] = [];
  const skippedIds = new Set<string>();
  for (const id of ids) {
    const loc = findNodeLocation(nodes, id);
    if (!loc) return { ok: false, reason: 'not_found' };
    if (loc.node.locked || skippedIds.has(id)) continue;
    if (loc.ancestors.some((ancestor) => ids.includes(ancestor.id) && !skippedIds.has(ancestor.id))) {
      skippedIds.add(id);
      continue;
    }
    movingRoots.push(loc.node);
  }
  if (movingRoots.length === 0) return { ok: false, reason: 'locked' };

  for (const moving of movingRoots) {
    if (moving.id === targetParentId) return { ok: false, reason: 'cycle' };
    if (targetParentId && isDescendantOf(moving, targetParentId)) {
      return { ok: false, reason: 'cycle' };
    }
  }

  const reason = canAcceptChildren(
    target,
    movingRoots.map((node) => subtreeHeight(node)),
  );
  if (reason) return { ok: false, reason };

  const safeBeforeIndex = Math.max(0, Math.min(targetIndex, target.children.length));
  const adjustedIndex = target.children
    .slice(0, safeBeforeIndex)
    .filter((child) => !movingRoots.some((moving) => moving.id === child.id)).length;

  const movingIdSet = new Set(movingRoots.map((node) => node.id));
  const prepared = movingRoots.map((node) =>
    slot !== undefined ? ({ ...node, slot } as CanvasNode) : node,
  );

  const stripped = removeNodes(nodes, [...movingIdSet], { respectLock: false }).nodes;
  const inserted = insertNodesAt(stripped, targetParentId, prepared, adjustedIndex);
  if (!inserted.ok) return inserted;
  return inserted;
}

export function regenerateSubtreeIds(
  node: CanvasNode,
  createId: () => string,
): CanvasNode {
  const cloned: CanvasNode = {
    ...structuredClone(node),
    id: createId(),
    locked: false,
  };
  cloned.children = node.children.map((child) => regenerateSubtreeIds(child, createId));
  return cloned;
}

export function duplicateNodes(
  nodes: readonly CanvasNode[],
  ids: readonly string[],
  createId: () => string,
): { nodes: CanvasNode[]; newIds: string[]; count: number } {
  const newIds: string[] = [];
  let count = 0;

  const processList = (list: readonly CanvasNode[]): CanvasNode[] => {
    const result: CanvasNode[] = [];
    for (const item of list) {
      result.push(item);
      if (ids.includes(item.id)) {
        const copy = regenerateSubtreeIds(item, createId);
        result.push(copy);
        newIds.push(copy.id);
        count += 1;
      } else if (item.children.length > 0 && descendantSelected(item, ids)) {
        result[result.length - 1] = {
          ...item,
          children: processList(item.children),
        } as CanvasNode;
      }
    }
    return result;
  };

  const next = processList(nodes);
  return { nodes: next, newIds, count };
}

function descendantSelected(node: CanvasNode, ids: readonly string[]): boolean {
  for (const child of node.children) {
    if (ids.includes(child.id) || descendantSelected(child, ids)) return true;
  }
  return false;
}

export function reorderSiblings(
  nodes: readonly CanvasNode[],
  parentId: string | null,
  fromIndex: number,
  toIndex: number,
): TreeResult {
  const target = getChildrenContainer(nodes, parentId);
  if (!target) return { ok: false, reason: 'not_found' };
  if (target.container?.locked) return { ok: false, reason: 'locked' };
  const len = target.children.length;
  if (fromIndex < 0 || fromIndex >= len || toIndex < 0 || toIndex >= len) {
    return { ok: false, reason: 'invalid_index' };
  }
  const movedId = target.children[fromIndex]?.id;
  if (!movedId) return { ok: false, reason: 'not_found' };
  // Target index here is final desired index of the moved item.
  const loc = findNodeLocation(nodes, movedId);
  if (!loc || loc.node.locked) return { ok: false, reason: 'locked' };
  const currentIndexInTarget = target.children.findIndex((c) => c.id === movedId);
  return moveNodes(nodes, [movedId], parentId, currentIndexInTarget < toIndex ? toIndex + 1 : toIndex);
}

export function updateNodeMetadata(
  nodes: readonly CanvasNode[],
  id: string,
  patch: Partial<Pick<CanvasNode, 'name' | 'hidden' | 'locked' | 'slot'>>,
): CanvasNode[] {
  return mapNodeById(nodes, id, (node) => ({ ...node, ...patch } as CanvasNode));
}
