function refresh() {
  chrome.runtime.sendMessage({ type: 'POPUP_STATUS' }, (res) => {
    if (!res) return;
    const pill = document.getElementById('status-pill');
    const tabEl = document.getElementById('flow-tab');
    const input = document.getElementById('bridge-input');

    if (res.bridgeConnected) {
      pill.textContent = res.debuggerAttached ? 'Bridge & CDP Ready' : 'Bridge Ready';
      pill.className = 'pill ok';
    } else {
      pill.textContent = 'Desktop Offline';
      pill.className = 'pill off';
    }

    tabEl.textContent = res.lastFlowTabUrl || 'Open https://flow.google.com/project/...';
    if (document.activeElement !== input && res.bridgeUrl) {
      input.value = res.bridgeUrl;
    }
  });
}

document.getElementById('btn-reconnect').addEventListener('click', () => {
  const bridgeUrl = document.getElementById('bridge-input').value.trim();
  chrome.runtime.sendMessage({ type: 'SET_BRIDGE_URL', bridgeUrl }, () => {
    setTimeout(refresh, 400);
  });
});

refresh();
setInterval(refresh, 2000);
