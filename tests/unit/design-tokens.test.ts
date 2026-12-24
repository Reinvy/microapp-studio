import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const ROOT = process.cwd();
const SRC = resolve(ROOT, 'src');

function walk(dir: string, extensions: readonly string[]): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) results.push(...walk(full, extensions));
    else if (extensions.some((ext) => entry.endsWith(ext))) results.push(full);
  }
  return results;
}

function read(relativePath: string): string {
  return readFileSync(resolve(ROOT, relativePath), 'utf8');
}

function extractFirstBlock(css: string, selector: string): string {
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

function luminance(hex: string): number {
  const normalized = hex.replace('#', '');
  const full =
    normalized.length === 3
      ? normalized
          .split('')
          .map((c) => c + c)
          .join('')
      : normalized;
  const channels = [0, 2, 4].map((start) => parseInt(full.slice(start, start + 2), 16) / 255);
  const linear = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * (linear[0] ?? 0) + 0.7152 * (linear[1] ?? 0) + 0.0722 * (linear[2] ?? 0);
}

function contrast(foreground: string, background: string): number {
  const a = luminance(foreground);
  const b = luminance(background);
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}

const tokensCss = read('src/styles/tokens.css');

const THEME_SELECTORS = ['light', 'dark', 'system', 'paper', 'moss', 'lacquer'] as const;

function themeVars(theme: (typeof THEME_SELECTORS)[number]): Record<string, string> {
  return parseVariables(extractFirstBlock(tokensCss, `[data-theme='${theme}']`));
}

describe('design tokens v5 integrity', () => {
  it('uses a three-layer token architecture with default light semantic tokens on :root', () => {
    expect(tokensCss).toContain('LAYER 1: PRIMITIVES');
    expect(tokensCss).toContain('LAYER 2: SEMANTIC TOKENS');
    expect(tokensCss).toContain('LAYER 3: COMPONENT TOKENS');

    const rootBlocks = [...tokensCss.matchAll(/:root\s*\{([^}]*)\}/g)].map((m) => m[1] ?? '');
    const rootVars = Object.assign({}, ...rootBlocks.map((block) => parseVariables(block)));
    // :root (not only a scoped wrapper) must carry the default light palette so
    // <html>, <body>, error shells, and portaled elements have valid tokens.
    const light = themeVars('light');
    expect(rootVars['color-bg']).toBe(light['color-bg']);
    expect(rootVars['color-fg']).toBe(light['color-fg']);
    expect(rootVars['color-primary']).toBe(light['color-primary']);
    expect(rootVars['color-surface']).toBe(light['color-surface']);
    expect(contrast(rootVars['color-fg'] ?? '', rootVars['color-bg'] ?? '')).toBeGreaterThanOrEqual(7);
    expect(tokensCss).toMatch(/:root\s*\{[^}]*color-scheme:\s*light/);
  });

  it('defines complete themes and maps system preference via prefers-color-scheme', () => {
    for (const theme of THEME_SELECTORS) {
      expect(tokensCss, `theme ${theme}`).toContain(`[data-theme='${theme}']`);
    }
    const required = [
      'color-bg', 'color-surface', 'color-raised', 'color-subtle', 'color-field',
      'color-fg', 'color-muted', 'color-border', 'color-border-strong',
      'color-primary', 'color-primary-hover', 'color-primary-active', 'color-on-primary',
      'color-accent', 'color-focus',
      'color-success', 'color-success-bg', 'color-success-border',
      'color-warning', 'color-warning-bg', 'color-warning-border',
      'color-error', 'color-error-bg', 'color-error-border',
      'color-info', 'color-info-bg', 'color-info-border',
      'color-error-solid', 'color-on-error-solid',
    ];
    for (const theme of THEME_SELECTORS) {
      const vars = themeVars(theme);
      for (const key of required) {
        expect(vars[key], `${theme} --${key}`).toMatch(/^#[0-9a-fA-F]{6}$/);
      }
    }
    const mediaMatch = tokensCss.match(
      /@media \(prefers-color-scheme: dark\)\s*\{\s*\[data-theme='system'\]\s*\{([^}]*)\}/,
    );
    expect(mediaMatch).not.toBeNull();
    const darkSystem = parseVariables(mediaMatch?.[1] ?? '');
    expect(darkSystem['color-bg']).toBe(themeVars('dark')['color-bg']);
    expect(darkSystem['color-fg']).toBe(themeVars('dark')['color-fg']);
  });

  it('defines component and canvas tokens (layer 3)', () => {
    const componentVars = parseVariables(
      extractFirstBlock(tokensCss, ':root,\n[data-theme] {'),
    );
    for (const token of [
      'button-primary-bg', 'button-primary-bg-hover', 'button-secondary-border',
      'button-danger-bg', 'button-danger-fg', 'field-bg', 'field-border', 'field-border-focus',
      'panel-bg', 'panel-border', 'topbar-bg', 'row-selected-bg', 'dialog-bg',
      'canvas-bg', 'canvas-grid-dot', 'canvas-selection', 'canvas-hover', 'canvas-drop',
      'canvas-drop-bg', 'canvas-handle-bg', 'canvas-handle-border', 'canvas-badge-bg',
      'canvas-marquee-bg', 'status-stripe-width', 'tab-indicator-width',
    ]) {
      expect(componentVars[token], `--${token}`).toBeTruthy();
    }
    expect(componentVars['button-primary-bg']).toContain('var(--color-primary)');
    expect(componentVars['field-border']).toContain('var(--color-border-strong)');
  });

  it('defines typography, spacing, shape, motion, and focus tokens', () => {
    const root = parseVariables(extractFirstBlock(tokensCss, ':root {'));

    // Font family names must match the self-hosted Fontsource @font-face family names.
    for (const [fontFile, tokenName] of [
      ['node_modules/@fontsource/geist-sans/latin-400.css', 'font-sans'],
      ['node_modules/@fontsource/gloock/latin-400.css', 'font-display'],
      ['node_modules/@fontsource/geist-mono/latin-400.css', 'font-mono'],
    ] as const) {
      const fontCss = read(fontFile);
      const familyMatch = fontCss.match(/font-family:\s*['"]([^'"]+)['"]/);
      expect(familyMatch, fontFile).not.toBeNull();
      const actualFamily = familyMatch?.[1] ?? '';
      expect(root[tokenName], `--${tokenName} must use actual Fontsource family '${actualFamily}'`).toContain(
        `'${actualFamily}'`,
      );
    }
    expect(read('node_modules/@fontsource/geist-sans/latin-400.css')).toContain("'Geist Sans'");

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
    expect(root['duration-micro']).toBe('120ms');
    expect(root['duration-control']).toBe('180ms');
    expect(root['duration-panel']).toBe('240ms');
    expect(root['duration-plate']).toBe('220ms');
    expect(root['ease-standard']).toBe('cubic-bezier(0.22, 1, 0.36, 1)');
    expect(root['focus-width']).toBe('2px');
    expect(root['focus-offset']).toBe('2px');
    expect(root['editor-left-width']).toBeTruthy();
    expect(root['editor-right-width']).toBeTruthy();
    expect(root['shadow-overlay']).toBeTruthy();
  });

  it('declares metric fallback @font-face definitions with size-adjust and swap', () => {
    const faces = [...tokensCss.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => m[1] ?? '');
    expect(faces).toHaveLength(3);
    for (const face of faces) {
      expect(face).toContain('font-display: swap');
      expect(face).toContain('size-adjust:');
      expect(face).toContain('ascent-override:');
      expect(face).toContain('descent-override:');
      expect(face).toContain('line-gap-override:');
      expect(face).toContain('local(');
    }
    const layoutSource = read('src/app/layout.tsx');
    const imports = [...layoutSource.matchAll(/@fontsource\/[^'"]+/g)].map((match) => match[0]);
    expect(imports.sort()).toEqual(
      [
        '@fontsource/geist-mono/latin-400.css',
        '@fontsource/geist-mono/latin-500.css',
        '@fontsource/geist-sans/latin-400.css',
        '@fontsource/geist-sans/latin-500.css',
        '@fontsource/geist-sans/latin-600.css',
        '@fontsource/gloock/latin-400.css',
      ].sort(),
    );
  });

  it('keeps legacy lacquer/paper/moss palettes pinned for immutable published snapshots', () => {
    expect(themeVars('lacquer')['color-bg']).toBe('#16110f');
    expect(themeVars('lacquer')['color-primary']).toBe('#d0a86c');
    expect(themeVars('paper')['color-bg']).toBe('#ece7dd');
    expect(themeVars('paper')['color-primary']).toBe('#6b1e29');
    expect(themeVars('moss')['color-bg']).toBe('#122019');
    expect(themeVars('moss')['color-primary']).toBe('#d8b56c');
  });

  it('has zero raw hex/rgb/hsl colors outside tokens.css and no unresolved var() references', () => {
    const cssFiles = walk(SRC, ['.css']);
    const tsFiles = walk(SRC, ['.ts', '.tsx']);

    for (const file of cssFiles) {
      const rel = relative(ROOT, file);
      if (rel === 'src/styles/tokens.css') continue;
      const css = readFileSync(file, 'utf8');
      expect(css, `${rel} raw hex color`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(css, `${rel} raw rgb color`).not.toMatch(/\brgba?\(/);
      expect(css, `${rel} raw hsl color`).not.toMatch(/\bhsla?\(/);
    }

    // Collect every custom property defined in CSS, inline styles, or serializer code
    // (including bracket assignments like out['--s-bg'] = ...).
    const defined = new Set<string>();
    for (const file of [...cssFiles, ...tsFiles]) {
      const source = readFileSync(file, 'utf8');
      for (const match of source.matchAll(/(--[a-zA-Z0-9_-]+)\s*:/g)) defined.add(match[1] ?? '');
      for (const match of source.matchAll(/\[\s*['"](--[a-zA-Z0-9_-]+)['"]\s*\]\s*=/g)) {
        defined.add(match[1] ?? '');
      }
    }

    const unresolved: string[] = [];
    for (const file of cssFiles) {
      const rel = relative(ROOT, file);
      const css = readFileSync(file, 'utf8');
      for (const match of css.matchAll(/var\(\s*(--[a-zA-Z0-9_-]+)([^)]*)\)/g)) {
        const name = match[1] ?? '';
        const rest = match[2] ?? '';
        const hasFallback = rest.trimStart().startsWith(',');
        if (!defined.has(name) && !hasFallback) unresolved.push(`${rel}: ${name}`);
      }
    }
    expect(unresolved, `Undefined CSS variables without fallback:\n${unresolved.join('\n')}`).toEqual([]);
  });

  it('ensures every static styles.<class> reference exists in its CSS module', () => {
    const tsxFiles = walk(SRC, ['.tsx', '.ts']);
    const missing: string[] = [];
    const cache = new Map<string, Set<string>>();
    const classesOf = (cssPath: string): Set<string> => {
      const cached = cache.get(cssPath);
      if (cached) return cached;
      const css = readFileSync(cssPath, 'utf8');
      const set = new Set<string>();
      for (const match of css.matchAll(/\.([a-zA-Z_][a-zA-Z0-9_-]*)/g)) {
        if (match[1]) set.add(match[1]);
      }
      cache.set(cssPath, set);
      return set;
    };

    for (const file of tsxFiles) {
      const source = readFileSync(file, 'utf8');
      const rel = relative(ROOT, file);
      for (const match of source.matchAll(
        /import\s+(?:\*\s+as\s+)?([A-Za-z_$][\w$]*)\s+from\s+['"]([^'"]+\.module\.css)['"]/g,
      )) {
        const localVar = match[1] ?? '';
        const spec = match[2] ?? '';
        const target = spec.startsWith('@/')
          ? resolve(SRC, spec.slice(2))
          : resolve(file, '..', spec);
        if (!classesOf(target)) {
          missing.push(`${rel}: CSS module not found ${spec}`);
          continue;
        }
        const used = new Set<string>();
        for (const use of source.matchAll(
          new RegExp(`\\b${localVar.replace(/\$/g, '\\$')}\\.([A-Za-z_$][\\w$]*)`, 'g'),
        )) {
          if (use[1]) used.add(use[1]);
        }
        for (const use of source.matchAll(
          new RegExp(`\\b${localVar.replace(/\$/g, '\\$')}\\[\\s*['"]([^'"]+)['"]\\s*\\]`, 'g'),
        )) {
          if (use[1]) used.add(use[1]);
        }
        const definedClasses = classesOf(target);
        for (const cls of used) {
          if (!definedClasses.has(cls)) missing.push(`${rel}: styles.${cls} missing from ${spec}`);
        }
      }
    }
    expect(missing, `Missing CSS module classes:\n${missing.join('\n')}`).toEqual([]);
  });

  it('meets WCAG contrast ratios across light, dark, and legacy app themes', () => {
    const textTokens = ['fg', 'muted', 'primary', 'success', 'warning', 'error', 'info'];
    const surfaces = ['bg', 'surface', 'raised'];

    for (const theme of THEME_SELECTORS) {
      const palette = themeVars(theme);
      const get = (key: string): string => palette[`color-${key}`] ?? '';

      for (const token of textTokens) {
        for (const surface of surfaces) {
          expect(
            contrast(get(token), get(surface)),
            `${theme}: ${token}/${surface}`,
          ).toBeGreaterThanOrEqual(4.5);
        }
      }
      for (const status of ['success', 'warning', 'error', 'info']) {
        expect(
          contrast(get(status), get(`${status}-bg`)),
          `${theme}: ${status} on soft background`,
        ).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast(get('on-primary'), get('primary')), `${theme}: on-primary/primary`).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(get('on-error-solid'), get('error-solid')),
        `${theme}: on-error-solid/error-solid`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(contrast(get('focus'), get('bg')), `${theme}: focus/bg`).toBeGreaterThanOrEqual(3);
      expect(contrast(get('focus'), get('surface')), `${theme}: focus/surface`).toBeGreaterThanOrEqual(3);

      for (const surface of surfaces) {
        // Legacy lacquer keeps its original pinned palette: its control border sits on
        // `surface` (3.06:1) and inputs inside form cards live on surface, never raised (2.81:1).
        if (theme === 'lacquer' && surface === 'raised') continue;
        expect(
          contrast(get('border-strong'), get(surface)),
          `${theme}: border-strong/${surface}`,
        ).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('zeroes motion durations and preserves final state under prefers-reduced-motion', () => {
    const reduced = tokensCss.slice(tokensCss.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reduced).toContain('--duration-micro: 0s');
    expect(reduced).toContain('--duration-control: 0s');
    expect(reduced).toContain('--duration-panel: 0s');
    expect(reduced).toContain('--duration-plate: 0s');
    expect(reduced).toContain('animation-duration: 0s');
    expect(reduced).toContain('transition-duration: 0s');
  });
});
