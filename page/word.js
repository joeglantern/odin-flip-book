export const LONGEST = 50;

// One rule for the page and the server. GIPHY reads @ and # as commands, so they are left out.
export function checkWord(text) {
  const word = String(text ?? "").trim().replace(/ +/g, " ");
  const { length } = [...word];
  if (length === 0) return { problem: "Type a word first." };
  if (length > LONGEST) return { problem: `That is ${length} characters. The most is ${LONGEST}.` };
  if (!/^[\p{L}\p{M}\p{N} '’.,!?-]+$/u.test(word)) return { problem: "Use letters, numbers and spaces." };
  return { word };
}
