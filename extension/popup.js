import { REGISTERS, callLexis, loadSettings } from "./lib.js";

const text = document.getElementById("text");
const register = document.getElementById("register");
const output = document.getElementById("output");
const result = document.getElementById("result");
const buttons = [document.getElementById("rewrite"), document.getElementById("correct")];

const settings = await loadSettings();
for (const item of REGISTERS) register.append(new Option(item.name, item.id, false, item.id === settings.registre));

async function run(action) {
  const value = text.value.trim();
  if (!value) {
    text.focus();
    return;
  }
  buttons.forEach((button) => { button.disabled = true; });
  output.hidden = false;
  result.className = "result";
  result.textContent = "…";
  try {
    const data = await callLexis(action, value, await loadSettings());
    result.textContent = data.text;
  } catch (error) {
    result.className = "result error";
    result.textContent = error.message;
  } finally {
    buttons.forEach((button) => { button.disabled = false; });
  }
}

register.addEventListener("change", () => chrome.storage.sync.set({ registre: register.value }));
buttons[0].addEventListener("click", () => run(register.value));
buttons[1].addEventListener("click", () => run("correct"));
text.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") run(register.value);
});
document.getElementById("copy").addEventListener("click", async (event) => {
  await navigator.clipboard.writeText(result.textContent);
  event.target.textContent = "Copié";
});
text.focus();
