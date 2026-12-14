import assert from "node:assert/strict";
import http from "node:http";
import { after, before, test } from "node:test";
import { checkWord } from "./page/word.js";
import { makeServer } from "./server.js";

let server;
let port;
let asked = [];
const find = async (word) => {
  asked.push(word);
  if (word === "crash") throw new Error("secret detail");
  return { status: 200, body: { about: word } };
};

const get = (path, headers = {}, method = "GET") =>
  new Promise((resolve, reject) => {
    http
      .request({ host: "127.0.0.1", port, path, method, headers: { host: `127.0.0.1:${port}`, ...headers } }, (response) => {
        let text = "";
        response.on("data", (part) => (text += part)).on("end", () => resolve({ status: response.statusCode, headers: response.headers, text }));
      })
      .on("error", reject)
      .end();
  });

before(async () => {
  server = makeServer({ find });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = server.address().port;
});
after(() => server.close());

test("serves the page with a strict policy", async () => {
  const { status, headers } = await get("/");
  assert.equal(status, 200);
  assert.match(headers["content-type"], /text\/html/);
  assert.match(headers["content-security-policy"], /default-src 'none'/);
});

test("serves only the page's own files", async () => {
  for (const path of ["/server.js", "/../server.js", "/%2e%2e/server.js", "/..%5cserver.js", "/package.json", "/.gitignore", "/__proto__"]) {
    assert.equal((await get(path)).status, 404, path);
  }
});

test("counts characters, spaces included, and says so", () => {
  assert.deepEqual(checkWord("a ".repeat(30)), { problem: "That is 59 characters. The most is 50." });
  assert.equal(checkWord("\u00e9".repeat(50)).problem, undefined);
});

test("asks for the trimmed word", async () => {
  asked = [];
  const { status, text } = await get("/gif?word=%20happy%20%20dance%20");
  assert.equal(status, 200);
  assert.equal(JSON.parse(text).about, "happy dance");
  assert.deepEqual(asked, ["happy dance"]);
});

test("checks the word again, whatever the page did", async () => {
  asked = [];
  for (const query of ["", "?word=", "?word=%20", `?word=${"a".repeat(51)}`, "?word=%40someone", "?word=%3Cb%3E", "?word=a%00b", "?word=cats%26rating%3Dr"]) {
    const { status, text } = await get(`/gif${query}`);
    assert.equal(status, 400, query);
    assert.deepEqual(JSON.parse(text), { problem: "word" });
  }
  assert.deepEqual(asked, []);
});

test("other sites can't spend the calls", async () => {
  asked = [];
  assert.equal((await get("/gif?word=cats", { "sec-fetch-site": "cross-site" })).status, 403);
  assert.equal((await get("/gif?word=cats", { host: "evil.test" })).status, 403);
  assert.deepEqual(asked, []);
});

test("only answers GET", async () => assert.equal((await get("/gif?word=cats", {}, "POST")).status, 405));

test("an unexpected error says nothing about itself", async () => {
  const { status, text } = await get("/gif?word=crash");
  assert.equal(status, 502);
  assert.deepEqual(JSON.parse(text), { problem: "failed" });
});
