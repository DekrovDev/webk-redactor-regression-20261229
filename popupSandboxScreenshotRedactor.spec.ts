import {readFileSync, writeFileSync} from 'node:fs';
import {expect, test} from '@playwright/test';
import {getSentGroups, preparePopupSandbox} from './popupSandbox.helpers';

test.use({
  viewport: {width: 430, height: 884},
  video: {mode: 'on', size: {width: 430, height: 884}},
  hasTouch: true,
  deviceScaleFactor: 2,
  reducedMotion: 'reduce'
});

test('records mobile Web K redaction of a fictional conversation', async({page}) => {
  test.setTimeout(150_000);
  await preparePopupSandbox(page, false, {a11y: true, timeout: 65_000});
  await page.evaluate(() => {
    const chat = document.createElement('main');
    chat.className = 'redaction-demo-chat';
    chat.dataset.testid = 'fictional-chat';
    chat.innerHTML = `
      <style>
        .redaction-demo-chat { position:fixed; inset:0; display:flex; flex-direction:column; overflow:hidden; background:linear-gradient(148deg,#e1efd5,#c5ded5 50%,#b5cedf); color:#17212b; font:18px/1.24 system-ui,sans-serif; text-align:left; }
        .redaction-demo-header { min-height:68px; box-sizing:border-box; display:flex; align-items:center; gap:12px; padding:0 18px; background:#fff; }
        .redaction-demo-avatar { display:grid; place-items:center; width:43px; height:43px; flex:none; background:#298bd1; border-radius:50%; color:#fff; font-weight:650; }
        .redaction-demo-header b, .redaction-demo-header small { display:block; }
        .redaction-demo-header small, .redaction-demo-composer { color:#526778; font-size:15px; }
        .redaction-demo-messages { display:flex; flex:1; flex-direction:column; min-height:0; justify-content:flex-start; gap:9px; padding:14px 14px; overflow:hidden; }
        .redaction-demo-date { align-self:center; font-size:14px; font-weight:600; padding:4px 12px; border-radius:20px; background:#f0f8f3; color:#486258; }
        .redaction-demo-message { max-width:94%; align-self:flex-start; background:#fff; border-radius:14px 14px 14px 4px; padding:8px 11px; }
        .redaction-demo-message.outgoing { align-self:flex-end; background:#e4ffc9; border-radius:14px 14px 4px 14px; }
        .redaction-demo-message time { font-size:12px; color:#506e62; margin-inline-start:8px; }
        .redaction-demo-composer { margin:0 12px 20px; padding:13px 16px; border-radius:22px; background:#fff; }
        .redaction-demo-composer button { border:0; background:none; color:#267cba; cursor:pointer; padding:0 12px 0 0; font:inherit; }
        .redaction-demo-chat.is-sent .redaction-demo-message:not([data-sent-photo]), .redaction-demo-chat.is-sent .redaction-demo-date { display:none; }
        .redaction-demo-chat.is-sent .redaction-demo-messages { justify-content:center; }
        .redaction-demo-message[data-sent-photo] { padding:5px; }
        .redaction-demo-message[data-sent-photo] img { display:block; width:348px; max-width:100%; height:auto; border-radius:9px; }
        .redaction-demo-tap { position:fixed; z-index:2147483647; width:44px; height:44px; border:2px solid #fff; background:#fff2; box-shadow:0 0 0 1px #0f172a35; border-radius:50%; pointer-events:none; animation:redaction-demo-tap .46s ease-out both; }
        @keyframes redaction-demo-tap { from { opacity:.9; transform:translate(-50%,-50%) scale(.6); } to { opacity:0; transform:translate(-50%,-50%) scale(1.28); } }
      </style>
      <header class="redaction-demo-header">
        <span class="redaction-demo-avatar">JL</span>
        <span><b>Jamie Lee</b><small>Demo chat</small></span>
      </header>
      <section class="redaction-demo-messages" aria-label="Fictional messages">
        <span class="redaction-demo-date">Today</span>
        <div class="redaction-demo-message outgoing">Where should I send the details?<time>14:08</time></div>
        <div class="redaction-demo-message">Email: <span data-demo-secret>jamie@example.com</span><time>14:09</time></div>
        <div class="redaction-demo-message">Phone: <span data-demo-secret>+1 (202) 555-0147</span><time>14:09</time></div>
        <div class="redaction-demo-message">Telegram: <span data-demo-secret>@jamie_demo</span><time>14:09</time></div>
        <div class="redaction-demo-message outgoing">Thanks! I’ll forward the schedule.<time>14:10</time></div>
      </section>
      <footer class="redaction-demo-composer">Message</footer>
    `;
    document.body.append(chat);
    document.addEventListener('pointerdown', (event) => {
      const marker = document.createElement('span');
      marker.className = 'redaction-demo-tap';
      marker.style.left = event.clientX + 'px';
      marker.style.top = event.clientY + 'px';
      marker.addEventListener('animationend', () => marker.remove(), {once: true});
      document.body.append(marker);
    }, {capture: true});
  });

  const chat = page.getByTestId('fictional-chat');
  const locations = {width: 1080, height: 847, points: [
    [310, 467], [510, 467], [705, 467], [336, 568], [529, 568], [684, 568],
    [401, 668], [513, 668], [654, 668], [183, 54], [308, 54]
  ]};
  const original = readFileSync('/fixture/sample.png');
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
  await page.getByRole('button', {name: 'Attach screenshot'}).tap();
  const composer = page.locator('.popup-new-media.active');
  const send = composer.locator('.simple-message-input-confirm');
  await composer.getByRole('button', {name: 'Media actions'}).tap();
  const item = page.getByText('Hide personal data', {exact:true}).filter({visible:true}).last();
  await expect(item).toBeVisible({timeout:6000});
  await page.waitForTimeout(500);
  await item.tap();
  const editor = page.locator('dialog.screenshot-select');
  await expect(editor).toBeVisible();
  await expect(send).toBeDisabled();
  const status = editor.getByRole('status');
  await expect(status).toContainText('Hidden: 3', {timeout: 55_000});
  const canvas = editor.locator('canvas');
  const area = (await canvas.boundingBox())!;
  const x = (n: number) => area.x + area.width*n/1080;
  const y = (n: number) => area.y + area.height*n/847;
  await canvas.tap({position:{x:area.width*200/1080,y:area.height*54/847}});
  await expect(status).toContainText('Hidden: 4');
  await editor.getByRole('button',{name:'Undo'}).tap();
  await expect(status).toContainText('Hidden: 3');
  await editor.getByRole('button',{name:'Area'}).tap();
  await page.mouse.move(x(70),y(40));
  await page.mouse.down();
  await page.mouse.move(x(320),y(90),{steps:6});
  await page.mouse.up();
  await expect(status).toContainText('Hidden: 4');
  await editor.getByRole('button',{name:'Undo'}).tap();
  await editor.getByRole('button',{name:'Text',exact:true}).tap();
  await page.mouse.move(x(188),y(54));
  await page.mouse.down();
  for(let i=1;i<=20;i++) {
    await page.mouse.move(x(188+i*6.4),y(54));
    await page.waitForTimeout(28);
  }
  await page.mouse.up();
  await expect(status).toContainText('Hidden: 4');
  await page.waitForTimeout(1000);
  await editor.getByRole('button',{name:'Done'}).tap();
  await expect(editor).toHaveCount(0);
  await expect(send).toBeEnabled();
  await page.waitForTimeout(900);
  await page.evaluate(() => window.popupSandbox.calls().splice(0));
  await send.tap();
  const [group] = await getSentGroups(page, 1);
  expect(group.files).toHaveLength(1);
  expect(group.files[0].name).not.toBe('workshop-chat.png');

  const result = await page.evaluate(async({points, width, height}) => {
    const sent = window.popupSandbox.calls().find((call) =>
      call.manager === 'appMessagesManager' && call.method === 'sendGrouped');
    const file = (sent!.args[0] as {sendFileDetails: {file: File}[]}).sendFileDetails[0].file;
    const bitmap = await createImageBitmap(file);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d')!;
    context.drawImage(bitmap, 0, 0);
    const pixels = [...points].map(([x, y]) => Array.from(context.getImageData(
      Math.round(x * bitmap.width / width), Math.round(y * bitmap.height / height), 1, 1
    ).data));
    let light = 0;
    for(let i=740;i<824;i+=2) for(let j=550;j<597;j+=2) {
      if(context.getImageData(Math.round(i*bitmap.width/width), Math.round(j*bitmap.height/height), 1, 1).data[0]>82) light++;
    }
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

    return {pixels, light, file: Array.from(new Uint8Array(await payload.arrayBuffer()))};
  }, locations);
  for(const pixel of result.pixels) {
    expect(pixel[0]).toBeLessThan(45);
    expect(pixel[1]).toBeLessThan(45);
    expect(pixel[2]).toBeLessThan(65);
  }
  expect(result.light).toBeGreaterThan(8);
  await expect(page.getByRole('img', {name: 'Edited screenshot with personal details hidden'})).toBeVisible();
  writeFileSync('/scratch/evidence/mock-send-payload.png', Buffer.from(result.file));
  await page.waitForTimeout(2500);
});
