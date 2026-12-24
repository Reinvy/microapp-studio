import type { Breakpoint } from '@/modules/apps/node-schema';
import type { ComponentType } from '@/modules/apps/node-schema';
import type { EditorDevice } from '@/modules/apps/editor-state';

export const DEVICE_WIDTHS: Record<EditorDevice, number> = {
  phone: 390,
  tablet: 768,
  desktop: 1280,
};

export function breakpointForDevice(device: EditorDevice): Breakpoint {
  if (device === 'tablet') return 'tablet';
  if (device === 'desktop') return 'desktop';
  return 'mobile';
}

export type LeftTab = 'insert' | 'layers' | 'data';
export type MobileSheetKind = 'left' | 'inspector' | null;

export interface RectGeometry {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface DropIndicator {
  kind: 'line' | 'inside';
  orientation?: 'horizontal' | 'vertical';
  rect: RectGeometry;
}

export type CanvasDragData =
  | { source: 'palette'; componentType: ComponentType; label: string }
  | { source: 'canvas' | 'layers'; nodeId: string; label: string };

export interface ServerIssueItem {
  code?: string;
  message: string;
  path?: string;
  fieldPath?: string;
  pageId?: string;
  nodeId?: string;
  blockId?: string;
}

export function readActionIssues(result: unknown): ServerIssueItem[] {
  if (typeof result !== 'object' || result === null || !('issues' in result)) return [];
  const raw = (result as { issues?: unknown }).issues;
  if (!Array.isArray(raw)) return [];
  const items: ServerIssueItem[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) continue;
    const rec = entry as Record<string, unknown>;
    if (typeof rec.message !== 'string') continue;
    items.push({
      ...(typeof rec.code === 'string' ? { code: rec.code } : {}),
      message: rec.message,
      ...(typeof rec.path === 'string' ? { path: rec.path } : {}),
      ...(typeof rec.fieldPath === 'string' ? { fieldPath: rec.fieldPath } : {}),
      ...(typeof rec.pageId === 'string' ? { pageId: rec.pageId } : {}),
      ...(typeof rec.nodeId === 'string' ? { nodeId: rec.nodeId } : {}),
      ...(typeof rec.blockId === 'string' ? { blockId: rec.blockId } : {}),
    });
  }
  return items;
}
