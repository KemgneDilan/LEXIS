import { REGISTERS, callLexis, loadSettings } from "./lib.js";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: "lexis", title: "Lexis", contexts: ["selection"] });
    chrome.contextMenus.create({ id: "correct", parentId: "lexis", title: "Corriger", contexts: ["selection"] });
    chrome.contextMenus.create({ id: "separator", parentId: "lexis", type: "separator", contexts: ["selection"] });
    for (const register of REGISTERS) {
      chrome.contextMenus.create({ id: register.id, parentId: "lexis", title: `Registre ${register.name.toLowerCase()}`, contexts: ["selection"] });
    }
  });
});

function send(tabId, frameId, message) {
  return chrome.tabs.sendMessage(tabId, message, { frameId });
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab?.id || info.menuItemId === "lexis") return;
  const target = { tabId: tab.id, frameIds: [info.frameId ?? 0] };
  const frameId = info.frameId ?? 0;

  try {
    await chrome.scripting.executeScript({ target, files: ["content.js"] });
  } catch {
    return; // Pages protégées (chrome://, boutique d'extensions…) : rien à faire.
  }

  const captured = await send(tab.id, frameId, { type: "lexis:capture" }).catch(() => null);
  const text = (captured?.text || info.selectionText || "").trim();
  if (!text) return;

  const label = info.menuItemId === "correct"
    ? "Correction…"
    : `Registre ${REGISTERS.find((item) => item.id === info.menuItemId)?.name.toLowerCase()}…`;
  await send(tab.id, frameId, { type: "lexis:loading", label });

  try {
    const result = await callLexis(String(info.menuItemId), text, await loadSettings());
    await send(tab.id, frameId, { type: "lexis:result", ...result });
  } catch (error) {
    await send(tab.id, frameId, { type: "lexis:error", message: error.message });
  }
});
