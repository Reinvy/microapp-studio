import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();

function read(relativePath: string): string {
  return readFileSync(resolve(ROOT, relativePath), 'utf8');
}

function walk(dir: string, extension: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      results.push(...walk(full, extension));
    } else if (entry.endsWith(extension)) {
      results.push(full);
    }
  }
  return results;
}

function extractBlock(css: string, selector: string): string {
  const start = css.indexOf(selector);
  if (start < 0) throw new Error(`Selector not found: ${selector}`);
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  if (open < 0 || close < 0) throw new Error(`Malformed block for ${selector}`);
  return css.slice(open + 1, close);
}

function parseVariables(block: string): Record<string, string> {
  const variables: Record<string, string> = {};
  for (const match of block.matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    const name = match[1];
    const value = match[2];
    if (name && value) variables[name] = value.trim();
  }
  return variables;
}

const EXPECTED_PALETTES: Record<string, Record<string, string>> = {
  lacquer: {
    'color-bg': '#16110f',
    'color-surface': '#201815',
    'color-raised': '#2a1f1b',
    'color-field': '#35141a',
    'color-fg': '#f3ebdf',
    'color-muted': '#b8a999',
    'color-border': '#3e302b',
    'color-border-strong': '#786257',
    'color-primary': '#d0a86c',
    'color-on-primary': '#1c130d',
    'color-brass': 'var(--color-primary)',
    'color-focus': '#e7c58f',
    'color-success': '#86d3ac',
    'color-warning': '#e8b668',
    'color-error': '#f1959b',
    'color-info': '#93c9df',
  },
  paper: {
    'color-bg': '#ece7dd',
    'color-surface': '#f8f4ec',
    'color-raised': '#fffdf8',
    'color-field': 'var(--color-raised)',
    'color-fg': '#1b1613',
    'color-muted': '#6a5f55',
    'color-border': '#d6ccbe',
    'color-border-strong': '#8f8071',
    'color-primary': '#6b1e29',
    'color-on-primary': '#fff9f0',
    'color-brass': '#9c7435',
    'color-focus': '#6b1e29',
    'color-success': '#246046',
    'color-warning': '#7a4b00',
    'color-error': '#a1262f',
    'color-info': '#2f5568',
  },
  moss: {
    'color-bg': '#122019',
    'color-surface': '#1a2b22',
    'color-raised': '#22372b',
    'color-field': 'var(--color-raised)',
    'color-fg': '#f2ebdd',
    'color-muted': '#b6beaf',
    'color-border': '#33483b',
    'color-border-strong': '#728879',
    'color-primary': '#d8b56c',
    'color-on-primary': '#1a140c',
    'color-brass': 'var(--color-primary)',
    'color-focus': '#e8cc96',
    'color-success': '#8cd0ae',
    'color-warning': '#e5b86b',
    'color-error': '#f09ca1',
    'color-info': '#93c7d8',
  },
};

