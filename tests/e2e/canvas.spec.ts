import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { copy, interpolate } from '@/lib/copy';
import { createBlankApp, loginWithMagicLink, uniqueEmail } from './helpers';

function artboard(page: Page): Locator {
  return page.locator('[data-canvas-artboard="true"]');
}

function inspector(page: Page): Locator {
  return page.locator('aside[aria-label="Atur"]');
}

function leftDock(page: Page): Locator {
  return page.locator('aside[aria-label="Panel editor"]');
}

function statusLocator(page: Page): Locator {
  return page.locator('header').getByRole('status');
}

async function waitSaved(page: Page): Promise<void> {
  await expect(statusLocator(page)).toHaveText(copy.canvas.topbar.saved, { timeout: 8_000 });
}

async function insertFromPalette(page: Page, description: string): Promise<void> {
  const palette = page.getByTestId('palette-panel');
  const button = palette.locator('button').filter({ hasText: description }).first();
  await button.scrollIntoViewIfNeeded();
  await button.click();
}

async function openLeftTab(page: Page, label: string): Promise<void> {
  await leftDock(page).getByRole('button', { name: label, exact: true }).click();
}

/** Removes the default starter section so each test starts from an empty page. */
async function clearCanvas(page: Page): Promise<void> {
  await expect(artboard(page).locator('[data-node-id]').first()).toBeVisible();
  await page.keyboard.press('Control+a');
  await expect(page.getByTestId('selection-toolbar')).toBeVisible();
  await page.keyboard.press('Delete');
  await expect(artboard(page).locator('[data-node-id]')).toHaveCount(0);
}

async function pointerDrag(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 10, from.y + 6, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 14 });
  await page.mouse.up();
}

