// geckodriver must be running with --allow-system-access; uses only the supplied isolated profile.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const [binary, zip, output, fixture] = process.argv.slice(2);
if (!binary || !zip || !output || !fixture) throw new Error('Supply Firefox binary, ZIP, isolated output and fixture PDF.');
fs.mkdirSync(path.join(output, 'profile'), {recursive: true});
const endpoint = 'http://127.0.0.1:4447';
let session;
async function request(method, route, body) {
  const response = await fetch(endpoint + route, {method, headers: {'Content-Type': 'application/json'}, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(60000)});
  const result = await response.json();
  if (result.value?.error) throw new Error(`${result.value.error}: ${result.value.message}`);
  return result.value;
}
const call = (route, body) => request('POST', `/session/${session}${route}`, body);
const evaluate = script => call('/execute/sync', {script, args: []});
const asyncEvaluate = expression => call('/execute/async', {script: `const done=arguments[arguments.length-1]; Promise.resolve(${expression}).then(done,e=>done({error:e.message}));`, args: []});
async function until(fn, name) { const end = Date.now() + 90000; let error; while (Date.now() < end) { try { const value = await fn(); if (value) return value; } catch (caught) { error = caught; } await new Promise(r => setTimeout(r,300)); } throw new Error(`Timed out: ${name} ${error?.message || ''}`); }
(async () => {
  try {
    const created = await request('POST', '/session', {capabilities: {alwaysMatch: {browserName: 'firefox', 'moz:firefoxOptions': {binary, args: ['-headless','-profile',path.join(output,'profile')], prefs: {'browser.download.dir':path.join(output,'downloads'),'browser.download.folderList':2,'browser.download.useDownloadDir':true}}}}});
    session = created.sessionId;
    await call('/timeouts', {script: 30000, pageLoad: 60000});
    await call('/moz/addon/install', {path: zip, temporary: true});
    await call('/moz/context', {context: 'chrome'});
    const uuid = await evaluate('return JSON.parse(Services.prefs.getStringPref("extensions.webextensions.uuids"))["runic-pdf@gh0sted5456-us"]');
    assert.ok(uuid, 'temporary addon was not registered');
    await call('/moz/context', {context: 'content'});
    await call('/url', {url: `moz-extension://${uuid}/viewer.html?control=1`});
    await until(() => evaluate('return typeof window.pdfcraft?.docInspect === "function" && document.querySelector("#open")?.disabled===false'), 'Runic ready');
    const input = await call('/element', {using:'css selector',value:'#file'});
    await call(`/element/${input['element-6066-11e4-a52e-4f735466cecf']}/value`, {text: path.resolve(fixture)});
    const state = await until(async () => { const state = await asyncEvaluate('window.pdfcraft.docInspect()'); return JSON.stringify(state).includes(path.basename(fixture)) && state; }, 'PDF open');
    fs.writeFileSync(path.join(output,'opened.json'),JSON.stringify(state,null,2));
    const edit = await asyncEvaluate('window.pdfcraft.execute("page.rotate")');
    assert.equal(edit.ran, 'page.rotate');
    fs.writeFileSync(path.join(output,'edited.json'),JSON.stringify(await asyncEvaluate('window.pdfcraft.docInspect()'),null,2));
    fs.writeFileSync(path.join(output,'accessibility.json'),JSON.stringify(await asyncEvaluate('window.pdfcraft.uiInspect()'),null,2));
    const screenshot = await request('GET',`/session/${session}/screenshot`);
    fs.writeFileSync(path.join(output,'editor.png'),Buffer.from(screenshot,'base64'));
    const automatic = await asyncEvaluate('browser.storage.local.get("automatic")');
    assert.ok(!automatic.automatic);
    console.log('Firefox passed: unsigned temporary install, CSP/WASM startup, local PDF open, rotate, accessibility inspection, screenshot, automatic opening off. Native Save As dialog remains a manual check.');
  } finally { if (session) await request('DELETE', `/session/${session}`).catch(() => {}); }
})().catch(error => { console.error(error); process.exitCode = 1; });
