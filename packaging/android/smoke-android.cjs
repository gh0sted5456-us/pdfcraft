// Runs against the dedicated emulator only. No physical device or personal browser profile.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {CDP} = require('../browser/cdp.cjs');
const [adb, output, fixtureUrl] = process.argv.slice(2);
if (!adb || !output || !/^https:\/\/[a-z0-9/._:-]+$/i.test(fixtureUrl || '')) throw new Error('Supply owned adb, output directory and a shell-safe HTTPS test-fixture URL.');
fs.mkdirSync(output, {recursive: true});
const device = (...args) => execFileSync(adb, ['-s','emulator-5554',...args], {encoding:'utf8', windowsHide:true});
const pause = ms => new Promise(resolve => setTimeout(resolve,ms));
async function until(fn, name) { const end = Date.now()+90000; let last; while(Date.now()<end){try{const result=await fn();if(result)return result;}catch(error){last=error;}await pause(300);}throw Error(`Timed out: ${name} ${last?.message||''}`); }
function ui() { return device('exec-out','uiautomator','dump','/dev/tty'); }
function node(xml, predicate) {
  return [...xml.matchAll(/<node\b[^>]+>/g)].map(match => {
    const attributes = Object.fromEntries([...match[0].matchAll(/([\w-]+)="([^"]*)"/g)].map(a=>[a[1],a[2].replaceAll('&amp;','&')]));
    return attributes;
  }).find(predicate);
}
function tap(element) {
  assert.ok(element, 'Android control is missing');
  const [left,top,right,bottom] = element.bounds.match(/\d+/g).map(Number);
  device('shell','input','tap',String(Math.round((left+right)/2)),String(Math.round((top+bottom)/2)));
}
(async()=>{
  let page;
  try {
    device('shell','am','force-stop','us.gh0sted5456.runic');
    device('shell','am','start','-n','us.gh0sted5456.runic/.MainActivity');
    const pid = await until(()=>device('shell','pidof','us.gh0sted5456.runic').trim(),'app process');
    assert.match(pid,/^\d+$/);
    device('forward','tcp:9223',`localabstract:webview_devtools_remote_${pid}`);
    const target = await until(async()=>{const list=await(await fetch('http://127.0.0.1:9223/json/list')).json();return list[0];},'WebView debugging target');
    page = new CDP(target.webSocketDebuggerUrl);
    const state = () => page.evaluate('window.pdfcraft.docInspect()');
    await until(() => page.evaluate('typeof window.pdfcraft?.execute === "function" && document.querySelector("#open").disabled===false'), 'mobile startup');
    assert.equal((await state()).document_only,true);
    assert.equal((await state()).quick_tool,'hand','Android starts in Read so native swipes scroll');
    const deviceScaleFactor=await page.evaluate('devicePixelRatio');
    await page.call('Emulation.setDeviceMetricsOverride',{width:360,height:800,deviceScaleFactor,mobile:true});
    await pause(1000);
    fs.writeFileSync(path.join(output,'home-accessibility.json'),JSON.stringify(await page.call('Accessibility.getFullAXTree'),null,2));
    fs.writeFileSync(path.join(output,'home.png'),Buffer.from((await page.call('Page.captureScreenshot',{format:'png'})).data,'base64'));
    await page.evaluate('document.querySelector("#web").click()');
    let xml = ui(); tap(node(xml,n=>n.class==='android.widget.EditText'));
    device('shell','input','text',fixtureUrl);
    xml = ui(); tap(node(xml,n=>n['resource-id']==='android:id/button1' && n.text==='OPEN'));
    await until(async()=>{const s=await state();return s.documents.some(d=>d.active&&d.name==='form.pdf')&&s.active;},'HTTPS PDF open');
    await until(()=>page.evaluate('document.querySelector("#tools").hidden===false'),'document tools visible');
    await until(async()=>{
      const width=await page.evaluate('innerWidth');
      return Math.abs((await state()).window.width-width)<=1;
    },'canvas follows the settled phone viewport');
    const layout = await page.evaluate(`({width:innerWidth,overflow:document.body.scrollWidth>innerWidth,buttons:[...document.querySelectorAll('header button,nav button')].filter(b=>!b.hidden).map(b=>({name:b.textContent,width:b.getBoundingClientRect().width,height:b.getBoundingClientRect().height}))})`);
    assert.equal(layout.overflow,false);
    for(const button of layout.buttons){assert.ok(button.width>=48 && button.height>=48,JSON.stringify(button));}
    const opened = await state();
    assert.deepEqual(opened.hidden_interface,{menubar:true,toolbar:true,window_ui:true});
    assert.ok(Math.abs(opened.window.width-layout.width)<=1,'canvas width does not follow the phone viewport');
    assert.ok(opened.active.viewport[2]-opened.active.viewport[0] > layout.width*0.9,'desktop panels consume the mobile canvas');
    fs.writeFileSync(path.join(output,'layout.json'),JSON.stringify({layout,state:opened},null,2));
    await page.call('Emulation.setDeviceMetricsOverride',{width:800,height:360,deviceScaleFactor,mobile:true});
    await pause(1000);
    assert.equal(await page.evaluate('document.body.scrollWidth>innerWidth'),false,'landscape controls overflow');
    fs.writeFileSync(path.join(output,'landscape-accessibility.json'),JSON.stringify(await page.call('Accessibility.getFullAXTree'),null,2));
    fs.writeFileSync(path.join(output,'landscape.png'),Buffer.from((await page.call('Page.captureScreenshot',{format:'png'})).data,'base64'));
    await page.call('Emulation.setDeviceMetricsOverride',{width:360,height:800,deviceScaleFactor,mobile:true});
    await pause(1000);
    await page.evaluate('document.querySelector("nav [data-command=\\"comment.ink\\"]").click()');
    await until(async()=>(await state()).quick_tool==='ink','Draw tool');
    const bounds = await page.evaluate('(()=>{const r=document.querySelector("canvas").getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};})()');
    const rect = (await state()).active.pages_on_screen[0].rect;
    const x=bounds.x+rect[0]+(rect[2]-rect[0])*0.4,y=bounds.y+rect[1]+(rect[3]-rect[1])*0.4;
    await page.call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    await pause(100);
    for(let n=1;n<=5;n++){await page.call('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+n*5,y:y+n*3}]});await pause(50);}
    await page.call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await until(async()=>(await state()).documents.some(d=>d.active&&d.dirty),'touch ink edit');
    await page.evaluate('document.querySelector("#save").click()');
    xml=await until(()=>{const value=ui();return value.includes('com.android.documentsui')&&value;},'Android save picker');
    device('shell','input','keyevent','4');
    await until(()=>page.evaluate('/retained/.test(document.querySelector("#status").textContent)'),'cancelled save retained');
    fs.writeFileSync(path.join(output,'cancelled-save.txt'),await page.evaluate('document.querySelector("#status").textContent'));
    page.socket.close();
    device('shell','am','force-stop','us.gh0sted5456.runic');
    device('shell','am','start','-n','us.gh0sted5456.runic/.MainActivity');
    const restartedPid=await until(()=>device('shell','pidof','us.gh0sted5456.runic').trim(),'restarted app process');
    device('forward','tcp:9223',`localabstract:webview_devtools_remote_${restartedPid}`);
    const restarted=await until(async()=>{const list=await(await fetch('http://127.0.0.1:9223/json/list')).json();return list[0];},'restarted WebView');
    page=new CDP(restarted.webSocketDebuggerUrl);
    await until(()=>page.evaluate('/previous saved copy/.test(document.querySelector("#status").textContent)'),'prepared save survives process restart');
    await page.call('Emulation.setDeviceMetricsOverride',{width:360,height:800,deviceScaleFactor,mobile:true});
    fs.writeFileSync(path.join(output,'recovered-save.txt'),await page.evaluate('document.querySelector("#status").textContent'));
    await page.evaluate('document.querySelector("#retry").click()');
    xml=ui();fs.writeFileSync(path.join(output,'save-picker.xml'),xml);
    tap(node(xml,n=>n['resource-id']==='android:id/button1'&&n.text==='SAVE'));
    await until(()=>page.evaluate('/Saved the PDF copy/.test(document.querySelector("#status").textContent)'),'Android save completion');
    assert.equal(await page.evaluate('document.querySelector("#retry").hidden'),true);
    if((await state()).documents.length)await page.evaluate('window.pdfcraft.execute("file.close")');
    await until(async()=>(await state()).documents.length===0,'close saved document');
    await page.evaluate('document.querySelector("#open").click()');
    xml=ui();fs.writeFileSync(path.join(output,'open-picker.xml'),xml);
    const saved=node(xml,n=>n['resource-id']==='android:id/title'&&/\.pdf$/i.test(n.text));
    tap(saved);
    await until(async()=>(await state()).documents.some(d=>d.active&&d.name===saved.text),'local PDF reopen through Android picker');
    await until(()=>page.evaluate('document.querySelector("#empty").hidden && document.querySelector("#tools").hidden===false'),'reopened document controls');
    assert.equal(await page.evaluate('fetch("https://example.com/untrusted.js").then(r=>r.status===403).catch(e=>e.name==="TypeError")'),true);
    assert.equal(await page.evaluate('fetch("documents/not-a-uuid.pdf").then(r=>r.status)'),403);
    fs.writeFileSync(path.join(output,'reopened.json'),JSON.stringify(await state(),null,2));
    fs.writeFileSync(path.join(output,'accessibility.json'),JSON.stringify(await page.call('Accessibility.getFullAXTree'),null,2));
    fs.writeFileSync(path.join(output,'ui-inspect.json'),JSON.stringify(await page.evaluate('window.pdfcraft.uiInspect()'),null,2));
    fs.writeFileSync(path.join(output,'editor.png'),Buffer.from((await page.call('Page.captureScreenshot',{format:'png'})).data,'base64'));
    await page.evaluate('document.querySelector("#more").click()');
    device('shell','input','keyevent','4');
    await until(()=>page.evaluate('!document.querySelector("#actions").open'),'Back dismisses menu');
    fs.writeFileSync(path.join(output,'device-accessibility.xml'),ui());
    fs.writeFileSync(path.join(output,'device.png'),execFileSync(adb,['-s','emulator-5554','exec-out','screencap','-p'],{windowsHide:true,maxBuffer:16*1024*1024}));
    console.log('Android passed: 360px layout, 48px targets, HTTPS PDF, hidden desktop chrome, touch ink, cancel/retry/save, local picker reopen, remote scripts blocked, accessibility, Back dismisses menu.');
  } finally { page?.socket.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
