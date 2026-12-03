// Injecté à la demande dans la page : capture la sélection, affiche le résultat
// dans un panneau isolé (Shadow DOM) et peut remplacer la sélection d'origine.
(() => {
  if (window.__lexisLoaded) return;
  window.__lexisLoaded = true;

  let saved = null;
  let host = null;

  function capture() {
    const active = document.activeElement;
    const isField = active && (active.tagName === "TEXTAREA" || (active.tagName === "INPUT" && /^(text|search|email|url)$/i.test(active.type)));
    if (isField && active.selectionStart !== active.selectionEnd) {
      saved = { kind: "field", element: active, start: active.selectionStart, end: active.selectionEnd };
      return active.value.slice(active.selectionStart, active.selectionEnd);
    }
    const selection = window.getSelection();
    if (!selection || !selection.rangeCount) {
      saved = null;
      return "";
    }
    const range = selection.getRangeAt(0).cloneRange();
    const container = range.commonAncestorContainer;
    const element = container.nodeType === Node.ELEMENT_NODE ? container : container.parentElement;
    const editable = element?.closest("[contenteditable=''], [contenteditable='true'], [contenteditable='plaintext-only']");
    saved = { kind: editable ? "editable" : "static", range, editable };
    return selection.toString();
  }

  function replace(text) {
    if (!saved) return false;
    if (saved.kind === "field") {
      const { element, start, end } = saved;
      element.focus();
      element.setRangeText(text, start, end, "end");
      element.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    }
    if (saved.kind === "editable") {
      saved.editable.focus();
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(saved.range);
      // insertText conserve l'historique d'annulation et fonctionne dans la plupart des éditeurs riches.
      if (!document.execCommand("insertText", false, text)) {
        saved.range.deleteContents();
        saved.range.insertNode(document.createTextNode(text));
      }
      return true;
    }
    return false;
  }

  const STYLE = `
    :host { all: initial; }
    .panel { position: fixed; right: 20px; bottom: 20px; z-index: 2147483647; width: min(420px, calc(100vw - 40px));
      max-height: 70vh; overflow: auto; box-sizing: border-box; padding: 16px; border-radius: 14px; background: #fff; color: #1d1f24;
      box-shadow: 0 16px 48px rgba(0,0,0,.22); font: 14px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
    @media (prefers-color-scheme: dark) { .panel { background: #1f2026; color: #ecebe7; } .why li { color: #c3c2bd; } }
    header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; font-weight: 700; }
    header span { color: #c2364f; }
    .text { margin: 0 0 12px; font: 16px/1.6 Georgia, serif; white-space: pre-wrap; }
    .muted { opacity: .7; }
    .error { color: #c2364f; }
    .actions { display: flex; gap: 8px; flex-wrap: wrap; }
    button { font: inherit; font-weight: 600; border: 0; border-radius: 999px; padding: 8px 14px; cursor: pointer; background: #ecebe7; color: #1d1f24; }
    button.primary { background: #1d1f24; color: #fff; }
    button.close { background: transparent; color: inherit; padding: 4px 8px; font-size: 18px; line-height: 1; }
    details { margin: 0 0 12px; font-size: 13px; }
    summary { cursor: pointer; opacity: .75; }
    .why { margin: 8px 0 0; padding-left: 18px; }
    del { color: #9d2b2b; } ins { color: #17603a; text-decoration: none; }
  `;

  function panel() {
    if (!host || !host.isConnected) {
      host = document.createElement("lexis-panel");
      host.attachShadow({ mode: "open" });
      document.documentElement.append(host);
    }
    const root = host.shadowRoot;
    root.innerHTML = `<style>${STYLE}</style><div class="panel" role="dialog" aria-label="Lexis"><header>Lexis<span>.</span><button class="close" aria-label="Fermer">×</button></header><div class="body"></div></div>`;
    root.querySelector(".close").addEventListener("click", () => host.remove());
    return root.querySelector(".body");
  }

  function element(tag, props = {}, children = []) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.type === "lexis:capture") {
      sendResponse({ text: capture() });
      return;
    }
    const body = panel();
    if (message.type === "lexis:loading") {
      body.append(element("p", { className: "muted", textContent: message.label }));
    } else if (message.type === "lexis:error") {
      body.append(element("p", { className: "error", textContent: message.message }));
    } else if (message.type === "lexis:result") {
      body.append(element("p", { className: "text", textContent: message.text }));
      if (message.explanations?.length) {
        body.append(element("details", {}, [
          element("summary", { textContent: "Pourquoi ces choix ?" }),
          element("ul", { className: "why" }, message.explanations.map((item) => element("li", {}, [
            ...(item.before ? [element("del", { textContent: item.before }), " → "] : []),
            ...(item.after ? [element("ins", { textContent: item.after }), " : "] : []),
            item.reason,
          ]))),
        ]));
      }
      const actions = element("div", { className: "actions" });
      if (saved && saved.kind !== "static") {
        actions.append(element("button", {
          className: "primary",
          textContent: "Remplacer la sélection",
          onclick: () => {
            if (replace(message.text)) host.remove();
          },
        }));
      }
      const copy = element("button", { textContent: "Copier" });
      copy.onclick = async () => {
        await navigator.clipboard.writeText(message.text);
        copy.textContent = "Copié";
      };
      actions.append(copy);
      body.append(actions);
    }
  });
})();
