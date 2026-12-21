/**
 * Flow Video Studio Connector — Manifest V3 Service Worker
 * Bridges the local Flow Video Studio Desktop App (http://127.0.0.1:4789)
 * with your active Google Flow (https://flow.google.com/project/...) tab via CDP (`chrome.debugger`).
 */

const DEFAULT_BRIDGE = 'http://127.0.0.1:4789';
let bridgeUrl = DEFAULT_BRIDGE;
let isBusy = false;
let attachedTabId = null;
let bridgeConnected = false;
let lastFlowTabUrl = '';

async function loadBridgeConfig() {
  const stored = await chrome.storage.local.get(['bridgeUrl']);
  if (stored.bridgeUrl) bridgeUrl = stored.bridgeUrl;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function sendLog(scope, level, message) {
  try {
    await fetch(`${bridgeUrl}/bridge/log`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scope, level, message }),
    });
  } catch {
    // desktop app offline
  }
}

async function reportResult(commandId, ok, data = {}, error = undefined) {
  try {
    await fetch(`${bridgeUrl}/bridge/command-result`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ commandId, ok, data, error }),
    });
  } catch {
    // desktop app offline
  }
}

async function findActiveFlowTab() {
  const tabs = await chrome.tabs.query({ url: 'https://flow.google.com/*' });
  if (tabs.length === 0) return null;
  // Prefer a project tab first, then active tab
  const projectTab = tabs.find((t) => /flow\.google\.com\/project\//i.test(t.url || ''));
  return projectTab || tabs.find((t) => t.active) || tabs[0];
}

async function ensureDebugger(tabId) {
  if (attachedTabId === tabId) return;
  if (attachedTabId !== null) {
    try {
      await chrome.debugger.detach({ tabId: attachedTabId });
    } catch {
      // ignore
    }
    attachedTabId = null;
  }
  await chrome.debugger.attach({ tabId }, '1.3');
  attachedTabId = tabId;
}

async function cdpClick(tabId, x, y) {
  await ensureDebugger(tabId);
  await chrome.debugger.sendCommand({ tabId }, 'Input.dispatchMouseEvent', {
    type: 'mouseMoved',
    x,
    y,
  });
  await chrome.debugger.sendCommand({ tabId }, 'Input.dispatchMouseEvent', {
    type: 'mousePressed',
    x,
    y,
    button: 'left',
    clickCount: 1,
  });
  await chrome.debugger.sendCommand({ tabId }, 'Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    x,
    y,
    button: 'left',
    clickCount: 1,
  });
}

async function cdpClearAndType(tabId, text) {
  await ensureDebugger(tabId);
  // Select all & clear
  await chrome.debugger.sendCommand({ tabId }, 'Input.dispatchKeyEvent', {
    type: 'keyDown',
    modifiers: 2, // Ctrl
    key: 'a',
    code: 'KeyA',
    windowsVirtualKeyCode: 65,
  });
  await chrome.debugger.sendCommand({ tabId }, 'Input.dispatchKeyEvent', {
    type: 'keyUp',
    modifiers: 2,
    key: 'a',
    code: 'KeyA',
    windowsVirtualKeyCode: 65,
  });
  await chrome.debugger.sendCommand({ tabId }, 'Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'Backspace',
    code: 'Backspace',
    windowsVirtualKeyCode: 8,
  });
  await chrome.debugger.sendCommand({ tabId }, 'Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'Backspace',
    code: 'Backspace',
    windowsVirtualKeyCode: 8,
  });
  await sleep(120);
  // Insert text cleanly via CDP hardware emulation
  await chrome.debugger.sendCommand({ tabId }, 'Input.insertText', { text });
}

async function cdpPressEnter(tabId) {
  await ensureDebugger(tabId);
  await chrome.debugger.sendCommand({ tabId }, 'Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'Enter',
    code: 'Enter',
    windowsVirtualKeyCode: 13,
  });
  await chrome.debugger.sendCommand({ tabId }, 'Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'Enter',
    code: 'Enter',
    windowsVirtualKeyCode: 13,
  });
}

async function askContent(tabId, msg) {
  try {
    return await chrome.tabs.sendMessage(tabId, msg);
  } catch {
    // Inject content.js if tab was open before extension reload
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
    await sleep(300);
    return await chrome.tabs.sendMessage(tabId, msg);
  }
}

async function waitForTabComplete(tabId, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const tab = await chrome.tabs.get(tabId);
    if (tab.status === 'complete') return;
    await sleep(400);
  }
}

/**
 * Waits for a new Chrome MP4 download triggered by clicking Download in Google Flow.
 */
