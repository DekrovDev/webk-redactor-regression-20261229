import {readFileSync, writeFileSync} from 'node:fs';
import {expect, test} from '@playwright/test';
import {getSentGroups, preparePopupSandbox} from './popupSandbox.helpers';

test.use({viewport: {width: 1280, height: 800}, video: 'on', reducedMotion: 'reduce'});

test('uses the Draw tab to redact and send an attachment', async({page}) => {
  test.setTimeout(180_000);
  await preparePopupSandbox(page, false, {a11y: true, timeout: 80_000});
  const picture = readFileSync('/fixture/sample.png').toString('base64');
  await page.evaluate((data) => {
    void (async() => {
      const {default: open} = await window.e2eImport('/src/components/popups/newMedia.tsx');
      const {chatStub} = await window.e2eImport('/src/components/popupSandbox/fixtures.ts');
      const {useMockManagers} = await window.e2eImport('/src/components/popupSandbox/environment.ts');
      const {makeSendingChat} = await window.e2eImport('/src/components/popupSandbox/stories/misc.ts');
      const {default: i18n} = await window.e2eImport('/src/lib/langPack.ts');
      for(const key of i18n.strings.keys()) {
        if(key.startsWith('MediaEditor.Redaction.')) i18n.strings.delete(key);
      }
      useMockManagers();
      const bytes = Uint8Array.from(atob(data), (character) => character.charCodeAt(0));
      open(makeSendingChat(chatStub), [new File([bytes], 'synthetic-original.png', {type: 'image/png'})], 'media');
    })();
  }, picture);
  const composer = page.locator('.popup-new-media.active');
  const send = composer.locator('.simple-message-input-confirm');
  await composer.locator('.popup-item-media img').first().hover();
  await page.locator('.popup-item-media-action-menu').last().getByRole('button', {name: 'Edit', exact: true}).click();

  const editor = page.locator('.media-editor__overlay');
  await expect(editor).toHaveAttribute('aria-busy', 'false', {timeout: 15_000});
  await editor.getByRole('tab', {name: 'Draw', exact: true}).click();
  const redact = editor.getByRole('button', {name: 'Hide personal data', exact: true});
  await expect(redact).toBeEnabled();
  const toolRow = await redact.evaluate((row) => {
    const previous = row.previousElementSibling!;
    const next = row.nextElementSibling!;
    return {
      previous: previous.textContent?.trim(),
      next: next.textContent?.trim(),
      height: row.getBoundingClientRect().height,
      neighborHeight: previous.getBoundingClientRect().height,
      alignment: getComputedStyle(row).alignItems
    };
  });
  expect(toolRow).toEqual({previous: 'Blur', next: 'Eraser', height: 48, neighborHeight: 48, alignment: 'center'});
  await redact.focus();
  await page.waitForTimeout(650);
  await redact.press('Enter');
  await expect(editor.getByRole('status')).toHaveText('Masks applied', {timeout: 60_000});
  const maskCanvas = editor.locator('.media-editor__redaction-canvas');
  await expect(maskCanvas).toBeVisible();
  await page.waitForTimeout(750);
  await page.screenshot({path: '/scratch/evidence/native-draw.jpg', type: 'jpeg', quality: 87});
  await editor.getByRole('button', {name: 'Undo', exact: true}).click();
  await expect(maskCanvas).toHaveCount(0);
  await editor.getByRole('button', {name: 'Redo', exact: true}).click();
  await expect(maskCanvas).toBeVisible();
  const done = editor.locator('.media-editor__finish-button');
  await expect(done).toBeEnabled();
  await done.click();
  await expect(editor).toHaveCount(0, {timeout: 18_000});
  await expect(send).toBeEnabled();
  await page.waitForTimeout(650);
  await page.evaluate(() => window.popupSandbox.calls().splice(0));
  await send.click();
  const [group] = await getSentGroups(page, 1);
  expect(group.files).toHaveLength(1);
  expect(group.files[0].name).toMatch(/\.jpg$/);

  const result = await page.evaluate(async() => {
    const sent = window.popupSandbox.calls().find((call) =>
      call.manager === 'appMessagesManager' && call.method === 'sendGrouped');
    const file = (sent!.args[0] as {sendFileDetails: {file: File}[]}).sendFileDetails[0].file;
    const bitmap = await createImageBitmap(file);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d')!;
    context.drawImage(bitmap, 0, 0);
    const points = [[400, 360], [775, 360], [1100, 360], [1000, 620]];
    const pixels = points.map(([x, y]) => Array.from(context.getImageData(
      Math.round(x * bitmap.width / 1320), Math.round(y * bitmap.height / 862), 1, 1
    ).data));
    const payload = await canvas.convertToBlob({type: 'image/png'});
    return {pixels, file: Array.from(new Uint8Array(await payload.arrayBuffer()))};
  });
  for(const pixel of result.pixels.slice(0, 3)) {
    expect(pixel[0]).toBeLessThan(45);
    expect(pixel[1]).toBeLessThan(45);
    expect(pixel[2]).toBeLessThan(65);
  }
  expect(result.pixels[3][0]).toBeGreaterThan(220);
  writeFileSync('/scratch/evidence/mock-send-payload.png', Buffer.from(result.file));
});
