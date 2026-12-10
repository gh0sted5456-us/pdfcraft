const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const context = vm.createContext({URL, TextDecoder});
vm.runInContext(fs.readFileSync(`${__dirname}/common.js`, 'utf8'), context);
const runic = context.RunicBrowser;
(async () => {
  const event = () => ({listeners: [], addListener(fn) { this.listeners.push(fn); }, removeListener(fn) { this.listeners = this.listeners.filter(value => value !== fn); }});
  let origins = [];
  const headers = event();
  headers.addListener = function(fn, filter) { this.listeners.push(fn); this.urls = Array.from(filter.urls); };
  const api = {
    runtime: {onInstalled: event(), onMessage: event()},
    action: {onClicked: event()}, contextMenus: {onClicked: event()}, tabs: {onRemoved: event()},
    webRequest: {onHeadersReceived: headers},
    permissions: {getAll: async () => ({origins: [...origins]}), onAdded: event(), onRemoved: event()}
  };
  const background = vm.createContext({chrome: api, console});
  vm.runInContext(fs.readFileSync(`${__dirname}/background.js`, 'utf8'), background);
  const settled = () => new Promise(resolve => setImmediate(resolve));
  await settled();
  assert.equal(headers.listeners.length, 0, 'Fresh install must not observe hosts without a grant');
  origins = ['https://example.test/*', 'file:///*'];
  api.permissions.onAdded.listeners.forEach(fn => fn());
  await settled();
  assert.deepEqual(headers.urls, ['https://example.test/*']);
  assert.equal(headers.listeners.length, 1);
  origins = [];
  api.permissions.onRemoved.listeners.forEach(fn => fn());
  await settled();
  assert.equal(headers.listeners.length, 0, 'Revoking the last host must stop observing');
  origins = ['https://stale.test/*'];
  api.permissions.onAdded.listeners[0]();
  origins = [];
  api.permissions.onRemoved.listeners[0]();
  await settled();
  assert.equal(headers.listeners.length, 0, 'An obsolete permission refresh must not reinstall its listener');
  origins = ['http://example.test/*'];
  vm.runInContext(fs.readFileSync(`${__dirname}/background.js`, 'utf8'), vm.createContext({chrome: api, console}));
  await settled();
  assert.deepEqual(headers.urls, origins, 'Worker startup must restore existing host grants');
  for (const url of ['file:///secret.pdf', 'javascript:alert(1)', 'data:application/pdf,hi', 'https://user:password@example.test/x.pdf', 'chrome://settings']) {
    assert.throws(() => runic.sourceUrl(url));
  }
  assert.equal(runic.sourceUrl('https://example.test/a.pdf?token=abc#page=2').href, 'https://example.test/a.pdf?token=abc');
  const pdf = {type: 'main_frame', method: 'GET', tabId: 2, statusCode: 200, responseHeaders: [{name: 'Content-Type', value: 'application/pdf; charset=binary'}]};
  assert.equal(runic.pdfResponse(pdf), true);
  for (const patch of [{method: 'POST'}, {type: 'sub_frame'}, {statusCode: 302}, {tabId: -1}, {responseHeaders: [...pdf.responseHeaders, {name: 'Content-Disposition', value: 'attachment; filename="a.pdf"'}]}]) {
    assert.equal(runic.pdfResponse({...pdf, ...patch}), false);
  }
  const bytes = new TextEncoder().encode('%PDF-1.7\n test');
  assert.deepEqual(Array.from(await runic.readPdf(new Response(bytes))), Array.from(bytes));
  await assert.rejects(runic.readPdf(new Response('<html>login</html>')), /not return a PDF/);
  await assert.rejects(runic.readPdf(new Response(bytes), 4), /memory limit/);
  await assert.rejects(runic.readPdf(new Response('', {headers: {'content-length': '999'}}), 4), /memory limit/);
  assert.equal(runic.filename('../../a\\b:bad?.pdf'), 'b_bad_.pdf');
  assert.equal(runic.filename('..'), 'document.pdf');
  assert.equal(runic.filename('CON.pdf'), '_CON.pdf');
  assert.equal(runic.filename('a.pdf. '), 'a.pdf');
  assert.equal(runic.sitePattern(runic.sourceUrl('https://example.test:8443/a.pdf')), 'https://example.test/*');
  console.log('Runic browser boundary checks passed: optional host lifecycle, schemes, credentials, PDF routing, attachments, streamed size cap, login response, filename.');
})().catch(error => { console.error(error); process.exitCode = 1; });
