// Chrome for Testing only: grant one localhost origin in an isolated profile, then exercise real headers.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {CDP} = require('./cdp.cjs');
const [binary,bundle,output,fixture] = process.argv.slice(2);
if (!binary || !bundle || !output || !fixture) throw Error('Supply browser, bundle, isolated output and an owned fixture PDF.');
fs.mkdirSync(output,{recursive:true});
const pdf = fs.readFileSync(fixture);
const pause = ms => new Promise(resolve=>setTimeout(resolve,ms));
async function until(fn,name) {
  let last;
  for(let n=0;n<100;n++){try{const result=await fn();if(result)return result;}catch(error){last=error;}await pause(200);}
  throw Error(`Timed out: ${name} ${last?.message||''}`);
}
const server = http.createServer((request,response)=>{
  if(request.url==='/page') {
    response.setHeader('Content-Type','text/html');
    response.end('<!doctype html><title>Runic routing fixture</title><a id="attachment" href="/attachment">Download PDF</a><form method="post" action="/post"><button>Open PDF</button></form>');
    return;
  }
  response.setHeader('Content-Type','application/pdf');
  if(request.url==='/attachment')response.setHeader('Content-Disposition','attachment; filename="download.pdf"');
  response.end(pdf);
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base=`http://127.0.0.1:${server.address().port}`;
  const profile=path.join(output,'profile');
  const log=fs.openSync(path.join(output,'chrome.log'),'a');
  const child=spawn(binary,[`--user-data-dir=${profile}`,'--headless=new','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--enable-unsafe-swiftshader','--use-angle=swiftshader',`--load-extension=${bundle}`,`--disable-extensions-except=${bundle}`,'about:blank'],{windowsHide:true,stdio:['ignore',log,log]});
  const pages=[];
  let root;
  try {
    const port=await until(()=>{const file=path.join(profile,'DevToolsActivePort');return fs.existsSync(file)&&fs.readFileSync(file,'utf8').split('\n')[0];},'debugging port');
    const json=route=>fetch(`http://127.0.0.1:${port}${route}`,{signal:AbortSignal.timeout(10000)}).then(response=>response.json());
    root=new CDP((await json('/json/version')).webSocketDebuggerUrl);
    async function open(url) {
      const target=await(await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(url)}`,{method:'PUT',signal:AbortSignal.timeout(10000)})).json();
      const page=new CDP(target.webSocketDebuggerUrl);pages.push(page);
      await page.call('Runtime.enable');await page.call('Page.enable');
      return page;
    }
    const info=await open('chrome://extensions');
    const extension=await until(()=>info.evaluate('new Promise(r=>chrome.developerPrivate.getExtensionsInfo({includeDisabled:true},x=>r(x.find(v=>v.name==="Runic PDF"))))'),'Runic extension');
    const settings=await open(`chrome-extension://${extension.id}/options.html`);
    await until(()=>settings.evaluate('typeof chrome?.permissions?.request === "function"'),'permission API');
    const workerTarget=await until(async()=>(await json('/json/list')).find(target=>target.type==='service_worker'&&target.url.startsWith(`chrome-extension://${extension.id}/`)),'extension worker');
    const worker=new CDP(workerTarget.webSocketDebuggerUrl);pages.push(worker);
    await worker.call('Runtime.enable');
    await until(()=>worker.evaluate('typeof registerPdfObserver === "function"'),'observer initialized');
    assert.equal(await worker.evaluate('api.webRequest.onHeadersReceived.hasListener(observePdf)'),false,'Fresh install must not register an ungranted host filter');
    const errors=await info.evaluate(`new Promise(r=>chrome.developerPrivate.getExtensionsInfo({includeDisabled:true},x=>r(x.find(v=>v.id===${JSON.stringify(extension.id)}).runtimeErrors)))`);
    assert.deepEqual((errors||[]).filter(error=>/host permissions|webRequest API/i.test(error.message)),[],'Fresh install must have no host-permission warning');
    await info.evaluate(`chrome.developerPrivate.addHostPermission(${JSON.stringify(extension.id)},'http://127.0.0.1/*')`);
    assert.equal(await settings.evaluate('chrome.permissions.request({origins:["http://127.0.0.1/*"]})'),true);
    await settings.evaluate('chrome.storage.local.set({automatic:true})');
    const source=await open(base+'/document.pdf');
    const automaticUrl=await until(()=>source.evaluate('location.protocol==="chrome-extension:" && location.pathname==="/viewer.html" && location.href'),'automatic takeover after permission grant');
    assert.equal(new URL(automaticUrl).searchParams.get('source'),base+'/document.pdf');
    await until(()=>source.evaluate('/Opened document.pdf/.test(document.querySelector("#status")?.textContent)'),'remote PDF bytes opened');
    await source.evaluate('document.querySelector("#original").click()');
    await until(()=>source.evaluate('location.href==='+JSON.stringify(base+'/document.pdf')),'original viewer bypass');
    await source.call('Page.reload');
    await until(()=>source.evaluate('location.protocol==="chrome-extension:"'),'one-shot bypass consumed');
    const downloads=path.join(output,'downloads');fs.mkdirSync(downloads,{recursive:true});
    await root.call('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloads,eventsEnabled:true});
    const attachment=await open(base+'/page');
    await until(()=>attachment.evaluate('!!document.querySelector("#attachment")'),'attachment link');
    await attachment.evaluate('document.querySelector("#attachment").click()');
    await until(()=>fs.readdirSync(downloads).some(file=>file.endsWith('.pdf')),'native attachment download');
    assert.equal(await attachment.evaluate('location.protocol==="chrome-extension:"'),false);
    await attachment.evaluate('document.querySelector("form").submit()');
    await until(()=>attachment.evaluate('location.pathname==="/post"'),'POST PDF remains in browser');
    assert.equal(await attachment.evaluate('location.protocol==="chrome-extension:"'),false);
    assert.equal(await settings.evaluate('chrome.permissions.remove({origins:["http://127.0.0.1/*"]})'),true);
    await until(()=>worker.evaluate('!api.webRequest.onHeadersReceived.hasListener(observePdf)'),'observer removed after revocation');
    const revoked=await open(base+'/revoked.pdf');
    await until(()=>revoked.evaluate('document.readyState==="complete"'),'PDF after revocation');
    assert.equal(await revoked.evaluate('location.protocol'), 'http:', 'Revoked site must stay with the browser');
    const result={freshInstallNoWarning:true,automaticTakeover:true,remotePdfOpened:true,originalViewerBypass:true,oneShotBypass:true,attachmentDownloaded:true,postExcluded:true,revocationStopsObserver:true,siteAccess:'Only the owned localhost fixture; no normal browser profile or signing restrictions changed.'};
    fs.writeFileSync(path.join(output,'result.json'),JSON.stringify(result,null,2));
    console.log('Chrome routing passed: clean fresh install, optional grant/revocation, automatic PDF open, remote bytes, original-viewer bypass, attachment download and POST exclusion.');
  } finally {
    for(const page of pages)page.socket.close();
    if(root){await root.call('Browser.close').catch(()=>{});root.socket.close();}else child.kill();
    fs.closeSync(log);server.close();
  }
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
