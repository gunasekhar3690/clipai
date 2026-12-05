(() => {
  "use strict";

  const SKIP_SELECTORS = [
    "button.ytp-skip-ad-button",
    ".ytp-skip-ad-button",
    "button.ytp-ad-skip-button",
    ".ytp-ad-skip-button",
    "button.ytp-ad-skip-button-modern",
    ".ytp-ad-skip-button-modern",
    ".ytp-ad-skip-button-container button",
    '[id^="skip-button"] button',
    '[id^="skip-button"]',
    ".ytp-skip-ad button",
  ];

  const OVERLAY_CLOSE_SELECTOR = ".ytp-ad-overlay-close-button";
  let lastClickTime = 0;

  function isVisibleAndClickable(el) {
    if (!el || el.disabled) return false;
    if (el.getAttribute("aria-disabled") === "true") return false;
    const style = window.getComputedStyle(el);
    if (
      style.display === "none" ||
      style.visibility === "hidden" ||
      Number(style.opacity) === 0 ||
      style.pointerEvents === "none"
    ) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function isCountdownLabel(el) {
    const text = (el.textContent || "").replace(/\s+/g, " ").trim();
    // Skip button is not ready yet if text is a countdown like "5" or "Skip in 4s"
    if (/^\d+$/.test(text) || /skip\s+in\s+\d+/i.test(text)) {
      return true;
    }
    return false;
  }

  function triggerClick(el) {
    try {
      el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true }));
    } catch {
      // ignore if PointerEvent unsupported
    }
    el.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    el.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true }));
    el.click();
  }

  function findSkipButton() {
    for (const selector of SKIP_SELECTORS) {
      const candidates = document.querySelectorAll(selector);
      for (const el of candidates) {
        if (isVisibleAndClickable(el) && !isCountdownLabel(el)) {
          return el;
        }
      }
    }

    // Fallback: inspect visible buttons/role=button inside ad player area
    const adButtons = document.querySelectorAll(
      '.html5-video-player.ad-showing button, .html5-video-player.ad-showing [role="button"], .video-ads button, .ytp-ad-module button'
    );
    for (const btn of adButtons) {
      const label = (btn.textContent || "").replace(/\s+/g, " ").trim();
      const aria = (btn.getAttribute("aria-label") || "").trim();
      const matchesSkip =
        /^skip(\s+ads?)?$/i.test(label) ||
        /^skip(\s+ads?)?$/i.test(aria);
      if (matchesSkip && isVisibleAndClickable(btn) && !isCountdownLabel(btn)) {
        return btn;
      }
    }
    return null;
  }

  function checkAndSkip() {
    const now = Date.now();
    if (now - lastClickTime < 600) return;

    const skipBtn = findSkipButton();
    if (skipBtn) {
      lastClickTime = now;
      triggerClick(skipBtn);
      return;
    }

    const closeBtn = document.querySelector(OVERLAY_CLOSE_SELECTOR);
    if (isVisibleAndClickable(closeBtn)) {
      lastClickTime = now;
      triggerClick(closeBtn);
    }
  }

  const observer = new MutationObserver(() => {
    checkAndSkip();
  });

  if (document.body) {
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "style", "disabled", "aria-disabled"],
    });
  }

  // Backup poll across YouTube SPA navigations & timer transitions
  setInterval(checkAndSkip, 400);
})();
