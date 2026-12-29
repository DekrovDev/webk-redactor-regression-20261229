import {readFileSync, writeFileSync} from 'node:fs';
import {expect, test} from '@playwright/test';
import {getSentGroups, preparePopupSandbox} from './popupSandbox.helpers';

test.use({viewport: {width: 1280, height: 800}, video: 'on', reducedMotion: 'reduce'});

test('sends the flattened screenshot through the attachment composer', async({page}) => {
  test.setTimeout(150_000);
  await preparePopupSandbox(page, false, {a11y: true, timeout: 60_000});
  const picture = readFileSync('/fixture/sample.png').toString('base64');
  await page.evaluate((data) => {
    void (async() => {
      const {default: open} = await window.e2eImport('/src/components/popups/newMedia.tsx');
      const {chatStub} = await window.e2eImport('/src/components/popupSandbox/fixtures.ts');
      const {useMockManagers} = await window.e2eImport('/src/components/popupSandbox/environment.ts');
      const {makeSendingChat} = await window.e2eImport('/src/components/popupSandbox/stories/misc.ts');
      useMockManagers();
      const bytes = Uint8Array.from(atob(data), (character) => character.charCodeAt(0));
      open(makeSendingChat(chatStub), [new File([bytes], 'synthetic-original.png', {type: 'image/png'})], 'media');
    })();
  }, picture);
  const composer = page.locator('.popup-new-media.active');
  const send = composer.locator('.simple-message-input-confirm');
  const openEditor = async() => {
    await composer.getByRole('button', {name: 'Media actions', exact: true}).first().press('Enter');
    await page.getByRole('menuitem', {name: 'Hide personal data', exact: true}).press('Enter');
    await expect(page.getByRole('dialog', {name: 'Hide personal data', exact: true})).toBeVisible();
    await expect(send).toBeDisabled();
  };
  await openEditor();
  await page.getByRole('button', {name: 'Cancel', exact: true}).click();
  await expect(page.locator('iframe[title="Hide personal data"]')).toHaveCount(0);
  await expect(send).toBeEnabled();

  await page.waitForTimeout(1000);
  await openEditor();
  const editor = page.frameLocator('iframe[title="Hide personal data"]');
  await expect(editor.getByText('3 areas selected', {exact: true})).toBeVisible({timeout: 30_000});
  await page.waitForTimeout(1900);
  await editor.getByRole('button', {name: 'Original', exact: true}).click();
  await page.waitForTimeout(1800);
  await editor.getByRole('button', {name: 'Preview', exact: true}).click();
  await editor.getByRole('button', {name: 'Review redacted image'}).click();
  await page.waitForTimeout(1800);
  await editor.getByRole('button', {name: 'Use redacted image'}).click();
  await expect(page.locator('iframe[title="Hide personal data"]')).toHaveCount(0);
  await expect(send).toBeEnabled();
  await page.waitForTimeout(1700);
  await page.evaluate(() => window.popupSandbox.calls().splice(0));
  await send.click();
  const [group] = await getSentGroups(page, 1);
  expect(group.files).toHaveLength(1);
  expect(group.files[0].name).toBe('screenshot-redacted.png');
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
    const blob = await canvas.convertToBlob({type: 'image/png'});
    return {pixels, file: Array.from(new Uint8Array(await blob.arrayBuffer()))};
  });
  for(const pixel of result.pixels.slice(0, 3)) {
    expect(pixel[0]).toBeLessThan(45);
    expect(pixel[1]).toBeLessThan(45);
    expect(pixel[2]).toBeLessThan(65);
  }
  expect(result.pixels[3][0]).toBeGreaterThan(220);
  writeFileSync('/scratch/evidence/mock-send-payload.png', Buffer.from(result.file));
  await page.waitForTimeout(1300);
});
