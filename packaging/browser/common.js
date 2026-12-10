/* Browser plumbing only; the PDF editor is Runic's existing Rust/WASM app. */
globalThis.RunicBrowser = {
  maxBytes: 512 * 1024 * 1024,
  sourceUrl(value) {
    const url = new URL(value);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
      throw new Error('Choose an HTTP or HTTPS PDF, or open a local file.');
    }
    url.hash = '';
    return url;
  },
  pdfResponse(details) {
    const header = name => details.responseHeaders?.find(h => h.name.toLowerCase() === name)?.value || '';
    return details.type === 'main_frame' && details.method === 'GET' && details.tabId >= 0 &&
      details.statusCode >= 200 && details.statusCode < 300 &&
      /^application\/pdf(?:\s*;|\s*$)/i.test(header('content-type')) &&
      !/^\s*attachment(?:\s*;|\s*$)/i.test(header('content-disposition'));
  },
  filename(value) {
    let name = String(value || 'document.pdf').split(/[\\/]/).pop().replace(/[\x00-\x1f\x7f<>:"|?*]/g, '_').slice(0, 180).replace(/[ .]+$/, '');
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)) name = '_' + name;
    return name || 'document.pdf';
  },
  sitePattern(url) {
    return `${url.protocol}//${url.hostname}/*`;
  },
  async readPdf(response, limit = this.maxBytes) {
    if (!response.ok) throw new Error(`The site returned HTTP ${response.status}.`);
    if (Number(response.headers.get('content-length')) > limit) throw new Error('This PDF exceeds the browser memory limit.');
    const reader = response.body?.getReader();
    if (!reader) throw new Error('The browser could not read this response.');
    const chunks = [];
    let length = 0;
    try {
      while (true) {
        const {done, value} = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > limit) throw new Error('This PDF exceeds the browser memory limit.');
        chunks.push(value);
      }
    } catch (error) {
      await reader.cancel().catch(() => {});
      throw error;
    } finally {
      reader.releaseLock();
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    const signature = new TextDecoder().decode(bytes.subarray(0, Math.min(1024, length)));
    if (!signature.includes('%PDF-')) throw new Error('The site did not return a PDF. Download it from the site, then open the local file.');
    return bytes;
  }
};
