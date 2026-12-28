# Realm of the Bad God

A co-op bullet-hell game with permanent death, played in the browser with everyone who is online. Built with Three.js and a small Node server. All names, characters, maps and pixel art are original to this project.

## Run it

Needs Node 22.13 or newer.

    npm install
    npm run dev      # builds the page, then serves the game at http://localhost:3000

Open a second browser profile to see two players together. `npm test` runs the automated tests.

## How it plays

You start in the Hearth, a safe hub with your vault. A portal leads to a realm: one large island with six regions that get harder as you go north. Free each region's beacon to travel there, beat the champions, and fill the realm score. Then the realm closes and everyone inside is pulled into the Bad God's castle. If you die, that character is gone; the vault stays.

## How it stays light on traffic

- The server sends a map's seed, and the browser builds the same map from it.
- An enemy volley is one 8-byte message, however many shots it has. The browser animates them.
- Players only hear about things within 28 tiles, less often the further away they are.
- All art is drawn from text at startup, so there are no image downloads.

The server decides every hit, kill and item. The browser only reports movement, aim and requests.

## Load test

    npm run loadtest -- 300 20            # 300 players hunting for 20 seconds
    npm run loadtest -- 300 20 --crowd    # each realm piled onto one boss

## Settings

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | 3000 | Port to listen on |
| `DB_FILE` | `data/game.db` | Where accounts and characters are saved. Keep this on a disk that survives restarts |
| `MAX_CLIENTS` | 700 | Connections allowed at once |
| `REALM_GOAL` | 4000 | Score needed to close a realm |
| `NODE_ENV` | | Set to `production` to keep page files in memory |

`GET /health` shows player counts and server step times. All players must be on one server process.

## Layout

- `shared/` rules, items, enemies, map generator and network format, used by both sides
- `server/` the game itself, saves and web server
- `client/` drawing, controls and panels
