import init from './pdfcraft-web.js';
const api = globalThis.browser || chrome;
const canvas = document.querySelector('canvas');
const status = document.querySelector('#status');
const load = document.querySelector('#load');
const original = document.querySelector('#original');
const retry = document.querySelector('#retry');
const pending = new Map();
const say = message => { status.textContent = message; };
let ready = false;
let source;
let dirty = false;
let opening = false;
try {
  const value = new URL(location.href).searchParams.get('source');
  if (value) source = RunicBrowser.sourceUrl(value);
} catch (error) { say(error.message); }

function open(name, bytes) {
  if (!ready) throw new Error('Runic is still starting.');
  canvas.dispatchEvent(new CustomEvent('pdfcraft:open', {detail: {name, bytes}}));
  say(`Opened ${name}. Save downloads an edited copy; the website’s original stays unchanged.`);
}
async function openSource() {
  if (!source || opening) return;
  opening = true;
  load.disabled = true;
  try {
    say('Loading PDF from the site…');
    const response = await fetch(source.href, {credentials: 'include', referrerPolicy: 'no-referrer'});
    const bytes = await RunicBrowser.readPdf(response);
    let name = source.pathname.split('/').pop() || 'document.pdf';
    try { name = decodeURIComponent(name); } catch { /* The URL may contain a literal percent sign. */ }
    open(RunicBrowser.filename(name), bytes);
    load.hidden = true;
  } catch (error) { say(`${error.message} You can use the browser viewer or open a downloaded local copy.`); load.hidden = false; }
  finally { opening = false; load.disabled = false; }
}
load.onclick = async () => {
  try {
    if (await api.permissions.request({origins: [RunicBrowser.sitePattern(source)]})) await openSource();
    else say('Site access was declined. You can still open a local PDF.');
  } catch (error) { say(error.message); }
};
original.onclick = async () => {
  if ((dirty || pending.size) && !confirm('There are edits or pending downloads. Leave Runic and return to the original PDF?')) return;
  try {
    const result = await api.runtime.sendMessage({type: 'original', url: source.href});
    if (result?.error) throw new Error(result.error);
  } catch (error) { say(error.message); }
};
document.querySelector('#settings').onclick = () => api.runtime.openOptionsPage().catch(error => say(error.message));
document.querySelector('#open').onclick = () => document.querySelector('#file').click();
document.querySelector('#file').onchange = async event => {
  try {
    const file = event.target.files[0];
    if (!file) return;
    if (file.size > RunicBrowser.maxBytes) throw new Error('This PDF exceeds the browser memory limit.');
    open(file.name, new Uint8Array(await file.arrayBuffer()));
  } catch (error) { say(error.message); }
  finally { event.target.value = ''; }
};

async function download(item) {
  item.busy = true;
  try {
    const id = await api.downloads.download({url: item.url, filename: item.name, saveAs: true});
    item.id = id;
    // A small download may finish before download() resolves.
    const [state] = await api.downloads.search({id});
    if (state?.state === 'complete') completed(item);
    else if (state?.state === 'interrupted') throw new Error('The download was interrupted.');
    else say('Save is pending. Keep this tab open until the download completes.');
  } catch (error) { item.id = undefined; say(`Save did not complete: ${error.message} Your copy is retained here; use Retry pending save.`); }
  finally { item.busy = false; }
  retry.hidden = !pending.size;
}
function completed(item) {
  pending.delete(item.url);
  URL.revokeObjectURL(item.url);
  retry.hidden = !pending.size;
  say(pending.size ? 'A saved copy downloaded; another save is still pending.' : `Downloaded ${item.name}.`);
}
canvas.addEventListener('pdfcraft:save', event => {
  const {name, bytes} = event.detail;
  const url = URL.createObjectURL(new Blob([bytes], {type: 'application/pdf'}));
  const item = {name: RunicBrowser.filename(name), url};
  pending.set(url, item);
  download(item);
});
api.downloads.onChanged.addListener(delta => {
  const item = [...pending.values()].find(item => item.id === delta.id);
  if (!item) return;
  if (delta.state?.current === 'complete') completed(item);
  else if (delta.state?.current === 'interrupted') { item.id = undefined; retry.hidden = false; say('Download cancelled or interrupted. Your copy is retained; use Retry pending save.'); }
});
retry.onclick = () => { for (const item of pending.values()) if (item.id === undefined && !item.busy) download(item); };
canvas.addEventListener('pdfcraft:dirty', event => { dirty = event.detail.dirty; });
window.addEventListener('beforeunload', event => { if (pending.size) { event.preventDefault(); event.returnValue = ''; } });
canvas.addEventListener('pdfcraft:failed', event => say(`Runic could not start: ${event.detail.error || 'WebGL is unavailable'}. Use the browser viewer or desktop Runic.`));
canvas.addEventListener('pdfcraft:ready', async () => {
  ready = true;
  document.querySelector('#open').disabled = false;
  if (source) {
    original.hidden = false;
    load.hidden = false;
    try {
      if (await api.permissions.contains({origins: [RunicBrowser.sitePattern(source)]})) await openSource();
      else say('Allow this site to open its PDF in Runic, or open a local file.');
    } catch (error) { say(error.message); }
  } else say('Open a local PDF to begin. Editing stays on this device.');
});
document.querySelector('#open').disabled = true;
if (source) original.hidden = false;
init().catch(error => say(`Runic could not start: ${error.message}. Use the browser viewer or desktop Runic.`));
