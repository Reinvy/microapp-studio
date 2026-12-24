import { baseCopy } from './copy/base';
import { canvasCopy } from './copy/canvas';
import { renderCopy } from './copy/render';
import { marketingAdditions, marketingOverrides } from './copy/marketing';

/**
 * Single source of user-facing Indonesian UI copy, composed from domain modules.
 * Template documents and user input are data, not UI chrome copy.
 */
export const copy = {
  ...baseCopy,
  ...marketingOverrides,
  ...marketingAdditions,
  canvas: canvasCopy,
  render: renderCopy,
} as const;

export type Copy = typeof copy;

export function interpolate(
  template: string,
  params: Readonly<Record<string, string | number>>,
): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    const value = params[key];
    return value === undefined ? match : String(value);
  });
}
