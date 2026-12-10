const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const context = vm.createContext({URL, TextDecoder});
vm.runInContext(fs.readFileSync(`${__dirname}/common.js`, 'utf8'), context);
const runic = context.RunicBrowser;
(async () => {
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
  console.log('Runic browser boundary checks passed: schemes, credentials, PDF routing, attachments, streamed size cap, login response, filename.');
})().catch(error => { console.error(error); process.exitCode = 1; });
