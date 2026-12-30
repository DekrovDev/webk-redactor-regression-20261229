import {writeFileSync} from 'node:fs';
import {expect, test} from '@playwright/test';
import {getSentGroups, preparePopupSandbox} from './popupSandbox.helpers';

test.use({
  viewport: {width: 1280, height: 800},
  video: {mode: 'on', size: {width: 1280, height: 800}},
  reducedMotion: 'reduce'
});

test('records redaction of a fictional Web K conversation', async({page}) => {
  test.setTimeout(150_000);
  await preparePopupSandbox(page, false, {a11y: true, timeout: 65_000});
  await page.evaluate(() => {
    const chat = document.createElement('main');
    chat.className = 'redaction-demo-chat';
    chat.dataset.testid = 'fictional-chat';
    chat.innerHTML = `
      <style>
        .redaction-demo-chat { position:fixed; inset:50% auto auto 50%; transform:translate(-50%,-50%); width:880px; height:616px; display:flex; flex-direction:column; overflow:hidden; background:linear-gradient(130deg,#d9e8dd,#c6dedb 55%,#cfdced); color:#17212b; font:22px/1.26 system-ui,sans-serif; text-align:left; border-radius:15px; }
        .redaction-demo-header { height:78px; box-sizing:border-box; display:flex; align-items:center; gap:15px; padding:0 24px; background:#fff; }
        .redaction-demo-avatar { display:grid; place-items:center; width:48px; height:48px; flex:none; background:#298bd1; border-radius:50%; color:#fff; font-weight:650; }
        .redaction-demo-header b, .redaction-demo-header small { display:block; }
        .redaction-demo-header small, .redaction-demo-composer { color:#526778; font-size:15px; }
        .redaction-demo-messages { display:flex; flex:1; flex-direction:column; min-height:0; justify-content:flex-start; gap:9px; padding:16px 36px; overflow:hidden; }
        .redaction-demo-date { align-self:center; font-size:14px; font-weight:600; padding:4px 12px; border-radius:20px; background:#f0f8f3; color:#486258; }
        .redaction-demo-message { align-self:flex-start; background:#fff; border-radius:14px 14px 14px 4px; padding:10px 14px; }
        .redaction-demo-message.outgoing { align-self:flex-end; background:#e4ffc9; border-radius:14px 14px 4px 14px; }
        .redaction-demo-message time { font-size:12px; color:#506e62; margin-inline-start:8px; }
        .redaction-demo-composer { margin:0 35px 17px; padding:13px 18px; border-radius:16px; background:#fff; }
        .redaction-demo-composer button { border:0; background:none; color:#267cba; cursor:pointer; padding:0 12px 0 0; font:inherit; }
        .redaction-demo-chat.is-sent .redaction-demo-message:not([data-sent-photo]), .redaction-demo-chat.is-sent .redaction-demo-date { display:none; }
        .redaction-demo-chat.is-sent .redaction-demo-messages { justify-content:center; }
        .redaction-demo-message[data-sent-photo] { padding:5px; }
        .redaction-demo-message[data-sent-photo] img { display:block; width:590px; height:auto; border-radius:9px; }
      </style>
      <header class="redaction-demo-header">
        <span class="redaction-demo-avatar">JL</span>
        <span><b>Jamie Lee</b><small>Demo chat</small></span>
      </header>
      <section class="redaction-demo-messages" aria-label="Fictional messages">
        <span class="redaction-demo-date">Today</span>
        <div class="redaction-demo-message outgoing">Where should I send the workshop details?<time>14:08</time></div>
        <div class="redaction-demo-message">Email: <span data-demo-secret>jamie@example.com</span><time>14:09</time></div>
        <div class="redaction-demo-message">Phone: <span data-demo-secret>+1 (202) 555-0147</span><time>14:09</time></div>
        <div class="redaction-demo-message">Telegram: <span data-demo-secret>@jamie_demo</span><time>14:09</time></div>
        <div class="redaction-demo-message outgoing">Thanks! I’ll share the time and place with the group.<time>14:10</time></div>
      </section>
      <footer class="redaction-demo-composer">Message</footer>
    `;
    document.body.append(chat);
  });

  const chat = page.getByTestId('fictional-chat');
  const locations = await chat.evaluate((chat) => {
    const frame = chat.getBoundingClientRect();
    const points = Array.from(chat.querySelectorAll('[data-demo-secret]')).flatMap((element) => {
      const area = element.getBoundingClientRect();
      return [0.25, 0.5, 0.75].map((fraction) => [
        area.left - frame.left + area.width * fraction,
        area.top - frame.top + area.height * 0.55
      ]);
    });
    return {points, width: frame.width, height: frame.height};
  });
  const original = await chat.screenshot({scale: 'css'});
  await page.evaluate((data) => {
    const footer = document.querySelector('.redaction-demo-composer')!;
    const attach = document.createElement('button');
    attach.textContent = 'Attach screenshot';
    attach.onclick = () => {
      void (async() => {
        const {default: open} = await window.e2eImport('/src/components/popups/newMedia.tsx');
        const {chatStub} = await window.e2eImport('/src/components/popupSandbox/fixtures.ts');
        const {useMockManagers} = await window.e2eImport('/src/components/popupSandbox/environment.ts');
        const {makeSendingChat} = await window.e2eImport('/src/components/popupSandbox/stories/misc.ts');
        useMockManagers();
        const bytes = Uint8Array.from(atob(data), (character) => character.charCodeAt(0));
        open(makeSendingChat(chatStub), [new File([bytes], 'workshop-chat.png', {type: 'image/png'})], 'media');
      })();
    };
    footer.prepend(attach);
  }, original.toString('base64'));

  await page.waitForTimeout(1500);
  await page.getByRole('button', {name: 'Attach screenshot'}).click();
  const composer = page.locator('.popup-new-media.active');
  const send = composer.locator('.simple-message-input-confirm');
  await composer.locator('.popup-item-media img').first().hover();
  const edit = page.locator('.popup-item-media-action-menu').last().getByRole('button', {name: 'Edit', exact: true});
  await expect(edit).toBeVisible();
  await page.waitForTimeout(700);
  await edit.click();

  const editor = page.locator('.media-editor__overlay');
  await expect(editor).toHaveAttribute('aria-busy', 'false', {timeout: 15_000});
  await editor.getByRole('tab', {name: 'Draw', exact: true}).click();
  const redact = editor.getByRole('button', {name: 'Hide personal data', exact: true});
  await expect(redact).toBeEnabled();
  await redact.hover();
  await page.waitForTimeout(1200);
  await redact.click();
  await expect(editor.getByRole('status')).toHaveText('Masks applied', {timeout: 50_000});
  await expect(editor.locator('.media-editor__redaction-canvas')).toBeVisible();
  await page.waitForTimeout(2200);

  const done = editor.locator('.media-editor__finish-button');
  await expect(done).toBeEnabled();
  await done.click();
  await expect(editor).toHaveCount(0, {timeout: 18_000});
  await expect(send).toBeEnabled();
  await page.waitForTimeout(900);
  await page.evaluate(() => window.popupSandbox.calls().splice(0));
  await send.click();
  const [group] = await getSentGroups(page, 1);
  expect(group.files).toHaveLength(1);
  expect(group.files[0].name).toBe('workshop-chat.jpg');

  const result = await page.evaluate(async({points, width, height}) => {
    const sent = window.popupSandbox.calls().find((call) =>
      call.manager === 'appMessagesManager' && call.method === 'sendGrouped');
    const file = (sent!.args[0] as {sendFileDetails: {file: File}[]}).sendFileDetails[0].file;
    const bitmap = await createImageBitmap(file);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d')!;
    context.drawImage(bitmap, 0, 0);
    const pixels = [...points, [760, 20]].map(([x, y]) => Array.from(context.getImageData(
      Math.round(x * bitmap.width / width), Math.round(y * bitmap.height / height), 1, 1
    ).data));
    const payload = await canvas.convertToBlob({type: 'image/png'});

    const preview = document.createElement('div');
    preview.className = 'redaction-demo-message outgoing';
    preview.dataset.sentPhoto = '';
    const image = new Image();
    image.alt = 'Edited screenshot with personal details hidden';
    image.src = URL.createObjectURL(file);
    await image.decode();
    preview.append(image);
    const chat = document.querySelector('.redaction-demo-chat')!;
    chat.classList.add('is-sent');
    chat.querySelector('.redaction-demo-messages')!.append(preview);
    chat.querySelector('.redaction-demo-composer button')?.remove();

    return {pixels, file: Array.from(new Uint8Array(await payload.arrayBuffer()))};
  }, locations);
  for(const pixel of result.pixels.slice(0, -1)) {
    expect(pixel[0]).toBeLessThan(45);
    expect(pixel[1]).toBeLessThan(45);
    expect(pixel[2]).toBeLessThan(65);
  }
  expect(result.pixels.at(-1)?.[0]).toBeGreaterThan(220);
  await expect(page.getByRole('img', {name: 'Edited screenshot with personal details hidden'})).toBeVisible();
  writeFileSync('/scratch/evidence/mock-send-payload.png', Buffer.from(result.file));
  await page.waitForTimeout(2500);
});
