# Flip book

Type a word and get a GIF for it. A GIF is a few pictures flicked past again and again, so the page is a flip book: pages flick while it looks, and a thumb holds the page when you pause.

Made for The Odin Project's lesson on working with APIs.

Live: https://odin-flip-book.pages-hold.workers.dev

## Run

It needs Node 22 and a free key from the [GIPHY developer dashboard](https://developers.giphy.com/dashboard/). Nothing has to be installed.

1. Save the key, and nothing else, in `odin-private/giphy-key.txt` in your home folder. To keep it elsewhere, set `GIPHY_KEY_FILE` to its path.
2. Run `npm start` and open http://127.0.0.1:8020.

`npm test` uses made-up answers, so it needs no key and spends no calls.

## Online

The live copy runs as a Cloudflare Worker (`worker.js`). The page is served as static files, `/gif` runs on the Worker, and the key is a Worker secret called `GIPHY_KEY`, so it never reaches the browser. Deploy with `npx wrangler deploy`, and set the key once with `npx wrangler secret put GIPHY_KEY`.

## Why there is a server

The lesson puts the key in the page, and says this is only fine for practice: anyone who opens the page can read the key in its requests. Here the key stays in a file outside the project. A small server reads it, asks GIPHY, and hands the page four things: a description, a link, a video and a still picture.

- It listens on 127.0.0.1 only, so no other computer can reach it, and it turns away requests from other websites.
- It accepts one search word or phrase of up to 50 characters, and checks it again even though the page did.
- It asks for rating G, GIPHY's safest, and refuses anything rated higher.
- GIPHY's errors can contain the full address, key included. The page only ever hears "none", "limit" or "failed".
- It stops at 100 calls an hour, which is what a free key allows. The page says when to come back, and opens again by itself.

It uses GIPHY's Random endpoint, as the lesson does. GIPHY asks for Search and Trending to be called straight from the browser, so those two would not suit this design.

## Moving pictures

Every GIF can be paused, and the next one stays paused too. If the device asks for less motion, GIFs start still. They are shown as GIPHY's video versions, because a page can't pause a GIF file.
