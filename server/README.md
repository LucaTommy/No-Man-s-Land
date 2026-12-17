# The meeting point

Two players' computers cannot find each other on the internet by themselves. This small Cloudflare Worker introduces them when a friend opens a link, then they talk directly. It stores nothing and never sees the war.

- `door.js` is all of it, `wrangler.jsonc` says how to put it online.
- Try it on this computer: `npx wrangler dev` in this folder, then build the game with `VITE_DOOR=ws://localhost:8787`.
- Put it online: `npx wrangler login` once, then `npx wrangler deploy`. The address goes into `DOOR` in `src/net/room.js`.
- Only pages from tommi.ink and from your own computer may use it (`HOME` in `door.js`).
