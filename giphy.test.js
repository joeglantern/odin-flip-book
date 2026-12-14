import assert from "node:assert/strict";
import { test } from "node:test";
import { makeFinder } from "./giphy.js";

const KEY = "made-up-for-tests";
const gif = (more = {}) => ({
  id: "abc123",
  url: "https://giphy.com/gifs/cat-abc123",
  title: "Cat GIF",
  alt_text: "A cat falls off a shelf.",
  rating: "g",
  images: {
    original: { mp4: "https://media1.giphy.com/media/abc123/giphy.mp4", width: "480", height: "270" },
    original_still: { url: "https://media1.giphy.com/media/abc123/giphy_s.gif" },
  },
  ...more,
});
const answer = (data, status = 200) => ({ ok: status < 400, status, json: async () => ({ data, meta: { status } }) });

function finder(reply, options = {}) {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url: new URL(url), init });
    return typeof reply === "function" ? reply(calls.length) : reply;
  };
  return { calls, find: makeFinder({ key: KEY, fetch, ...options }) };
}

test("asks the random endpoint for the word, at the safest rating", async () => {
  const { calls, find } = finder(answer(gif()));
  await find("cats & dogs");
  const { url, init } = calls[0];
  assert.equal(url.origin + url.pathname, "https://api.giphy.com/v1/gifs/random");
  assert.equal(url.searchParams.get("tag"), "cats & dogs");
  assert.equal(url.searchParams.get("rating"), "g");
  assert.ok(init.signal instanceof AbortSignal);
});

test("passes on only what the page needs", async () => {
  const { find } = finder(answer(gif({ analytics: { onload: { url: `https://x/?k=${KEY}` } } })));
  assert.deepEqual(await find("cats"), {
    status: 200,
    body: {
      about: "A cat falls off a shelf.",
      page: "https://giphy.com/gifs/cat-abc123",
      video: "https://media1.giphy.com/media/abc123/giphy.mp4",
      still: "https://media1.giphy.com/media/abc123/giphy_s.gif",
    },
  });
});

test("falls back to the title when there is no description", async () => {
  const { find } = finder(answer(gif({ alt_text: "" })));
  assert.equal((await find("cats")).body.about, "Cat GIF");
});

test("says so when nothing matches", async () => {
  assert.deepEqual(await finder(answer([])).find("zxqv"), { status: 404, body: { problem: "none" } });
});

for (const [name, data] of [
  ["a higher rating than asked for", gif({ rating: "r" })],
  ["a video from somewhere else", gif({ images: { original: { mp4: "https://giphy.com.evil.test/a.mp4" }, original_still: { url: "https://media1.giphy.com/a.gif" } } })],
  ["a link that isn't a web page", gif({ url: "javascript:alert(1)" })],
  ["no picture at all", gif({ images: {} })],
]) {
  test(`refuses ${name}`, async () => {
    assert.deepEqual(await finder(answer(data)).find("cats"), { status: 502, body: { problem: "failed" } });
  });
}

for (const [name, reply] of [
  ["a refused key", answer([], 401)],
  ["a server error", answer([], 500)],
  ["an answer that isn't JSON", { ok: true, status: 200, json: async () => { throw new SyntaxError(`bad ${KEY}`); } }],
  ["no connection", () => { throw new TypeError(`fetch failed https://api.giphy.com/?api_key=${KEY}`); }],
]) {
  test(`turns ${name} into one plain answer, without the key`, async () => {
    const result = await finder(reply).find("cats");
    assert.deepEqual(result, { status: 502, body: { problem: "failed" } });
  });
}

test("GIPHY's own limit stops further calls for a while", async () => {
  let time = 0;
  const { calls, find } = finder(answer([], 429), { now: () => time });
  assert.deepEqual(await find("cats"), { status: 429, body: { problem: "limit", minutes: 60 } });
  time = 10 * 60_000;
  assert.deepEqual(await find("cats"), { status: 429, body: { problem: "limit", minutes: 50 } });
  assert.equal(calls.length, 1);
});

test("never makes more than 100 calls in any hour", async () => {
  let time = 0;
  const { calls, find } = finder(answer(gif()), { now: () => time });
  for (let call = 0; call < 100; call += 1) {
    time = call * 1000;
    assert.equal((await find("cats")).status, 200);
  }
  time = 37 * 60_000;
  assert.deepEqual(await find("cats"), { status: 429, body: { problem: "limit", minutes: 23 } });
  assert.equal(calls.length, 100);
  time = 60 * 60_000;
  assert.equal((await find("cats")).status, 200);
});