describe('design tokens', () => {
  const tokensCss = read('src/styles/tokens.css');

  it('defines exact PRD color palettes scoped by data-theme', () => {
    const lacquer = parseVariables(extractBlock(tokensCss, "[data-theme='lacquer']"));
    const paper = parseVariables(extractBlock(tokensCss, "[data-theme='paper']"));
    const moss = parseVariables(extractBlock(tokensCss, "[data-theme='moss']"));
    expect(lacquer).toMatchObject(EXPECTED_PALETTES.lacquer!);
    expect(paper).toMatchObject(EXPECTED_PALETTES.paper!);
    expect(moss).toMatchObject(EXPECTED_PALETTES.moss!);

    const selectorThemes = [...tokensCss.matchAll(/\[data-theme='([^']+)'\]/g)].map(
      (match) => match[1],
    );
    expect(new Set(selectorThemes)).toEqual(new Set(['lacquer', 'paper', 'system', 'moss']));
  });

  it('maps Studio system theme to Paper and Lacquer via prefers-color-scheme', () => {
    expect(tokensCss).toContain("[data-theme='paper'],\n[data-theme='system']");
    const mediaMatch = tokensCss.match(
      /@media \(prefers-color-scheme: dark\)\s*\{\s*\[data-theme='system'\]\s*\{([^}]*)\}/,
    );
    expect(mediaMatch).not.toBeNull();
    const darkSystem = parseVariables(mediaMatch?.[1] ?? '');
    expect(darkSystem).toMatchObject(EXPECTED_PALETTES.lacquer!);
  });

  it('defines typography, spacing, shape, motion, focus, and layout tokens', () => {
    const root = parseVariables(extractBlock(tokensCss, ':root {'));
    for (const size of [12, 14, 16, 18, 24, 32, 48, 72, 96]) {
      expect(root[`text-${size}`]).toBe(`${size}px`);
    }
    for (const leading of [16, 20, 24, 28, 32, 40, 56, 72, 100]) {
      expect(root[`leading-${leading}`]).toBe(`${leading}px`);
    }
    for (const space of [4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 120]) {
      expect(root[`space-${space}`]).toBe(`${space}px`);
    }
    for (const radius of [0, 2, 4, 8]) {
      expect(root[`radius-${radius}`]).toBe(`${radius}px`);
    }
    expect(root['tracking-display']).toBe('-0.02em');
    expect(root['tracking-body']).toBe('0');
    expect(root['tracking-label']).toBe('0.04em');
    expect(root['duration-micro']).toBe('120ms');
    expect(root['duration-control']).toBe('200ms');
    expect(root['duration-panel']).toBe('280ms');
    expect(root['duration-plate']).toBe('220ms');
    expect(root['ease-standard']).toBe('cubic-bezier(0.22, 1, 0.36, 1)');
    expect(root['shadow-overlay']).toBe('0 24px 64px rgb(10 6 5 / 0.32)');
    expect(root['focus-width']).toBe('3px');
    expect(root['focus-offset']).toBe('2px');
    expect(root['grid-max']).toBe('1320px');
    expect(root['grid-gutter']).toBe('24px');
    expect(root['studio-max']).toBe('1440px');
    expect(root['sidebar-width']).toBe('232px');
    expect(root['editor-left-width']).toBe('240px');
    expect(root['editor-right-width']).toBe('320px');
    expect(root['font-display']).toContain("'Gloock'");
    expect(root['font-sans']).toContain("'Geist'");
    expect(root['font-mono']).toContain("'Geist Mono'");
    expect(root['font-display']).toContain('Gloock Fallback');
    expect(root['font-sans']).toContain('Geist Fallback');
    expect(root['font-mono']).toContain('Geist Mono Fallback');
  });

  it('declares metric fallback faces with size-adjust and swap display', () => {
    const faces = [...tokensCss.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((match) => match[1] ?? '');
    expect(faces).toHaveLength(3);
    for (const face of faces) {
      expect(face).toContain('font-display: swap');
      expect(face).toContain('size-adjust:');
      expect(face).toContain('ascent-override:');
      expect(face).toContain('descent-override:');
      expect(face).toContain('line-gap-override:');
      expect(face).toContain('local(');
    }
    const fontsourceFiles = [
      'node_modules/@fontsource/gloock/latin-400.css',
      'node_modules/@fontsource/geist-sans/latin-400.css',
      'node_modules/@fontsource/geist-sans/latin-500.css',
      'node_modules/@fontsource/geist-sans/latin-600.css',
      'node_modules/@fontsource/geist-mono/latin-400.css',
      'node_modules/@fontsource/geist-mono/latin-500.css',
    ];
    for (const file of fontsourceFiles) {
      const css = read(file);
      expect(css).toContain('font-display: swap');
      expect(css).toContain('font-family:');
    }
    const layoutSource = read('src/app/layout.tsx');
    const imports = [...layoutSource.matchAll(/@fontsource\/[^'"]+/g)].map((match) => match[0]);
    expect(imports.sort()).toEqual(
      [
        '@fontsource/gloock/latin-400.css',
        '@fontsource/geist-sans/latin-400.css',
        '@fontsource/geist-sans/latin-500.css',
        '@fontsource/geist-sans/latin-600.css',
        '@fontsource/geist-mono/latin-400.css',
        '@fontsource/geist-mono/latin-500.css',
      ].sort(),
    );
  });

  it('sets motion duration tokens to zero under prefers-reduced-motion', () => {
    const reduced = tokensCss.slice(tokensCss.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reduced).toContain('--duration-micro: 0s');
    expect(reduced).toContain('--duration-control: 0s');
    expect(reduced).toContain('--duration-panel: 0s');
    expect(reduced).toContain('--duration-plate: 0s');
    expect(reduced).toContain('animation-duration: 0s');
    expect(reduced).toContain('transition-duration: 0s');
  });

  it('uses only tokens and CSS Modules outside the two global stylesheets', () => {
    const cssFiles = walk(resolve(ROOT, 'src'), '.css').map((file) => relative(ROOT, file));
    const globalFiles = cssFiles.filter((file) => !file.endsWith('.module.css'));
    expect(globalFiles.sort()).toEqual(['src/styles/base.css', 'src/styles/tokens.css']);

    for (const file of cssFiles.filter((item) => item.endsWith('.module.css'))) {
      const css = read(file);
      expect(css, `${file} raw hex color`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(css, `${file} raw rgb color`).not.toMatch(/\brgba?\(/);
      expect(css, `${file} raw hsl color`).not.toMatch(/\bhsla?\(/);
      expect(css, `${file} literal font-family`).not.toMatch(
        /font-family\s*:\s*(?!var\(--font-)[^;\s]/,
      );
      expect(css, `${file} decorative shadow`).not.toMatch(
        /box-shadow\s*:\s*(?!var\(--shadow-overlay\))[^;\s]/,
      );
    }
    const baseCss = read('src/styles/base.css');
    expect(baseCss).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(baseCss).not.toMatch(/\brgba?\(/);
    expect(baseCss).not.toMatch(/box-shadow/);
  });

  it('meets WCAG contrast ratios for palette text and state colors', () => {
    const luminance = (hex: string): number => {
      const channels = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255);
      const linear = channels.map((channel) =>
        channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
      );
      return 0.2126 * (linear[0] ?? 0) + 0.7152 * (linear[1] ?? 0) + 0.0722 * (linear[2] ?? 0);
    };
    const contrast = (foreground: string, background: string): number => {
      const a = luminance(foreground);
      const b = luminance(background);
      const lighter = Math.max(a, b);
      const darker = Math.min(a, b);
      return (lighter + 0.05) / (darker + 0.05);
    };

    for (const [theme, palette] of Object.entries(EXPECTED_PALETTES)) {
      expect(contrast(palette['color-fg']!, palette['color-bg']!), `${theme} fg/bg`).toBeGreaterThanOrEqual(7);
      expect(
        contrast(palette['color-muted']!, palette['color-bg']!),
        `${theme} muted/bg`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(palette['color-muted']!, palette['color-surface']!),
        `${theme} muted/surface`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(palette['color-primary']!, palette['color-bg']!),
        `${theme} primary/bg`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(palette['color-on-primary']!, palette['color-primary']!),
        `${theme} on-primary/primary`,
      ).toBeGreaterThanOrEqual(4.5);
      for (const status of ['color-success', 'color-warning', 'color-error', 'color-info']) {
        expect(contrast(palette[status]!, palette['color-bg']!), `${theme} ${status}`).toBeGreaterThanOrEqual(
          4.5,
        );
      }
      expect(
        contrast(palette['color-focus']!, palette['color-bg']!),
        `${theme} focus/bg`,
      ).toBeGreaterThanOrEqual(3);
      expect(
        contrast(palette['color-border-strong']!, palette['color-bg']!),
        `${theme} border-strong/bg`,
      ).toBeGreaterThanOrEqual(3);
    }
  });
});
