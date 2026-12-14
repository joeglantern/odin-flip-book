import { readFile } from "node:fs/promises";
import http from "node:http";
import { homedir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { makeFinder } from "./giphy.js";
import { checkWord } from "./page/word.js";

const FILES = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/styles.css", ["styles.css", "text/css; charset=utf-8"]],
  ["/main.js", ["main.js", "text/javascript; charset=utf-8"]],
  ["/word.js", ["word.js", "text/javascript; charset=utf-8"]],
  ["/icon.svg", ["icon.svg", "image/svg+xml"]],
]);

const HEADERS = {
  "content-security-policy":
    "default-src 'none'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; " +
    "img-src 'self' https://*.giphy.com; media-src https://*.giphy.com; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
  "cache-control": "no-store",
};

export function makeServer({ find }) {
  return http.createServer(async (request, response) => {
    const send = (status, type, body) => response.writeHead(status, { ...HEADERS, "content-type": type }).end(body);
    const sendJson = (status, body) => send(status, "application/json", JSON.stringify(body));
    try {
      const { port } = request.socket.address();
      // Another site, or a name pointed at this computer, must not spend the calls.
      const ours = [`127.0.0.1:${port}`, `localhost:${port}`].includes(request.headers.host);
      const site = request.headers["sec-fetch-site"];
      if (request.method !== "GET") return sendJson(405, { problem: "method" });
      if (!ours) return sendJson(403, { problem: "site" });

      const { pathname, searchParams } = new URL(request.url, "http://127.0.0.1");
      if (pathname === "/gif") {
        if (site && site !== "same-origin") return sendJson(403, { problem: "site" });
        const { word } = checkWord(searchParams.get("word"));
        if (!word) return sendJson(400, { problem: "word" });
        const { status, body } = await find(word);
        return sendJson(status, body);
      }
      const file = FILES.get(pathname);
      if (!file) return send(404, "text/plain", "Not found");
      return send(200, file[1], await readFile(new URL(`page/${file[0]}`, import.meta.url)));
    } catch {
      return sendJson(502, { problem: "failed" });
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const keyFile = process.env.GIPHY_KEY_FILE ?? path.join(homedir(), "odin-private", "giphy-key.txt");
  const key = await readFile(keyFile, "utf8").then((text) => text.trim(), () => "");
  if (!key) {
    console.error("No GIPHY key found. The README says where to put it.");
    process.exit(1);
  }
  const port = Number(process.env.PORT ?? 8020);
  makeServer({ find: makeFinder({ key }) }).listen(port, "127.0.0.1", () => console.log(`Flip book is at http://127.0.0.1:${port}`));
}
