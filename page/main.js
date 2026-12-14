import { checkWord } from "./word.js";

const find = (id) => document.getElementById(id);
const [book, gif, note, help, input] = ["book", "gif", "note", "help", "word"].map(find);
const SLOWEST = 12_000;

let word;
let request;
let opensAt = 0;
// GIFs never stop by themselves. Anyone who has asked their device for less motion starts with a still one.
let moving = !matchMedia("(prefers-reduced-motion: reduce)").matches;

function comeBack() {
  const minutes = Math.ceil((opensAt - Date.now()) / 60_000);
  return `Come back in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`;
}

const MESSAGES = {
  none: () => [`Nothing for “${word}”`, "Try another word."],
  failed: () => ["GIPHY didn’t answer", "Check your connection, then try again."],
  limit: () => ["No more GIFs this hour", comeBack()],
  ready: () => ["You can search again", "The hour is up."],
};

function show(state, [title, detail] = []) {
  book.dataset.state = state;
  gif.hidden = state !== "shown";
  note.hidden = state === "shown";
  if (title) {
    note.querySelector("h2").textContent = title;
    note.querySelector("p").textContent = detail;
    find("news").textContent = `${title}. ${detail}`;
  }
  const another = find("another");
  another.textContent = ["failed", "limit", "ready"].includes(state) ? "Try again" : "Another one";
  another.setAttribute("aria-disabled", String(["finding", "none", "limit"].includes(state)));
  find("find").setAttribute("aria-disabled", String(state === "limit"));
  // A screen reader reads the reason along with the button.
  for (const button of [another, find("find")]) {
    if (state === "limit") button.setAttribute("aria-describedby", "note");
    else button.removeAttribute("aria-describedby");
  }
  find("hold").setAttribute("aria-disabled", String(state !== "shown"));
  if (state !== "shown") find("powered").href = "https://giphy.com";
  hold();
}

// Counts the minutes down on the cover, and opens the book again by itself.
function shut(minutes) {
  opensAt = Date.now() + minutes * 60_000;
  show("limit", MESSAGES.limit());
  const timer = setInterval(() => {
    if (Date.now() < opensAt) {
      note.querySelector("p").textContent = comeBack();
      return;
    }
    clearInterval(timer);
    tellInput();
    show("ready", MESSAGES.ready());
  }, 1000);
}

const isShut = () => book.dataset.state === "limit";
const notYet = () => {
  help.textContent = `Not yet. ${comeBack()}`;
};

function hold() {
  const shown = book.dataset.state === "shown";
  book.classList.toggle("held", shown && !moving);
  const [pause, play] = find("hold").children;
  pause.toggleAttribute("data-off", !moving);
  play.toggleAttribute("data-off", moving);
  if (shown && moving) gif.play().catch(() => {});
  else gif.pause();
}

// The video counts as arrived once its first picture can be drawn.
function load({ video, still, about }, signal) {
  return new Promise((resolve, reject) => {
    const once = { once: true, signal };
    gif.addEventListener("loadeddata", resolve, once);
    gif.addEventListener("error", reject, once);
    signal.addEventListener("abort", reject, { once: true });
    gif.poster = still;
    gif.setAttribute("aria-label", about);
    gif.src = video;
    gif.load();
  });
}

async function getGif() {
  request?.abort();
  const mine = new AbortController();
  request = mine;
  const { signal } = mine;
  const tooSlow = setTimeout(() => mine.abort(), SLOWEST);
  show("finding", [`Finding “${word}”`, ""]);

  try {
    // fetch only rejects when nothing came back. A 404 or 429 is still an answer, so it is checked by hand.
    const response = await fetch(`/gif?${new URLSearchParams({ word })}`, { signal });
    const answer = await response.json();
    if (!response.ok) {
      if (request !== mine) return;
      const problem = ["none", "limit"].includes(answer.problem) ? answer.problem : "failed";
      if (problem === "limit") shut(answer.minutes);
      else show(problem, MESSAGES[problem]());
      return;
    }
    await load(answer, signal);
    if (request !== mine) return;
    show("shown");
    find("powered").href = answer.page;
    find("news").textContent = `GIF: ${answer.about}`;
  } catch {
    if (request === mine) show("failed", MESSAGES.failed());
  } finally {
    clearTimeout(tooSlow);
  }
}

function tellInput(problem = "") {
  help.textContent = problem;
  input.setAttribute("aria-invalid", String(problem !== ""));
}

document.querySelector("form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (isShut()) {
    notYet();
    return;
  }
  const { word: next, problem } = checkWord(input.value);
  tellInput(problem);
  if (problem) {
    input.focus();
    return;
  }
  word = next;
  getGif();
});
input.addEventListener("input", () => tellInput());

find("another").addEventListener("click", ({ currentTarget }) => {
  if (isShut()) notYet();
  else if (currentTarget.getAttribute("aria-disabled") !== "true") getGif();
});
find("hold").addEventListener("click", ({ currentTarget }) => {
  if (currentTarget.getAttribute("aria-disabled") === "true") return;
  moving = !moving;
  hold();
});

word = checkWord(input.value).word ?? "cats";
getGif();