test.describe('v5 rich canvas interactions', () => {
  test('palette search, presets, and drag-and-drop insert onto the canvas', async ({ page }) => {
    await loginWithMagicLink(page, uniqueEmail('canvas-palette'));
    await createBlankApp(page);
    await clearCanvas(page);
    const palette = page.getByTestId('palette-panel');

    const search = palette.getByLabel(copy.canvas.palette.searchLabel);
    await search.fill('akordeon');
    await expect(palette.getByText(copy.canvas.components.accordion, { exact: true })).toBeVisible();
    await expect(
      palette.getByRole('button').filter({ hasText: copy.canvas.presets.hero.label }),
    ).toHaveCount(0);
    await search.fill('komponen-yang-tidak-ada-xyz');
    await expect(palette.getByText(copy.canvas.palette.emptyTitle)).toBeVisible();
    await palette.getByRole('button', { name: copy.canvas.palette.clearSearch }).click();

    // One-click preset inserts a complete editable subtree.
    const heroCard = palette
      .locator('button')
      .filter({ hasText: copy.canvas.presets.hero.label })
      .first();
    await heroCard.scrollIntoViewIfNeeded();
    await heroCard.click();
    await expect(
      artboard(page).getByRole('heading', {
        name: 'Wujudkan ide Anda jadi aplikasi yang bekerja.',
      }),
    ).toBeVisible();
    await expect(
      artboard(page).getByRole('button', { name: 'Mulai sekarang', exact: true }),
    ).toBeVisible();

    // Undo the preset insert in one step.
    await page.keyboard.press('Control+z');
    await expect(artboard(page).locator('[data-node-id]')).toHaveCount(0);

    // Drag a heading from the palette handle into the canvas.
    const handle = palette.getByRole('button', {
      name: interpolate(copy.canvas.palette.dragLabel, {
        name: copy.canvas.components.heading,
      }),
    });
    await handle.scrollIntoViewIfNeeded();
    const handleBox = await handle.boundingBox();
    const artboardBox = await artboard(page).boundingBox();
    expect(handleBox).not.toBeNull();
    expect(artboardBox).not.toBeNull();
    if (handleBox && artboardBox) {
      await pointerDrag(
        page,
        { x: handleBox.x + handleBox.width / 2, y: handleBox.y + handleBox.height / 2 },
        { x: artboardBox.x + artboardBox.width / 2, y: artboardBox.y + 64 },
      );
    }
    await expect(artboard(page).locator('[data-node-type="heading"]')).toHaveCount(1);
    await expect(inspector(page).getByLabel(copy.canvas.inspector.textLabel)).toBeVisible();
  });

  test('layers panel renames, reorders, duplicates, wraps, locks, hides, and deletes nodes', async ({
    page,
  }) => {
    await loginWithMagicLink(page, uniqueEmail('canvas-layers'));
    await createBlankApp(page);
    await clearCanvas(page);
    await insertFromPalette(page, copy.canvas.componentDescriptions.heading);
    await inspector(page).getByLabel(copy.canvas.inspector.textLabel).fill('Judul Pertama');
    await insertFromPalette(page, copy.canvas.componentDescriptions.text);
    await inspector(page).getByLabel(copy.canvas.inspector.bodyLabel).fill('Paragraf Pertama');

    await openLeftTab(page, copy.canvas.layers.tabLabel);
    const layers = page.getByTestId('layers-panel');
    const rows = layers.locator('[data-layer-row]');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText('Judul Pertama');
    await expect(rows.nth(1)).toContainText('Paragraf Pertama');

    const openMenu = async (title: string, last = false) => {
      const button = layers.getByRole('button', {
        name: interpolate(copy.canvas.layers.layerMenu, { name: title }),
      });
      await (last ? button.last() : button.first()).click();
      return layers.getByRole('menu');
    };

    // Rename the heading layer.
    await openMenu('Judul Pertama');
    await layers.getByRole('menuitem', { name: copy.canvas.layers.rename, exact: true }).click();
    await layers.getByLabel(copy.canvas.inspector.layerNameLabel).fill('Judul Kustom');
    await layers.getByRole('button', { name: copy.canvas.layers.renameApply }).click();
    await expect(rows.nth(0)).toContainText('Judul Kustom');

    // Reorder: move the paragraph up above the heading.
    await openMenu('Paragraf Pertama');
    await layers.getByRole('menuitem', { name: copy.canvas.layers.moveUp, exact: true }).click();
    await expect(rows.nth(0)).toContainText('Paragraf Pertama');
    await expect(rows.nth(1)).toContainText('Judul Kustom');

    // Duplicate the heading layer.
    await openMenu('Judul Kustom');
    await layers
      .getByRole('menuitem', { name: copy.canvas.layers.duplicate, exact: true })
      .click();
    await expect(rows).toHaveCount(3);

    // Wrap the paragraph in a Stack container.
    await openMenu('Paragraf Pertama');
    await layers
      .getByRole('menuitem', { name: copy.canvas.layers.wrapInStack, exact: true })
      .click();
    await expect(artboard(page).locator('[data-node-type="stack"]')).toHaveCount(1);
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(0)).toContainText(copy.canvas.components.stack);

    // Lock and hide the first heading via layer menu.
    await openMenu('Judul Kustom');
    await layers.getByRole('menuitem', { name: copy.canvas.layers.lock, exact: true }).click();
    await expect(layers.getByLabel(copy.canvas.layers.lockedBadge).first()).toBeVisible();
    await openMenu('Judul Kustom');
    await layers.getByRole('menuitem', { name: copy.canvas.layers.hide, exact: true }).click();
    await expect(layers.getByLabel(copy.canvas.layers.hiddenBadge).first()).toBeVisible();

    // Delete the unlocked duplicate.
    await openMenu('Judul Kustom', true);
    await layers.getByRole('menuitem', { name: copy.canvas.layers.delete, exact: true }).click();
    await expect(rows).toHaveCount(3);
    await expect(rows.filter({ hasText: 'Judul Kustom' })).toHaveCount(1);

    await waitSaved(page);
    await page.reload();
    await openLeftTab(page, copy.canvas.layers.tabLabel);
    await expect(page.getByTestId('layers-panel').locator('[data-layer-row]')).toHaveCount(3);
    await expect(artboard(page).locator('[data-node-type="stack"]')).toHaveCount(1);
  });

  test('free positioning drags with snap, resizes with handles, and nudge fields/keys agree', async ({
    page,
  }) => {
    await loginWithMagicLink(page, uniqueEmail('canvas-position'));
    await createBlankApp(page);
    await clearCanvas(page);
    await insertFromPalette(page, copy.canvas.componentDescriptions.heading);
    await inspector(page).getByLabel(copy.canvas.inspector.textLabel).fill('Judul Bebas');

    const heading = artboard(page).locator('[data-node-type="heading"]').first();
    await expect(heading).toBeVisible();
    const toolbar = page.getByTestId('selection-toolbar');
    await expect(toolbar).toBeVisible();
    await toolbar.getByRole('button', { name: copy.canvas.stage.positionFree, exact: true }).click();
    await expect(
      toolbar.getByRole('button', { name: copy.canvas.stage.makeFlow, exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');

    await inspector(page)
      .getByRole('button', { name: copy.canvas.inspector.tabPosition, exact: true })
      .click();
    const xField = inspector(page).getByLabel(copy.canvas.inspector.xLabel);
    const yField = inspector(page).getByLabel(copy.canvas.inspector.yLabel);
    const wField = inspector(page).getByLabel(copy.canvas.inspector.widthLabel);
    await expect(xField).toBeVisible();
    await xField.fill('48');
    await expect(xField).toHaveValue('48');
    const beforeDragY = Number(await yField.inputValue());
    const beforeResizeW = Number(await wField.inputValue());

    const zoomButton = page.locator('footer').getByTitle(copy.canvas.stage.zoomFit);
    const zoomLabel = await zoomButton.innerText();
    const zoomPercent = Number(/(\d+)%/.exec(zoomLabel)?.[1] ?? '100');
    const zoom = zoomPercent / 100;

    // Pointer drag on the canvas drag handle moves x/y with 8px snapping.
    const dragHandle = page.getByRole('button', {
      name: interpolate(copy.canvas.stage.nodeDragHandleLabel, {
        name: copy.canvas.components.heading,
      }),
    });
    await expect(dragHandle).toBeVisible();
    const dragBox = await dragHandle.boundingBox();
    expect(dragBox).not.toBeNull();
    if (dragBox) {
      await pointerDrag(
        page,
        { x: dragBox.x + dragBox.width / 2, y: dragBox.y + dragBox.height / 2 },
        {
          x: dragBox.x + dragBox.width / 2 + 48 * zoom,
          y: dragBox.y + dragBox.height / 2 + 32 * zoom,
        },
      );
    }
    const snapTo8 = (value: number) => Math.round(value / 8) * 8;
    await expect
      .poll(async () => Number(await xField.inputValue()))
      .toBe(snapTo8(48 + 48));
    expect(Number(await xField.inputValue())).toBe(snapTo8(48 + 48));
    const afterDragY = Number(await yField.inputValue());
    expect(afterDragY).toBe(snapTo8(beforeDragY + 32));

    // Pointer resize via the south-west handle grows the width with snapping.
    const resizeHandle = page.locator('[data-handle-dir="sw"]');
    await expect(resizeHandle).toBeVisible();
    const resizeBox = await resizeHandle.boundingBox();
    expect(resizeBox).not.toBeNull();
    if (resizeBox) {
      await pointerDrag(
        page,
        { x: resizeBox.x + resizeBox.width / 2, y: resizeBox.y + resizeBox.height / 2 },
        {
          x: resizeBox.x + resizeBox.width / 2 - 56 * zoom,
          y: resizeBox.y + resizeBox.height / 2,
        },
      );
    }
    await expect
      .poll(async () => Number(await wField.inputValue()))
      .toBe(snapTo8(beforeResizeW + 56));

    // Toolbar nudge buttons move 8px per click.
    const beforeNudge = Number(await xField.inputValue());
    const nudgeRight = toolbar.getByRole('button', {
      name: copy.canvas.stage.nudgeRight,
      exact: true,
    });
    await nudgeRight.click();
    await expect(xField).toHaveValue(String(beforeNudge + 8));

    // Keyboard arrows nudge 1px (10px with Shift) while the canvas has focus.
    await heading.click();
    await page.keyboard.press('ArrowLeft');
    await expect(xField).toHaveValue(String(beforeNudge + 7));
    await page.keyboard.press('Shift+ArrowDown');
    await expect(yField).toHaveValue(String(afterDragY + 10));

    // Numeric width field updates the rendered node.
    await wField.fill('240');
    await expect
      .poll(() => heading.evaluate((element) => getComputedStyle(element).width))
      .toBe('240px');
    await waitSaved(page);
    await page.reload();
    await heading.click();
    await inspector(page)
      .getByRole('button', { name: copy.canvas.inspector.tabPosition, exact: true })
      .click();
    await expect(inspector(page).getByLabel(copy.canvas.inspector.xLabel)).toHaveValue(
      String(beforeNudge + 7),
    );
    await expect(inspector(page).getByLabel(copy.canvas.inspector.widthLabel)).toHaveValue('240');
  });

  test('design tab applies typography, custom colors with contrast guardrail, and breakpoint overrides', async ({
    page,
  }) => {
    await loginWithMagicLink(page, uniqueEmail('canvas-design'));
    await createBlankApp(page);
    await clearCanvas(page);
    await insertFromPalette(page, copy.canvas.componentDescriptions.heading);
    await inspector(page).getByLabel(copy.canvas.inspector.textLabel).fill('Tipografi Uji');
    const heading = artboard(page).locator('[data-node-type="heading"]').first();
    const inspectorPanel = inspector(page);

    await inspectorPanel
      .getByRole('button', { name: copy.canvas.inspector.tabDesign, exact: true })
      .click();
    await page.getByRole('button', { name: copy.canvas.topbar.deviceMobile, exact: true }).click();
    const responsive = inspectorPanel.getByLabel(copy.canvas.inspector.sectionResponsive);
    await expect(responsive).toHaveValue('mobile');

    const fontSize = inspectorPanel.getByLabel(copy.canvas.inspector.fontSizeLabel);
    await fontSize.fill('40');
    await expect
      .poll(() => heading.evaluate((element) => getComputedStyle(element).fontSize))
      .toBe('40px');

    // Custom text/background colors via hex inputs + live contrast indicator.
    const textColorSelect = inspectorPanel.getByLabel(
      `${copy.canvas.inspector.colorLabel} — ${copy.canvas.inspector.colorTokenLabel}`,
    );
    await textColorSelect.selectOption({ label: copy.canvas.inspector.colorCustomOption });
    const textHex = textColorSelect
      .locator('xpath=..')
      .getByLabel(copy.canvas.inspector.hexColorLabel, { exact: true });
    await textHex.fill('#111111');
    await expect(inspectorPanel.getByText(/Kontras aman AA/)).toBeVisible();
    const bgColorSelect = inspectorPanel.getByLabel(
      `${copy.canvas.inspector.bgColorLabel} — ${copy.canvas.inspector.colorTokenLabel}`,
    );
    await bgColorSelect.selectOption({ label: copy.canvas.inspector.colorCustomOption });
    const bgHex = bgColorSelect
      .locator('xpath=..')
      .getByLabel(copy.canvas.inspector.hexColorLabel, { exact: true });
    await bgHex.fill('#111111');
    await expect(inspectorPanel.getByText(/Kontras rendah/)).toBeVisible();
    await expect
      .poll(() => heading.evaluate((element) => getComputedStyle(element).color))
      .toBe('rgb(17, 17, 17)');

    // Tablet override only affects the tablet breakpoint.
    await page.getByRole('button', { name: copy.canvas.topbar.deviceTablet, exact: true }).click();
    await responsive.selectOption('tablet');
    await fontSize.fill('48');
    await expect(
      inspectorPanel.getByText(copy.canvas.inspector.overrideActive, { exact: true }),
    ).toBeVisible();
    await expect
      .poll(() => heading.evaluate((element) => getComputedStyle(element).fontSize))
      .toBe('48px');

    await page.getByRole('button', { name: copy.canvas.topbar.deviceMobile, exact: true }).click();
    await expect
      .poll(() => heading.evaluate((element) => getComputedStyle(element).fontSize))
      .toBe('40px');
    await page.getByRole('button', { name: copy.canvas.topbar.deviceTablet, exact: true }).click();
    await expect
      .poll(() => heading.evaluate((element) => getComputedStyle(element).fontSize))
      .toBe('48px');
    await expect(responsive).toHaveValue('tablet');

    await inspectorPanel
      .getByRole('button', { name: copy.canvas.inspector.resetBreakpoint, exact: true })
      .click();
    await expect
      .poll(() => heading.evaluate((element) => getComputedStyle(element).fontSize))
      .toBe('40px');
    await waitSaved(page);
    await page.reload();
    await expect
      .poll(() =>
        artboard(page)
          .locator('[data-node-type="heading"]')
          .first()
          .evaluate((element) => getComputedStyle(element).fontSize),
      )
      .toBe('40px');
  });

  test('theme quick switch, brand overrides with contrast warning, reset, and persistence', async ({
    page,
  }) => {
    await loginWithMagicLink(page, uniqueEmail('canvas-theme'));
    await createBlankApp(page);
    await clearCanvas(page);
    await insertFromPalette(page, copy.canvas.componentDescriptions.heading);
    const themeDocument = artboard(page).locator('[data-theme]').first();
    const quickTheme = page.locator('header').getByLabel(copy.canvas.topbar.themeQuickLabel);
    await expect(quickTheme).toHaveValue('light');

    await quickTheme.selectOption('paper');
    await expect(artboard(page).locator('[data-theme="paper"]')).toHaveCount(1);
    await waitSaved(page);

    // Deselect and open the theme builder from the page inspector.
    await artboard(page).click({ position: { x: 4, y: 4 } });
    const inspectorPanel = inspector(page);
    await inspectorPanel.getByText(copy.canvas.inspector.sectionTheme, { exact: true }).click();
    const presets = inspectorPanel.getByRole('group', { name: copy.canvas.theme.basePresetLabel });
    await expect(
      presets.getByRole('button', { name: copy.canvas.theme.paper, exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');

    await inspectorPanel
      .getByLabel(copy.canvas.theme.bgColor, { exact: true })
      .fill('#FFFFFF');
    await inspectorPanel
      .getByLabel(copy.canvas.theme.textColor, { exact: true })
      .fill('#FFFFFF');
    await expect(inspectorPanel.getByText(copy.canvas.theme.contrastWarning)).toBeVisible();

    await inspectorPanel
      .getByRole('button', { name: new RegExp(copy.canvas.theme.resetCustom) })
      .click();
    await expect(inspectorPanel.getByText(copy.canvas.theme.contrastWarning)).toBeHidden();

    await inspectorPanel
      .getByLabel(copy.canvas.theme.primaryColor, { exact: true })
      .fill('#1E6B4B');
    await expect
      .poll(() =>
        themeDocument.evaluate((element) =>
          getComputedStyle(element).getPropertyValue('--color-primary').trim(),
        ),
      )
      .toBe('#1E6B4B');
    await waitSaved(page);
    await page.reload();
    await expect(artboard(page).locator('[data-theme="paper"]')).toHaveCount(1);
    await expect
      .poll(() =>
        artboard(page)
          .locator('[data-theme]')
          .first()
          .evaluate((element) => getComputedStyle(element).getPropertyValue('--color-primary').trim()),
      )
      .toBe('#1E6B4B');
  });

  test('inline edit, multi-select align, duplicate/copy/paste/delete with undo', async ({ page }) => {
    await loginWithMagicLink(page, uniqueEmail('canvas-shortcuts'));
    await createBlankApp(page);
    await clearCanvas(page);
    await insertFromPalette(page, copy.canvas.componentDescriptions.heading);
    await inspector(page).getByLabel(copy.canvas.inspector.textLabel).fill('Judul A');
    await insertFromPalette(page, copy.canvas.componentDescriptions.heading);
    await inspector(page).getByLabel(copy.canvas.inspector.textLabel).fill('Judul B');
    const headings = artboard(page).locator('[data-node-type="heading"]');
    await expect(headings).toHaveCount(2);

    // Inline edit via double click; Enter commits, undo restores previous text.
    await headings.nth(0).dblclick();
    const inlineEditor = artboard(page).locator('textarea');
    await expect(inlineEditor).toBeVisible();
    await inlineEditor.fill('Judul Diubah');
    await inlineEditor.press('Enter');
    await expect(inlineEditor).toBeHidden();
    await expect(artboard(page).getByRole('heading', { name: 'Judul Diubah' })).toBeVisible();
    await page.keyboard.press('Control+z');
    await expect(artboard(page).getByRole('heading', { name: 'Judul A' })).toBeVisible();

    // Escape cancels an inline edit without committing.
    await headings.nth(0).dblclick();
    await inlineEditor.fill('Batal Simpan');
    await inlineEditor.press('Escape');
    await expect(inlineEditor).toBeHidden();
    await expect(artboard(page).getByRole('heading', { name: 'Judul A' })).toBeVisible();

    // Multi-select in flow, then position both free in one step (keeps measured layout).
    const toolbar = page.getByTestId('selection-toolbar');
    await headings.nth(0).click();
    await headings.nth(1).click({ modifiers: ['Shift'] });
    await expect(
      toolbar.getByText(interpolate(copy.canvas.stage.multiSelected, { count: 2 })),
    ).toBeVisible();
    await toolbar
      .getByRole('button', { name: copy.canvas.stage.positionFree, exact: true })
      .click();
    await expect(
      toolbar.getByRole('button', { name: copy.canvas.stage.makeFlow, exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');

    // Align tops via toolbar, then undo the align so nodes are separated again.
    await toolbar.getByRole('button', { name: copy.canvas.stage.alignTop, exact: true }).click();
    await expect
      .poll(async () => {
        const first = await headings.nth(0).boundingBox();
        const second = await headings.nth(1).boundingBox();
        return Math.abs((first?.y ?? 0) - (second?.y ?? 0));
      })
      .toBeLessThanOrEqual(1);
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Escape');
    await expect(toolbar).toBeHidden();

    // Duplicate, copy, paste, delete, and undo via keyboard on the selected node.
    await headings.nth(0).click();
    await page.keyboard.press('Control+d');
    await expect(headings).toHaveCount(3);
    await page.keyboard.press('Control+c');
    await page.keyboard.press('Control+v');
    await expect(headings).toHaveCount(4);
    await page.keyboard.press('Delete');
    await expect(headings).toHaveCount(3);
    await page.keyboard.press('Control+z');
    await expect(headings).toHaveCount(4);
    await page.keyboard.press('Control+z');
    await expect(headings).toHaveCount(3);
    await waitSaved(page);
    await page.reload();
    await expect(artboard(page).locator('[data-node-type="heading"]')).toHaveCount(3);
  });

  test('canvas toolbar toggles grid, snap, rulers, and zoom controls', async ({ page }) => {
    await loginWithMagicLink(page, uniqueEmail('canvas-toolbar'));
    await createBlankApp(page);
    await clearCanvas(page);
    const footer = page.locator('footer');

    const gridButton = footer.getByRole('button', { name: copy.canvas.stage.gridLabel });
    await expect(gridButton).toHaveAttribute('aria-pressed', 'false');
    await gridButton.click();
    await expect(gridButton).toHaveAttribute('aria-pressed', 'true');

    const snapButton = footer.getByRole('button', { name: copy.canvas.stage.snapLabel });
    await expect(snapButton).toHaveAttribute('aria-pressed', 'true');
    await snapButton.click();
    await expect(snapButton).toHaveAttribute('aria-pressed', 'false');

    const rulersButton = footer.getByRole('button', { name: copy.canvas.stage.rulersLabel });
    await expect(rulersButton).toHaveAttribute('aria-pressed', 'true');
    await rulersButton.click();
    await expect(rulersButton).toHaveAttribute('aria-pressed', 'false');

    const zoomLabel = footer.getByTitle(copy.canvas.stage.zoomFit);
    const beforeZoom = await zoomLabel.innerText();
    await footer.getByRole('button', { name: copy.canvas.stage.zoomIn }).click();
    await expect.poll(() => zoomLabel.innerText()).not.toBe(beforeZoom);
    const zoomedIn = await zoomLabel.innerText();
    await footer.getByRole('button', { name: copy.canvas.stage.zoomOut }).click();
    await expect.poll(() => zoomLabel.innerText()).toBe(beforeZoom);
    expect(zoomedIn).not.toBe(beforeZoom);
  });
});
