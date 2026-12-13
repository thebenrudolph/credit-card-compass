/**
 * MV3 service worker. Kept thin: Chrome stops it when idle, so no state lives here.
 * Phase 1: open the welcome screen in a tab on first install.
 * Later phases add the weekly catalogue refresh (chrome.alarms) and the checkout badge.
 */
chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === chrome.runtime.OnInstalledReason.INSTALL) {
    chrome.tabs.create({ url: chrome.runtime.getURL("popup.html?tab=1") });
  }
});