function waitForNextMp4Download(timeoutMs = 90000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      chrome.downloads.onChanged.removeListener(onChanged);
      reject(new Error('Timed out waiting for Google Flow MP4 download to complete.'));
    }, timeoutMs);

    const onChanged = async (delta) => {
      if (delta.state && delta.state.current === 'complete') {
        const items = await chrome.downloads.search({ id: delta.id });
        const item = items[0];
        if (item && (/\.mp4$/i.test(item.filename) || /video/i.test(item.mime || ''))) {
          clearTimeout(timer);
          chrome.downloads.onChanged.removeListener(onChanged);
          resolve(item.filename);
        }
      }
      if (delta.state && delta.state.current === 'interrupted') {
        clearTimeout(timer);
        chrome.downloads.onChanged.removeListener(onChanged);
        reject(new Error('Google Flow MP4 download was interrupted.'));
      }
    };

    chrome.downloads.onChanged.addListener(onChanged);
  });
}

async function fetchImageAsDataUrl(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const buf = await blob.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return `data:${blob.type || 'image/png'};base64,${btoa(binary)}`;
  } catch {
    return null;
  }
}

/**
 * Autonomous Google Flow Character Studio Runner
 */
async function handleCreateCharacter(cmd) {
  const char = cmd.payload.character;
  const tab = await findActiveFlowTab();
  if (!tab) {
    throw new Error('No Google Flow tab open! Please open https://flow.google.com/project/<your-project> in Chrome.');
  }

  const match = (tab.url || '').match(/(https:\/\/flow\.google\.com\/project\/[a-zA-Z0-9_-]+)/i);
  if (!match) {
    throw new Error('Please open a specific Google Flow project (flow.google.com/project/...) first.');
  }
  const projectBaseUrl = match[1];

  await chrome.tabs.update(tab.id, { active: true });
  await sendLog('character', 'info', `Step 1: Opening Google Flow Character Studio for '${char.name}'...`);
  await chrome.tabs.update(tab.id, { url: `${projectBaseUrl}/character` });
  await waitForTabComplete(tab.id);
  await sleep(2200);

  await sendLog('character', 'info', `Step 2: Typing 4-View turnaround prompt for '${char.name}' via CDP...`);
  const promptLoc = await askContent(tab.id, { action: 'FIND_PROMPT_AND_SUBMIT' });
  if (!promptLoc?.ok) {
    throw new Error('Could not locate Character Studio prompt input on Google Flow.');
  }
  await cdpClick(tab.id, promptLoc.promptCenter.x, promptLoc.promptCenter.y);
  await sleep(250);
  await cdpClearAndType(tab.id, char.turnaroundPrompt || char.description);
  await sleep(400);

  if (promptLoc.submitCenter) {
    await cdpClick(tab.id, promptLoc.submitCenter.x, promptLoc.submitCenter.y);
  } else {
    await cdpPressEnter(tab.id);
  }

  await sendLog('character', 'info', `Step 3: Waiting for Nano Banana 3 turnaround generation for '${char.name}'...`);
  const startWait = Date.now();
  await sleep(5000);
  while (Date.now() - startWait < 180000) {
    const info = await askContent(tab.id, { action: 'INSPECT_PAGE' });
    if (info?.renderingCount === 0 && Date.now() - startWait > 10000) {
      break;
    }
    await sleep(3000);
  }

  // Try selecting voice if "Select a voice" button is visible
  const voiceBtn = await askContent(tab.id, {
    action: 'FIND_ELEMENT_BY_TEXT',
    patterns: ['Select a voice'],
  });
  if (voiceBtn?.ok && char.voice) {
    await sendLog('character', 'info', `Selecting voice '${char.voice}' for '${char.name}'...`);
    await cdpClick(tab.id, voiceBtn.center.x, voiceBtn.center.y);
    await sleep(1200);
    const voiceOpt = await askContent(tab.id, {
      action: 'FIND_ELEMENT_BY_TEXT',
      selectors: 'button, [role="option"], div',
      patterns: [`^${char.voice}$`],
    });
    if (voiceOpt?.ok) {
      await cdpClick(tab.id, voiceOpt.center.x, voiceOpt.center.y);
      await sleep(800);
    }
    const saveVoiceBtn = await askContent(tab.id, {
      action: 'FIND_ELEMENT_BY_TEXT',
      patterns: ['^Save$'],
    });
    if (saveVoiceBtn?.ok) {
      await cdpClick(tab.id, saveVoiceBtn.center.x, saveVoiceBtn.center.y);
      await sleep(1000);
    }
  }

  // Capture generated character image URLs to cache in Global Library
  const captured = await askContent(tab.id, { action: 'CAPTURE_CHARACTER_IMAGES' });
  let portraitDataUrl = null;
  let bodyDataUrl = null;
  if (captured?.ok && Array.isArray(captured.urls) && captured.urls.length > 0) {
    portraitDataUrl = await fetchImageAsDataUrl(captured.urls[0]);
    bodyDataUrl = captured.urls[1] ? await fetchImageAsDataUrl(captured.urls[1]) : portraitDataUrl;
  }

  // Click Done to return to project canvas
  const doneBtn = await askContent(tab.id, {
    action: 'FIND_ELEMENT_BY_TEXT',
    patterns: ['^Done$'],
  });
  if (doneBtn?.ok) {
    await cdpClick(tab.id, doneBtn.center.x, doneBtn.center.y);
    await sleep(1500);
  }

  return { portraitDataUrl, bodyDataUrl };
}

