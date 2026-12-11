const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const controls = new Map();
const events = new Map();
let staged = false, prepared = 0, choosers = 0, dirty;
const Native = {
  dirty(value) { dirty = value; },
  retrySave() { if (!staged) return false; choosers++; return true; },
  beginSave() { assert.equal(staged, false); prepared++; return true; },
  saveChunk() { return true; },
  endSave() { staged = true; choosers++; },
  abortSave() { staged = false; }
};
const canvas = {addEventListener(name, callback) { events.set(name, callback); }};
const context = vm.createContext({Native, Uint8Array, btoa, console, window: {}, setInterval(callback) { context.poll = callback; }, init: () => Promise.resolve(), document: {querySelectorAll() { return []; }, querySelector(selector) { if (selector === 'canvas') return canvas; if (!controls.has(selector)) controls.set(selector, {}); return controls.get(selector); }}});
const source = fs.readFileSync(`${__dirname}/android.js`, 'utf8').replace(/^import init[^\n]*\n/, '');
vm.runInContext(source, context);
const save = () => events.get('pdfcraft:save')({detail: {name: 'edited.pdf', bytes: new Uint8Array([37,80,68,70]).buffer}});
save();
context.window.runicSaveFailed('Cancelled.');
controls.get('#retry').onclick();
assert.equal(prepared, 1, 'cancelled saves must reuse the retained file');
assert.equal(choosers, 2);
save(); // A second document save queues without replacing the first.
assert.equal(prepared, 1);
staged = false; context.window.runicSaved();
assert.equal(dirty, true, 'a queued saved copy must keep the close guard');
controls.get('#retry').onclick();
assert.equal(prepared, 2);
staged = false; context.window.runicSaved();
assert.equal(dirty, false);
staged = true; context.window.runicRecovered();
save();
staged = false; context.window.runicSaved();
assert.equal(dirty, true, 'completing a recovered copy must not discard a newly queued save');
controls.get('#retry').onclick();
assert.equal(prepared, 3);
console.log('Android save checks passed: cancellation/retry, multiple copies, close guard, recovery without dropping queued edits.');

(async () => {
  let inspections = 0;
  context.window.pdfcraft = {
    async docInspect() { inspections++; return {documents: [], quick_tool: 'hand'}; },
    async commands() { return {commands: []}; }
  };
  events.get('touchstart')();
  await context.poll();
  assert.equal(inspections, 0, 'toolbar polling must not compete with a page gesture');
  events.get('touchend')({touches: [{}]});
  await context.poll();
  assert.equal(inspections, 0, 'remaining fingers still count as a gesture');
  events.get('touchcancel')();
  await context.poll();
  assert.equal(inspections, 1, 'cancelled gestures must resume control updates');
  context.document.hidden = true;
  await context.poll();
  assert.equal(inspections, 1, 'background views must not poll the renderer');
  console.log('Android gesture/background polling checks passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });