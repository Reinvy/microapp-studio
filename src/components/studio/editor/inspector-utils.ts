import type { CanvasNode } from '@/modules/apps/node-schema';

export function collectPageNodes(nodes: readonly CanvasNode[]): CanvasNode[] {
  const out: CanvasNode[] = [];
  for (const node of nodes) {
    out.push(node);
    if (node.children.length > 0) out.push(...collectPageNodes(node.children));
  }
  return out;
}
