// The flip book on Cloudflare. The page comes from ./page as static files, and /gif runs here,
// so the GIPHY key stays a secret on Cloudflare (env.GIPHY_KEY) and never reaches the browser.
import { makeFinder } from "./giphy.js";
import { checkWord } from "./page/word.js";

const HEADERS = {
  "content-security-policy":
    "default-src 'none'; script-src 'self' https://static.cloudflareinsights.com; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; " +
    "img-src 'self' https://*.giphy.com; media-src https://*.giphy.com; connect-src 'self' https://cloudflareinsights.com; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
};

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...HEADERS, "content-type": "application/json", "cache-control": "no-store" },
  });

let find;

export default {
  async fetch(request, env) {
    try {
      const url = new URL(request.url);
      if (request.method !== "GET") return json(405, { problem: "method" });

      if (url.pathname === "/gif") {
        // Only this page may spend the calls: other sites are refused by the browser's own header.
        const site = request.headers.get("sec-fetch-site");
        if (site && site !== "same-origin") return json(403, { problem: "site" });
        const { word } = checkWord(url.searchParams.get("word"));
        if (!word) return json(400, { problem: "word" });
        if (!env.GIPHY_KEY) return json(503, { problem: "failed" });
        find ??= makeFinder({ key: env.GIPHY_KEY, fetch: (...args) => fetch(...args) });
        const { status, body } = await find(word);
        return json(status, body);
      }

      const file = await env.ASSETS.fetch(request);
      const response = new Response(file.body, file);
      for (const [name, value] of Object.entries(HEADERS)) response.headers.set(name, value);
      return response;
    } catch {
      return json(502, { problem: "failed" });
    }
  },
};
