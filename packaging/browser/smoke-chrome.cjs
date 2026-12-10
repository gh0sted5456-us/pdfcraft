// Isolated, dependency-free integration check. Arguments: browser.exe bundle output-directory.
const fs = require('node:fs');
const path = require('node:path');
const {spawn} = require('node:child_process');
const assert = require('node:assert/strict');
const {CDP} = require('./cdp.cjs');
const [browser, bundle, output] = process.argv.slice(2);
if (!browser || !bundle || !output) throw new Error('Supply browser, bundle and output directory.');
fs.mkdirSync(output, {recursive: true});
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(fn, name, timeout = 120000) {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) { try { const result = await fn(); if (result) return result; } catch (error) { last = error; } await delay(250); }
  throw new Error(`Timed out: ${name}${last ? ': ' + last.message : ''}`);
}
// Original generated fixture: one text page, no third-party content.
function fixture() {
  const stream = 'BT /F1 18 Tf 40 140 Td (Runic browser regression) Tj ET';
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>',`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>`,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',`<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`];
  let pdf = '%PDF-1.7\n'; const offsets = [0];
  objects.forEach((object, index) => { offsets.push(Buffer.byteLength(pdf)); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; });
  const start = Buffer.byteLength(pdf);
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  return Buffer.from(pdf);
}
(async () => {
  const profile = path.join(output, 'profile');
  const logs = fs.openSync(path.join(output, 'chrome.log'), 'a');
  const child = spawn(browser, [`--user-data-dir=${profile}`, '--headless=new','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--enable-unsafe-swiftshader','--use-angle=swiftshader',`--load-extension=${bundle}`,`--disable-extensions-except=${bundle}`,'about:blank'], {windowsHide: true, stdio: ['ignore',logs,logs]});
  let root, page;
  try {
    const port = await until(() => { const file = path.join(profile, 'DevToolsActivePort'); return fs.existsSync(file) && fs.readFileSync(file, 'utf8').split('\n')[0]; }, 'debugging port');
    const get = route => fetch(`http://127.0.0.1:${port}${route}`, {signal: AbortSignal.timeout(10000)}).then(response => response.json());
    root = new CDP((await get('/json/version')).webSocketDebuggerUrl);
    const infoTab = await (await fetch(`http://127.0.0.1:${port}/json/new?chrome://extensions`, {method: 'PUT', signal: AbortSignal.timeout(10000)})).json();
    const infoPage = new CDP(infoTab.webSocketDebuggerUrl);
    let extension;
    try {
      extension = await until(() => infoPage.evaluate('new Promise(r=>chrome.developerPrivate.getExtensionsInfo({includeDisabled:true,includeTerminated:true},x=>r(x.find(v=>v.name==="Runic PDF"))))'), 'installed Runic extension');
      assert.equal(extension.state, 'ENABLED');
    } finally { infoPage.socket.close(); await root.call('Target.closeTarget', {targetId: infoTab.id}); }
    const origin = `chrome-extension://${extension.id}`;
    console.log(`Testing Runic extension ${extension.id}`);
    const target = await (await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(origin + '/viewer.html?control=1')}`, {method: 'PUT', signal: AbortSignal.timeout(20000)})).json();
    page = new CDP(target.webSocketDebuggerUrl);
    await page.call('Runtime.enable');
    await until(() => page.evaluate('typeof window.pdfcraft?.docInspect === "function" && document.querySelector("#open")?.disabled === false'), 'Runic editor ready');
    const input = path.join(output, 'original.pdf'); fs.writeFileSync(input, fixture());
    const document = await page.call('DOM.getDocument');
    const node = await page.call('DOM.querySelector', {nodeId: document.root.nodeId, selector: '#file'});
    await page.call('DOM.setFileInputFiles', {nodeId: node.nodeId, files: [input]});
    const state = await until(async () => { const state = await page.evaluate('window.pdfcraft.docInspect()'); return JSON.stringify(state).includes('original.pdf') && state; }, 'open PDF');
    fs.writeFileSync(path.join(output, 'opened.json'), JSON.stringify(state, null, 2));
    const edit = await page.evaluate('window.pdfcraft.execute("page.rotate")');
    fs.writeFileSync(path.join(output, 'edit.json'), JSON.stringify(edit, null, 2));
    assert.ok(!JSON.stringify(edit).includes('"ok":false'), 'rotation command rejected');
    await root.call('Browser.setDownloadBehavior', {behavior: 'deny', eventsEnabled: true});
    await page.evaluate('window.pdfcraft.execute("file.save")');
    await until(() => page.evaluate('!document.querySelector("#retry").hidden && /cancel|interrupt|did not complete/i.test(document.querySelector("#status").textContent)'), 'cancelled save retained');
    fs.writeFileSync(path.join(output, 'cancelled-save.txt'), await page.evaluate('document.querySelector("#status").textContent'));
    const downloads = path.join(output, 'downloads'); fs.mkdirSync(downloads, {recursive: true});
    await root.call('Browser.setDownloadBehavior', {behavior: 'allow', downloadPath: downloads, eventsEnabled: true});
    await page.evaluate('document.querySelector("#retry").click()');
    const saved = await until(() => fs.readdirSync(downloads).find(file => file.endsWith('.pdf')), 'retried download');
    await until(() => page.evaluate('document.querySelector("#retry").hidden'), 'save completion');
    const bytes = fs.readFileSync(path.join(downloads, saved));
    assert.ok(bytes.subarray(0, 8).toString().startsWith('%PDF-'));
    assert.notDeepEqual(bytes, fixture(), 'edit did not change PDF');
    await page.call('DOM.setFileInputFiles', {nodeId: node.nodeId, files: [path.join(downloads, saved)]});
    await until(async () => JSON.stringify(await page.evaluate('window.pdfcraft.docInspect()')).includes(saved), 'reopen saved PDF');
    fs.writeFileSync(path.join(output, 'accessibility.json'), JSON.stringify(await page.call('Accessibility.getFullAXTree'), null, 2));
    fs.writeFileSync(path.join(output, 'ui-inspect.json'), JSON.stringify(await page.evaluate('window.pdfcraft.uiInspect()'), null, 2));
    const screenshot = await page.call('Page.captureScreenshot', {format: 'png'});
    fs.writeFileSync(path.join(output, 'editor.png'), Buffer.from(screenshot.data, 'base64'));
    const automatic = await page.evaluate('chrome.storage.local.get("automatic")');
    assert.ok(!automatic.automatic, 'automatic takeover must start disabled');
    console.log('Chrome passed: editor startup, local PDF open, rotate, cancelled save retained, retry/download, reopen, accessibility tree, automatic takeover off.');
  } finally {
    page?.socket.close();
    if (root) { await root.call('Browser.close').catch(() => {}); root.socket.close(); }
    else child.kill();
    fs.closeSync(logs);
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