/**
 * Autonomous Google Flow Shot Generation + Auto-Download Runner
 */
async function handleGenerateShot(cmd) {
  const { shotId, characterNames = [], prompt, downloadQuality = '1080p' } = cmd.payload;
  const tab = await findActiveFlowTab();
  if (!tab) {
    throw new Error('No Google Flow tab found! Open your flow.google.com/project/... tab in Chrome first.');
  }

  const match = (tab.url || '').match(/(https:\/\/flow\.google\.com\/project\/[a-zA-Z0-9_-]+)/i);
  if (!match) {
    throw new Error('Active tab is not a Google Flow project URL (flow.google.com/project/...).');
  }
  const projectCanvasUrl = match[1];

  await chrome.tabs.update(tab.id, { active: true });
  if (tab.url !== projectCanvasUrl) {
    await sendLog('video', 'info', `Step 0: Ensuring browser is on Google Flow project canvas...`);
    await chrome.tabs.update(tab.id, { url: projectCanvasUrl });
    await waitForTabComplete(tab.id);
    await sleep(2200);
  }

  const baseline = await askContent(tab.id, { action: 'INSPECT_PAGE' });

  // Step 1: Attach locked character ingredients via '+' popup if characters are specified
  if (Array.isArray(characterNames) && characterNames.length > 0) {
    await sendLog('video', 'info', `Step 1: Pre-prompt popup ingredient selection for [${characterNames.join(', ')}]...`);
    for (const charName of characterNames) {
      const plus = await askContent(tab.id, { action: 'FIND_PLUS_BUTTON' });
      if (plus?.ok && plus.center) {
        await cdpClick(tab.id, plus.center.x, plus.center.y);
        await sleep(900);
        const pick = await askContent(tab.id, {
          action: 'ATTACH_CHARACTER_INGREDIENT',
          name: charName,
        });
        if (pick?.ok && pick.center) {
          await cdpClick(tab.id, pick.center.x, pick.center.y);
          await sleep(600);
        }
      }
    }
  }

  // Step 2: Type sanitized shot prompt via CDP hardware input emulation
  const promptLoc = await askContent(tab.id, { action: 'FIND_PROMPT_AND_SUBMIT' });
  if (!promptLoc?.ok) {
    throw new Error('Could not find Google Flow prompt box. Make sure your project canvas is loaded.');
  }

  await sendLog('video', 'info', `Step 2: Typing sanitized prompt via CDP hardware emulation (${prompt.length} chars)...`);
  await cdpClick(tab.id, promptLoc.promptCenter.x, promptLoc.promptCenter.y);
  await sleep(250);
  await cdpClearAndType(tab.id, prompt);
  await sleep(500);

  // Step 3: Submit prompt
  await sendLog(
    'video',
    'info',
    `Step 3: Submitting prompt (baselines: cards=${baseline?.cardCount || 0}, videos=${baseline?.videoCount || 0})...`
  );
  if (promptLoc.submitCenter) {
    await cdpClick(tab.id, promptLoc.submitCenter.x, promptLoc.submitCenter.y);
  } else {
    await cdpPressEnter(tab.id);
  }

  // Step 4: Monitor cloud rendering until complete
  await sendLog('video', 'info', `Step 4: Monitoring Google Flow cloud rendering for '${shotId}'...`);
  const renderStart = Date.now();
  let sawRendering = false;
  await sleep(6000);

  while (Date.now() - renderStart < 270000) {
    const info = await askContent(tab.id, { action: 'INSPECT_PAGE' });
    if (info?.renderingCount > 0) {
      sawRendering = true;
    } else if (
      (sawRendering && info?.renderingCount === 0) ||
      (info?.videoCount > (baseline?.videoCount || 0)) ||
      (info?.cardCount > (baseline?.cardCount || 0) && Date.now() - renderStart > 20000)
    ) {
      break;
    }
    await sleep(3500);
  }

  await sleep(2000);

  // Open newest rendered video tile & click Download (1080p / 720p)
  const tile = await askContent(tab.id, { action: 'CLICK_NEWEST_VIDEO_TILE' });
  if (tile?.ok && tile.center) {
    await cdpClick(tab.id, tile.center.x, tile.center.y);
    await sleep(2000);
  }

  const dlPromise = waitForNextMp4Download(90000);

  const dlBtn = await askContent(tab.id, { action: 'FIND_DOWNLOAD_BUTTON' });
  if (dlBtn?.ok && dlBtn.center) {
    await cdpClick(tab.id, dlBtn.center.x, dlBtn.center.y);
    await sleep(1000);
    // Select quality option from Google Flow dropdown (1080p Upscaled or 720p Original size)
    const qualityPatterns =
      downloadQuality === '720p' ? ['720p', 'Original size'] : ['1080p', '720p'];
    const qOption = await askContent(tab.id, {
      action: 'FIND_ELEMENT_BY_TEXT',
      selectors: 'button, [role="menuitem"], div',
      patterns: qualityPatterns,
    });
    if (qOption?.ok && qOption.center) {
      await cdpClick(tab.id, qOption.center.x, qOption.center.y);
    }
  } else {
    // Fallback: read direct video src from player if available
    const vid = await askContent(tab.id, { action: 'GET_PRIMARY_VIDEO_URL' });
    if (vid?.ok && vid.src && !vid.src.startsWith('blob:')) {
      return { videoUrl: vid.src };
    }
    throw new Error('Could not locate Download button on generated clip in Google Flow.');
  }

  const downloadedFilePath = await dlPromise;

  // Return to project canvas for next shot
  await chrome.tabs.update(tab.id, { url: projectCanvasUrl });
  await waitForTabComplete(tab.id);

  return { downloadedFilePath };
}

