const api = globalThis.browser || chrome;
const automatic = document.querySelector('#automatic');
const status = document.querySelector('#status');
const origins = ['http://*/*', 'https://*/*'];
api.storage.local.get('automatic').then(value => { automatic.checked = !!value.automatic; }).catch(error => { status.textContent = error.message; });
automatic.onchange = async () => {
  automatic.disabled = true;
  try {
    const enabled = automatic.checked && await api.permissions.request({origins});
    await api.storage.local.set({automatic: enabled});
    automatic.checked = enabled;
    if (!enabled) await api.permissions.remove({origins});
    status.textContent = enabled ? 'Runic will open supported PDF pages. You can turn this off at any time.' : 'Automatic PDF opening is off.';
  } catch (error) { automatic.checked = false; await api.storage.local.set({automatic: false}); status.textContent = error.message; }
  finally { automatic.disabled = false; }
};
