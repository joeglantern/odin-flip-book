const HOUR = 60 * 60_000;
const failed = { status: 502, body: { problem: "failed" } };

const fromGiphy = (address) => {
  try {
    const { protocol, hostname } = new URL(address);
    return protocol === "https:" && (hostname === "giphy.com" || hostname.endsWith(".giphy.com"));
  } catch {
    return false;
  }
};

// Makes the one function that talks to GIPHY. The key goes in here and never comes out:
// every error becomes the same plain answer, because the originals can contain the address, and the key with it.
export function makeFinder({ key, fetch = globalThis.fetch, now = Date.now, limit = 100 }) {
  let calls = [];
  let blockedUntil = 0;

  const overLimit = () => ({ status: 429, body: { problem: "limit", minutes: Math.ceil((blockedUntil - now()) / 60_000) } });

  return async function find(word) {
    calls = calls.filter((time) => now() - time < HOUR);
    if (calls.length >= limit) blockedUntil = Math.max(blockedUntil, calls[0] + HOUR);
    if (now() < blockedUntil) return overLimit();
    calls.push(now());

    try {
      const address = new URL("https://api.giphy.com/v1/gifs/random");
      address.search = new URLSearchParams({ api_key: key, tag: word, rating: "g" });
      const response = await fetch(address, { signal: AbortSignal.timeout(8000) });
      if (response.status === 429) {
        blockedUntil = now() + HOUR;
        return overLimit();
      }
      if (!response.ok) return failed;
      const { data } = await response.json();
      if (Array.isArray(data) && data.length === 0) return { status: 404, body: { problem: "none" } };

      const body = {
        about: String(data.alt_text || data.title || "A GIF"),
        page: data.url,
        video: data.images.original.mp4,
        still: data.images.original_still.url,
      };
      const safe = ["g", "y"].includes(data.rating) && [body.page, body.video, body.still].every(fromGiphy);
      return safe ? { status: 200, body } : failed;
    } catch {
      return failed;
    }
  };
}