async function handleUploadCharacter(cmd) {
  const { name } = cmd.payload;
  const tab = await findActiveFlowTab();
  if (!tab) throw new Error('Open a Google Flow project tab in Chrome first.');
  await sendLog('character', 'info', `Opening Character Upload dialog on Flow for '${name}'...`);
  const match = (tab.url || '').match(/(https:\/\/flow\.google\.com\/project\/[a-zA-Z0-9_-]+)/i);
  if (match) {
    await chrome.tabs.update(tab.id, { url: `${match[1]}/character`, active: true });
    await waitForTabComplete(tab.id);
  }
  return { uploaded: true };
}

async function pollDesktopBridge() {
  try {
    const flowTab = await findActiveFlowTab();
    lastFlowTabUrl = flowTab?.url || '';

    const hbRes = await fetch(`${bridgeUrl}/bridge/heartbeat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        activeFlowTabUrl: lastFlowTabUrl,
        debuggerAttached: attachedTabId !== null,
        chromeVersion: navigator.userAgent,
      }),
    });

    bridgeConnected = hbRes.ok;
    if (!hbRes.ok || isBusy) return;

    const cmdRes = await fetch(`${bridgeUrl}/bridge/next-command`);
    if (!cmdRes.ok) return;
    const { command } = await cmdRes.json();
    if (!command) return;

    isBusy = true;
    try {
      let data = {};
      if (command.type === 'create_character') {
        data = await handleCreateCharacter(command);
      } else if (command.type === 'upload_character') {
        data = await handleUploadCharacter(command);
      } else if (command.type === 'generate_shot') {
        data = await handleGenerateShot(command);
      } else if (command.type === 'ping_flow_tab') {
        data = { activeFlowTabUrl: lastFlowTabUrl };
      }
      await reportResult(command.id, true, data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await sendLog('bridge', 'error', msg);
      await reportResult(command.id, false, {}, msg);
    } finally {
      isBusy = false;
    }
  } catch {
    bridgeConnected = false;
  }
}

chrome.debugger.onDetach.addListener((source) => {
  if (source.tabId === attachedTabId) {
    attachedTabId = null;
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === 'POPUP_STATUS') {
    sendResponse({
      bridgeConnected,
      bridgeUrl,
      lastFlowTabUrl,
      debuggerAttached: attachedTabId !== null,
      isBusy,
    });
    return true;
  }
  if (msg.type === 'SET_BRIDGE_URL') {
    bridgeUrl = msg.bridgeUrl || DEFAULT_BRIDGE;
    chrome.storage.local.set({ bridgeUrl });
    pollDesktopBridge();
    sendResponse({ ok: true });
    return true;
  }
  if (msg.type === 'RECONNECT_NOW') {
    pollDesktopBridge().then(() => sendResponse({ ok: true, bridgeConnected }));
    return true;
  }
  return false;
});

loadBridgeConfig().then(() => {
  pollDesktopBridge();
  setInterval(pollDesktopBridge, 2000);
});
