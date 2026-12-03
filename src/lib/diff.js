const TOKEN = /\s+|[\p{L}\p{N}’'-]+|[^\s\p{L}\p{N}]/gu;
const MAX_CELLS = 2_500_000;

export function tokenize(text) {
  return String(text).match(TOKEN) || [];
}

function push(parts, type, text) {
  const last = parts[parts.length - 1];
  if (last && last.type === type) last.text += text;
  else parts.push({ type, text });
}

/**
 * Différence mot à mot entre deux textes (plus longue sous-séquence commune).
 * Renvoie une liste de segments { type: "same" | "del" | "add", text }.
 */
export function diffWords(before, after) {
  const a = tokenize(before);
  const b = tokenize(after);

  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start += 1;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA -= 1;
    endB -= 1;
  }

  const parts = [];
  if (start) push(parts, "same", a.slice(0, start).join(""));

  const midA = a.slice(start, endA);
  const midB = b.slice(start, endB);
  const n = midA.length;
  const m = midB.length;

  if (n * m > MAX_CELLS) {
    if (n) push(parts, "del", midA.join(""));
    if (m) push(parts, "add", midB.join(""));
  } else if (n || m) {
    const width = m + 1;
    const table = new Uint32Array((n + 1) * width);
    for (let i = n - 1; i >= 0; i -= 1) {
      for (let j = m - 1; j >= 0; j -= 1) {
        table[i * width + j] = midA[i] === midB[j]
          ? table[(i + 1) * width + j + 1] + 1
          : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
      }
    }
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (midA[i] === midB[j]) {
        push(parts, "same", midA[i]);
        i += 1;
        j += 1;
      } else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) {
        push(parts, "del", midA[i]);
        i += 1;
      } else {
        push(parts, "add", midB[j]);
        j += 1;
      }
    }
    while (i < n) push(parts, "del", midA[i++]);
    while (j < m) push(parts, "add", midB[j++]);
  }

  if (endA < a.length) push(parts, "same", a.slice(endA).join(""));
  return parts;
}

/** Part des mots modifiés, de 0 à 1. */
export function changeRatio(parts) {
  let changed = 0;
  let total = 0;
  for (const part of parts) {
    const words = tokenize(part.text).filter((token) => token.trim()).length;
    if (part.type !== "add") total += words;
    if (part.type !== "same") changed += words;
  }
  return total ? Math.min(1, changed / (2 * total)) : 0;
}
