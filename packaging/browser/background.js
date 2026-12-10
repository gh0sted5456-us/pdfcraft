if (typeof importScripts === 'function') importScripts('common.js');
const api = globalThis.browser || chrome;
const viewer = source => api.runtime.getURL('viewer.html') + (source ? `?source=${encodeURIComponent(source)}` : '');
const report = error => console.warn('Runic browser operation failed:', error.message);

api.runtime.onInstalled.addListener(() => {
  api.contextMenus.create({id: 'runic-open', title: 'Open PDF in Runic', contexts: ['link']});
});
api.action.onClicked.addListener(tab => {
  let source;
  try { source = RunicBrowser.sourceUrl(tab.url).href; } catch { /* A local file can be opened in the viewer. */ }
  api.tabs.create({url: viewer(source)}).catch(report);
});
api.contextMenus.onClicked.addListener(info => {
  if (info.menuItemId !== 'runic-open') return;
  try { api.tabs.create({url: viewer(RunicBrowser.sourceUrl(info.linkUrl).href)}).catch(report); } catch (error) { report(error); }
});

// shortcut: observing headers cannot replay POST/one-use responses; offer the original viewer and local-file open instead.
function observePdf(details) {
  if (!RunicBrowser.pdfResponse(details)) return;
  (async () => {
    const {automatic = false} = await api.storage.local.get('automatic');
    if (!automatic) return;
    const url = RunicBrowser.sourceUrl(details.url).href;
    const key = `bypass-${details.tabId}`;
    const bypass = (await api.storage.session.get(key))[key];
    if (bypass === url) { await api.storage.session.remove(key); return; }
    const tab = await api.tabs.get(details.tabId);
    if ([tab.url, tab.pendingUrl].some(value => value && value.split('#')[0] === url)) {
      await api.tabs.update(details.tabId, {url: viewer(url)});
    }
  })().catch(report);
}
let observerRevision = 0;
function registerPdfObserver() {
  const revision = ++observerRevision;
  api.permissions.getAll().then(({origins = []}) => {
    // A later grant/revocation must win if permission reads finish out of order.
    if (revision !== observerRevision) return;
    api.webRequest.onHeadersReceived.removeListener(observePdf);
    const urls = origins.filter(origin => /^https?:\/\//.test(origin));
    if (urls.length) api.webRequest.onHeadersReceived.addListener(observePdf, {urls, types: ['main_frame']}, ['responseHeaders']);
  }).catch(report);
}
registerPdfObserver();
// Optional site access can be granted after the service worker registered its request filters.
api.permissions.onAdded.addListener(registerPdfObserver);
api.permissions.onRemoved.addListener(registerPdfObserver);

api.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== api.runtime.id || sender.url?.split('?')[0] !== api.runtime.getURL('viewer.html') || message?.type !== 'original') return;
  (async () => {
    const url = RunicBrowser.sourceUrl(message.url).href;
    const tabId = sender.tab?.id;
    if (tabId === undefined) throw new Error('The viewer tab is no longer available.');
    await api.storage.session.set({[`bypass-${tabId}`]: url});
    await api.tabs.update(tabId, {url});
    reply({ok: true});
  })().catch(error => reply({error: error.message}));
  return true;
});
api.tabs.onRemoved.addListener(tabId => { api.storage.session.remove(`bypass-${tabId}`).catch(report); });
