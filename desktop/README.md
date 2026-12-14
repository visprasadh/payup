# Pay Up! — desktop edition

The Pay Up! board game as a desktop app for playing with friends, on the same network
or over the internet. One person hosts; everyone else joins. Up to four seats per table, plus bots.

## Play

```sh
npm install
npm start
```

1. Type your name.
2. **Host**: your computer runs the table. An online code like `69-daisy-dune` appears in
   the corner of the table (and under Table → Copy Online Code). Send it to friends.
3. **Join online**: type the code a friend sent you. Works across the internet.
4. **Join on your network**: tables nearby appear in the list automatically. If one doesn't
   (some routers block broadcasts), type the host's address, e.g. `192.168.1.20`.

The code stays the same each time you host, so friends can rejoin; Table → New Online Code
makes a fresh one.

Friends without the app can open `http://<host address>:47820` in any browser.

On first host, macOS/Windows may ask whether to allow incoming connections — allow it, or
friends can't reach you. Games are saved on the host and come back when it hosts again.

## On the web

The same game runs at **https://visprasadh.github.io/payup/** with nothing to install:
Host in your browser (keep the tab open) and send friends the code or link. There, the host's
tab keeps the tables (`game/table.js`, saved in the browser) and serves friends over WebRTC.
Web and desktop players can share a table. `npm run build:web` builds the site into `site/`;
`.github/workflows/pages.yml` publishes it on every push to `main`.

## Online play

Online play is peer-to-peer WebRTC ([Trystero](https://github.com/dmotz/trystero)):
players find each other through public Nostr relays, using the code as the room name and
as the password that encrypts the handshake; game traffic then flows directly between
computers, encrypted. The host's computer still keeps the table, exactly as on a LAN —
a hidden window on the host joins the room and connects each friend to the local server.

### Players on different networks: the relay (TURN)

Many networks can't connect directly to each other: mobile data and ISPs that use
carrier-grade NAT, hotspots, and office or university Wi-Fi. Then a guest sees
*"Found the table, but your two networks can't connect directly"*, and the game needs a
TURN relay to pass traffic between them. Add one in `game/config.js`:

```js
window.PAYUP_CONFIG = {
  turn: [{ urls: ['turn:standard.relay.metered.ca:80', 'turn:standard.relay.metered.ca:80?transport=tcp',
                  'turns:standard.relay.metered.ca:443?transport=tcp'],
           username: '…', credential: '…' }],
};
```

The credentials are visible to anyone who opens the site, so use a free-plan account
(e.g. Metered's free plan); the worst misuse can do is use up its monthly allowance.
A Pay Up! game sends very little data, so the allowance goes a long way. The desktop app
reads the same file, and also `turn.json` in its data folder (`~/Library/Application
Support/Pay Up!` on macOS, `%APPDATA%\\Pay Up!` on Windows) with the same list.

To test the relay, add `relay=only` to the table's address (e.g.
`table.html?relay=only&online=7-tiger-harbour`); this forbids direct connections.

## How it works

The game (`game/index.html`) is the same single-file game that ran on Zoink, unchanged
apart from its runtime: `game/lan.js` provides the same `zoink.me/people/get/add/update/subscribe`
calls over a WebSocket (LAN) or a WebRTC data channel (online, `game/online.js`) to `server.js`, which keeps the tables, rejects stale writes
(the game retries), pushes every change to all players, and announces itself by UDP
broadcast on port 47821. Fonts are bundled so it works without internet.

- `node server.js` runs a headless LAN host (tables saved to `tables.json`).
- `PAYUP_PORT=47830 npm start` hosts on another port.
- `npm start -- --profile=b` runs a second copy with its own identity, to try two players on one machine.

## Build

`npm start` and `npm run dist` first bundle the WebRTC library into `game/vendor/rtc.js`.

```sh
npm run dist -- --mac --arm64 --x64   # dist/Pay Up!-1.0.0-arm64-mac.zip, dist/Pay Up!-1.0.0-mac.zip
npm run dist -- --win --x64           # dist/Pay Up!-1.0.0-win.zip
```

Builds are unsigned: on macOS, right-click the app → Open the first time; on Windows,
choose "More info → Run anyway".
