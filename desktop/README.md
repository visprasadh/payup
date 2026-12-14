# Pay Up! — LAN edition

The Pay Up! board game as a desktop app for playing with friends on the same network.
One person hosts; everyone else joins. Up to four seats per table, plus bots.

## Play

```sh
npm install
npm start
```

1. Type your name.
2. **Host**: your computer runs the table. The window title shows the address friends can use.
3. **Join**: tables on your network appear in the list automatically. If one doesn't (some
   routers block broadcasts), type the host's address, e.g. `192.168.1.20`.

Friends without the app can open `http://<host address>:47820` in any browser.

On first host, macOS/Windows may ask whether to allow incoming connections — allow it, or
friends can't reach you. Games are saved on the host and come back when it hosts again.

## How it works

The game (`game/index.html`) is the same single-file game that ran on Zoink, unchanged
apart from its runtime: `game/lan.js` provides the same `zoink.me/people/get/add/update/subscribe`
calls over a WebSocket to `server.js`, which keeps the tables, rejects stale writes
(the game retries), pushes every change to all players, and announces itself by UDP
broadcast on port 47821. Fonts are bundled so it works without internet.

- `node server.js` runs a headless host (tables saved to `tables.json`).
- `npm start -- --profile=b` runs a second copy with its own identity, to try two players on one machine.

## Build

```sh
npm run dist -- --mac --arm64 --x64   # dist/Pay Up!-1.0.0-arm64-mac.zip, dist/Pay Up!-1.0.0-mac.zip
npm run dist -- --win --x64           # dist/Pay Up!-1.0.0-win.zip
```

Builds are unsigned: on macOS, right-click the app → Open the first time; on Windows,
choose "More info → Run anyway".
