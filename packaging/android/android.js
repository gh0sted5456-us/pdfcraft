import init from './pdfcraft-web.js';
const canvas = document.querySelector('canvas');
const status = document.querySelector('#status');
const retry = document.querySelector('#retry');
const pending = [];
let editorDirty = false;
let recovered = false;
let refreshing = false;
let touching = false;
const sheet = document.querySelector('#actions');
const say = text => { status.textContent = text; };
async function refresh() {
  if (touching || document.hidden || refreshing || typeof window.pdfcraft?.docInspect !== 'function') return;
  refreshing = true;
  try {
    const state = await window.pdfcraft.docInspect();
    const active = state.documents.find(document => document.active);
    const commands = (await window.pdfcraft.commands()).commands;
    document.querySelector('#title').textContent = active?.name || 'Open a PDF';
    document.querySelector('#empty').hidden = !!active;
    document.querySelector('#tools').hidden = !active;
    document.querySelector('#next').hidden = state.documents.length < 2;
    for (const button of document.querySelectorAll('[data-command]')) {
      button.disabled = !commands.find(command => command.id === button.dataset.command)?.enabled;
    }
    const selected = {hand: 'view.hand_tool', highlight: 'comment.highlight', ink: 'comment.ink', 'fill-text': 'edit.text'}[state.quick_tool];
    for (const button of document.querySelectorAll('nav [data-command]')) button.setAttribute('aria-pressed', String(button.dataset.command === selected));
  } catch (error) { say(`Could not refresh document controls: ${error.message}`); }
  finally { refreshing = false; }
}
async function command(id) {
  sheet.close();
  try {
    const result = await window.pdfcraft.execute(id);
    if (result?.error) throw new Error(result.error);
    await refresh();
    if (id === 'view.select_tool') say('Select text, or tap a form field to fill it.');
    else if (id === 'comment.highlight') say('Drag across text to highlight it.');
    else if (id === 'comment.ink') say('Draw on the page with your finger or stylus.');
    else if (id === 'edit.text') say('Tap the page to add text.');
    document.querySelector('canvas').focus();
  } catch (error) { say(`This action could not finish: ${error.message}`); }
}
window.runicStatus = say;
window.runicOpen = async (id, name) => {
  try {
    const response = await fetch(`documents/${encodeURIComponent(id)}`);
    if (!response.ok) throw new Error('The prepared PDF is unavailable.');
    const bytes = await response.arrayBuffer();
    canvas.dispatchEvent(new CustomEvent('pdfcraft:open', {detail: {name, bytes}}));
    Native.opened(id);
    say(`Opened ${name}. Save creates an edited copy.`);
    refresh();
  } catch (error) { say(error.message); }
};
window.runicSaved = () => {
  if (!recovered) pending.shift();
  recovered = false;
  retry.hidden = !pending.length;
  Native.dirty(editorDirty || !!pending.length);
  say(pending.length ? 'Saved a copy. Use Retry save for the next pending copy.' : 'Saved the PDF copy.');
};
window.runicSaveFailed = message => { retry.hidden = false; say(`${message} Your save is retained. Use Retry save.`); };
window.runicRecovered = () => { recovered = true; window.runicSaveFailed('A previous saved copy is waiting for a destination.'); };
function save() {
  if (Native.retrySave()) return;
  if (!pending.length) return;
  const {name, bytes} = pending[0];
  if (bytes.byteLength > 64 * 1024 * 1024) { say('This PDF exceeds the 64 MiB Android preview save limit. Keep the source and use desktop Runic.'); return; }
  if (!Native.beginSave(name)) { retry.hidden = false; return; }
  try {
    const view = new Uint8Array(bytes);
    for (let offset = 0; offset < view.length; offset += 32768) {
      const chunk = view.subarray(offset, offset + 32768);
      const base64 = btoa(String.fromCharCode(...chunk));
      if (!Native.saveChunk(base64)) throw new Error('Could not prepare the saved copy.');
    }
    Native.endSave();
    say('Choose where to save the PDF copy.');
  } catch (error) { Native.abortSave(); window.runicSaveFailed(error.message); }
}
canvas.addEventListener('pdfcraft:save', event => {
  pending.push(event.detail);
  Native.dirty(true);
  retry.hidden = false;
  if (pending.length === 1) save();
  else say('Another saved copy is queued. Finish the pending save first.');
});
canvas.addEventListener('pdfcraft:dirty', event => { editorDirty = !!event.detail.dirty; Native.dirty(editorDirty || !!pending.length); });
canvas.addEventListener('pdfcraft:failed', event => say(`Runic could not start: ${event.detail.error || 'WebGL is unavailable'}.`));
canvas.addEventListener('pdfcraft:ready', () => {
  document.querySelector('#open').disabled = false;
  document.querySelector('#web').disabled = false;
  document.querySelector('#more').disabled = false;
  say('Open a PDF or share one to Runic. Editing stays on this device.');
  Native.ready();
});
const openLocal = () => { sheet.close(); Native.open(); };
const openWeb = () => { sheet.close(); Native.web(); };
document.querySelector('#open').onclick = openLocal;
document.querySelector('#web').onclick = openWeb;
document.querySelector('#open-more').onclick = openLocal;
document.querySelector('#web-more').onclick = openWeb;
document.querySelector('#more').onclick = () => { sheet.showModal(); document.querySelector('#dismiss').focus(); };
document.querySelector('#dismiss').onclick = () => sheet.close();
for (const button of document.querySelectorAll('[data-command]')) button.onclick = () => command(button.dataset.command);
retry.onclick = save;
canvas.addEventListener('touchstart', () => { touching = true; }, {passive: true});
canvas.addEventListener('touchend', event => { touching = event.touches.length > 0; }, {passive: true});
canvas.addEventListener('touchcancel', () => { touching = false; }, {passive: true});
setInterval(refresh, 1000);
init().catch(error => say(`Runic could not start: ${error.message}`));
