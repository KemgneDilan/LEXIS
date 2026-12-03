import { VARIANTS, loadSettings } from "./lib.js";

const form = document.getElementById("form");
const status = document.getElementById("status");
const fields = {
  serverUrl: document.getElementById("serverUrl"),
  token: document.getElementById("token"),
  variante: document.getElementById("variante"),
};

const settings = await loadSettings();
for (const item of VARIANTS) fields.variante.append(new Option(item.name, item.id));
for (const [key, field] of Object.entries(fields)) field.value = settings[key];

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  let origin;
  try {
    origin = new URL(fields.serverUrl.value).origin;
  } catch {
    status.textContent = "Adresse invalide.";
    return;
  }
  // Les serveurs locaux sont autorisés d'office ; un serveur distant demande votre accord.
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)) {
    const granted = await chrome.permissions.request({ origins: [`${origin}/*`] });
    if (!granted) {
      status.textContent = "Autorisation refusée : l’extension ne pourra pas joindre ce serveur.";
      return;
    }
  }
  await chrome.storage.sync.set({
    serverUrl: origin,
    token: fields.token.value.trim(),
    variante: fields.variante.value,
  });
  status.textContent = "Options enregistrées.";
});
