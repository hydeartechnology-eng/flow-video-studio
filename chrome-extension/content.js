/**
 * Content Script running on https://flow.google.com/*
 * Provides clean DOM discovery helpers invoked by background.js (and CDP input).
 */
(() => {
  if (window.__FLOW_STUDIO_CONTENT_LOADED__) return;
  window.__FLOW_STUDIO_CONTENT_LOADED__ = true;

  function isVisible(el) {
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    return (
      rect.width > 0 &&
      rect.height > 0 &&
      style.visibility !== 'hidden' &&
      style.display !== 'none' &&
      parseFloat(style.opacity || '1') > 0.05
    );
  }

  function centerOf(el) {
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
  }

  function findByText(selectors, patterns) {
    const list = Array.from(document.querySelectorAll(selectors)).filter(isVisible);
    for (const pat of patterns) {
      const rx = pat instanceof RegExp ? pat : new RegExp(pat, 'i');
      const match = list.find((el) => rx.test((el.innerText || el.textContent || el.getAttribute('aria-label') || '').trim()));
      if (match) return match;
    }
    return null;
  }

  function findPromptInput() {
    const candidates = Array.from(
      document.querySelectorAll('textarea, [contenteditable="true"], [role="textbox"]')
    ).filter(isVisible);
    // Prefer the main Flow prompt box at the bottom of the screen
    candidates.sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top);
    const byPlaceholder = candidates.find((el) => {
      const ph = (
        el.getAttribute('placeholder') ||
        el.getAttribute('aria-label') ||
        el.getAttribute('data-placeholder') ||
        ''
      ).toLowerCase();
      return (
        ph.includes('describe') ||
        ph.includes('goal') ||
        ph.includes('character') ||
        ph.includes('change') ||
        ph.includes('create') ||
        ph.includes('prompt')
      );
    });
    return byPlaceholder || candidates[0] || null;
  }

  function findSubmitButtonNear(inputEl) {
    const btns = Array.from(document.querySelectorAll('button')).filter(isVisible);
    const byAria = btns.find((b) =>
      /send|submit|generate|create|arrow_forward/i.test(
        `${b.getAttribute('aria-label') || ''} ${b.innerText || ''}`
      )
    );
    if (byAria && !byAria.disabled) return byAria;

    if (inputEl) {
      const ir = inputEl.getBoundingClientRect();
      // Right-most enabled button vertically aligned with the prompt box
      const nearby = btns
        .filter((b) => {
          if (b.disabled) return false;
          const br = b.getBoundingClientRect();
          return Math.abs(br.top - ir.top) < 120 && br.left >= ir.left;
        })
        .sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right);
      if (nearby[0]) return nearby[0];
    }
    return null;
  }

  function countMediaTiles() {
    const videos = Array.from(document.querySelectorAll('video')).filter(isVisible);
    const cards = Array.from(
      document.querySelectorAll('[role="gridcell"], [data-item-id], a[href*="/edit/"]')
    ).filter(isVisible);
    const renderingBadges = Array.from(document.querySelectorAll('*')).filter((el) => {
      if (!isVisible(el) || el.children.length > 0) return false;
      return /^\d{1,3}%$/.test((el.textContent || '').trim());
    });
    return {
      videoCount: videos.length,
      cardCount: cards.length,
      renderingCount: renderingBadges.length,
      renderingTexts: renderingBadges.map((el) => (el.textContent || '').trim()),
    };
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    try {
      if (msg.action === 'INSPECT_PAGE') {
        const input = findPromptInput();
        const stats = countMediaTiles();
        sendResponse({
          ok: true,
          url: window.location.href,
          hasPromptInput: Boolean(input),
          promptCenter: input ? centerOf(input) : null,
          ...stats,
        });
        return true;
      }

      if (msg.action === 'FIND_PROMPT_AND_SUBMIT') {
        const input = findPromptInput();
        if (!input) {
          sendResponse({ ok: false, error: 'Prompt box not found on Google Flow page.' });
          return true;
        }
        input.scrollIntoView({ block: 'center' });
        input.focus();
        const submit = findSubmitButtonNear(input);
        sendResponse({
          ok: true,
          promptCenter: centerOf(input),
          submitCenter: submit ? centerOf(submit) : null,
        });
        return true;
      }

      if (msg.action === 'ATTACH_CHARACTER_INGREDIENT') {
        const name = String(msg.name || '').trim();
        // Look for visible character card or popup option matching character name
        const match = findByText('button, [role="option"], [role="menuitem"], [role="listitem"], div, span', [
          new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
          new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'),
        ]);
        if (match) {
          match.scrollIntoView({ block: 'center' });
          sendResponse({ ok: true, center: centerOf(match) });
        } else {
          sendResponse({ ok: false });
        }
        return true;
      }

      if (msg.action === 'FIND_PLUS_BUTTON') {
        const input = findPromptInput();
        const btns = Array.from(document.querySelectorAll('button')).filter(isVisible);
        const plus = btns.find((b) => {
          const txt = `${b.getAttribute('aria-label') || ''} ${b.innerText || ''}`.trim();
          if (/add media|add ingredient|attach|\+/i.test(txt)) {
            if (!input) return true;
            return Math.abs(b.getBoundingClientRect().top - input.getBoundingClientRect().top) < 120;
          }
          return false;
        });
        sendResponse({ ok: Boolean(plus), center: plus ? centerOf(plus) : null });
        return true;
      }

      if (msg.action === 'FIND_ELEMENT_BY_TEXT') {
        const el = findByText(msg.selectors || 'button, a, [role="button"], [role="menuitem"]', msg.patterns || []);
        if (el) {
          el.scrollIntoView({ block: 'center' });
          sendResponse({ ok: true, center: centerOf(el), text: (el.innerText || '').trim() });
        } else {
          sendResponse({ ok: false });
        }
        return true;
      }

      if (msg.action === 'CLICK_NEWEST_VIDEO_TILE') {
        const links = Array.from(document.querySelectorAll('a[href*="/edit/"]')).filter(isVisible);
        if (links[0]) {
          links[0].scrollIntoView({ block: 'center' });
          sendResponse({ ok: true, center: centerOf(links[0]), href: links[0].getAttribute('href') });
          return true;
        }
        const videos = Array.from(document.querySelectorAll('video')).filter(isVisible);
        if (videos[0]) {
          videos[0].scrollIntoView({ block: 'center' });
          sendResponse({ ok: true, center: centerOf(videos[0]), src: videos[0].currentSrc || videos[0].src });
          return true;
        }
        sendResponse({ ok: false });
        return true;
      }

      if (msg.action === 'FIND_DOWNLOAD_BUTTON') {
        const btns = Array.from(document.querySelectorAll('button, [role="button"]')).filter(isVisible);
        const dlBtn = btns.find((b) =>
          /download|save|export/i.test(
            `${b.getAttribute('aria-label') || ''} ${b.getAttribute('title') || ''} ${b.innerText || ''}`
          )
        );
        sendResponse({ ok: Boolean(dlBtn), center: dlBtn ? centerOf(dlBtn) : null });
        return true;
      }

      if (msg.action === 'GET_PRIMARY_VIDEO_URL') {
        const videos = Array.from(document.querySelectorAll('video')).filter(isVisible);
        const src = videos[0]?.currentSrc || videos[0]?.src || '';
        sendResponse({ ok: Boolean(src), src });
        return true;
      }

      if (msg.action === 'CAPTURE_CHARACTER_IMAGES') {
        const imgs = Array.from(document.querySelectorAll('img')).filter((img) => {
          const r = img.getBoundingClientRect();
          return isVisible(img) && r.width >= 120 && r.height >= 120 && img.src;
        });
        sendResponse({
          ok: true,
          urls: imgs.slice(0, 4).map((i) => i.src),
        });
        return true;
      }

      sendResponse({ ok: false, error: `Unknown action: ${msg.action}` });
    } catch (err) {
      sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
    return true;
  });
})();
