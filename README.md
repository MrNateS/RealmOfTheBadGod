# Domain of the Rad Deity

A co-op bullet-hell game with permanent death, played in the browser with everyone who is online. Built with Three.js and a small Node server. All names, characters, maps and pixel art are original to this project.

## Run it

Needs Node 22.13 or newer.

    npm install
    npm run dev      # builds the page, then serves the game at http://localhost:3000

Open a second browser profile to see two players together. `npm test` runs the automated tests.

## How it plays

You start in the Hearth, a safe hub with your vault. A portal leads to a realm: one large island with 21 regions that get harder as you go north. Free each region's beacon to travel there, beat the champions, and fill the realm score. Then the realm closes and everyone inside is pulled into the Rad Deity's castle. If you die, that character is gone; the vault stays.

**Classes.** Six are open from the start. The other 14 unlock by levelling, each from the class named on its card.

**Dungeons.** Sixteen, each opened by the creatures of its region. After the Rad Deity falls in his castle, an Unsigned Invitation opens a harder fight below it, and that one can drop the key to the last.

**Account.** Fame earns stars (shown beside your name), and buys eggs, essences, vault space and character slots at the Hearth. Clearing certain dungeons with every stat at its limit raises one stat of that class for good. A season lasts a calendar month and is worked out from the date (`shared/progress.js`), so nobody has to start it.

**Social.** Trades need both sides to accept the same offer, and are saved together. Each guild is one saved document. Pets are drawn by each browser; the server only sends which kind follows whom.

| Key | Opens |
| --- | --- |
| `T` `G` `B` | People and trading, guild, pets |
| `J` `K` `O` | Season, stars and boosts, shop |

## How it stays light on traffic

- The server sends a map's seed, and the browser builds the same map from it.
- An enemy volley is one 8-byte message, however many shots it has. The browser animates them.
- Players only hear about things within 28 tiles, less often the further away they are.
- Positions are sent as two-byte steps, and players with nothing dangerous near them get half as many updates.
- The page is compressed once at start, and returning visitors download nothing if it has not changed.
- With nobody connected the server only ticks over once a second.
- All art is drawn from text at startup, so there are no image downloads.

The server decides every hit, kill and item. The browser only reports movement, aim and requests.

## AI players

Up to 18 computer-controlled players share the world, and are marked "AI" by their names and in chat. Each has its own personality: some help, some hunt alone, some only talk in the Hearth. They move, shoot, loot, level and die by the same rules as everyone else. They are only there while a person is online, and make room as more people join. Their chat is written lines and simple keyword matching (`server/talk.js`), with no outside service.

## Looks

`L` steps through 17 picture filters while playing, and Shift + `L` goes back. The browser remembers the choice. A look is a chain of small screen filters (`client/looks.js`) run over the finished frame (`client/filters.js`), so no sprite, tile or map changes and nothing is sent or downloaded. With no look chosen the game draws exactly as before.

Some places have a look of their own (`PLACES` in `client/looks.js`): stained glass in the Unlit Choir, the Amber Hive and Glasswood; tabletop miniature in the Overgrown Maze, the Vault Under the Ice and Petalreach; noir rain in the Midnight Orchard, the Endless Ledger and Thunderlea; fever dream in the Mulch Cellar, the Glimmerdeep and Fernmaw. It fades in on arrival, `L` goes back to the player's own look until they leave, and it switches itself off on a computer that drops below about 22 frames a second.

Filters can tell shots, figures and scenery apart, and every look draws enemy shots last so they stay readable. To add a look, add a line to `LOOKS`; 33 more finished ones wait in `SPARE`.

## Lighting

`F2` turns the lighting on and off (`client/light.js`). It is on by default. A day lasts ten minutes and follows the server's clock, so everyone sees the same hour and nothing extra is sent. Dungeons have no sky and stay dim. Every shot and bomb lights the ground around it in its own color, with a glint when it is fired, a thin trail and a few bits where it ends. Torches, portals and players give off light too. It turns itself off on a computer that cannot keep up, unless the player asked for it.

## Radio

Ten stations, one per artist (`client/stations.js`). What a station plays depends only on the clock, so everyone hears the same thing and nothing is sent about it. `,` and `.` change station and `P` turns it off. A browser downloads a song the first time it plays, about 1 MB, and then keeps it.

The songs are from the Free Music Archive under CC BY 4.0 or CC0. CC BY requires credit, so keep the credits page, which `npm run build` writes from the station list. To add a song, encode it as Opus in WebM and add it to the list:

    ffmpeg -i song.mp3 -map_metadata -1 -af loudnorm=I=-17:TP=-1.5:LRA=11,aresample=48000 -ac 2 -c:a libopus -b:a 48k client/public/radio/<station>-<number>.webm

Players download songs from a free Cloudflare Pages site, `rad-deity-radio` (`MUSIC_HOST` in `client/stations.js`), so music does not use the game server's bandwidth. If that site fails, the game uses the copies in `client/public/radio/`. After adding a song, upload the whole folder there again, along with a `_headers` file that lets browsers keep songs for a year. Give a changed song a new file name. Pages cannot start a file partway, so the radio downloads each song whole, about 1 MB.

## Saves

The game keeps its accounts in memory and writes changes in batches (`server/db.js`). With `STORE_KEY` set they go to the save store, otherwise to Postgres when `DATABASE_URL` is set, and otherwise to one local file. Each browser also keeps a signed copy of its own account. If the saves are ever lost, the game restores the account from that copy; the signature stops anyone from editing it.

The save store (`tools/store/app.js`) is one file without packages that keeps everything in an SQLite file on any web host with Node.js 24 or newer. The live one is at https://lfp.games/rad-deity-saves/, in a folder of its own outside the website's folder. It makes its own key in `key.txt`, which goes into the game server's `STORE_KEY`. Requests are signed and count once, and it keeps a copy a day for a week in `copies/`. To restore one, stop the program, put the copy in place of `saves.db`, and start it.

With both `STORE_KEY` and `DATABASE_URL` set, everything in that Postgres database is brought into the store at the first start, and at starts within an hour of it. For 5 minutes after such a start the game also looks in the old place, since the server that is being replaced may still save there. A higher version always wins, and nothing is written to the old database. It can be deleted afterwards. If the store does not answer at a start, the game waits for it, and `/health` answers 503 so that Render keeps the version before it running.

`render.yaml` describes the hosting: the game, its old address (`server/moved.js` forwards visitors and carries their saved account along; keep it, since the game's `SAVE_SECRET` is read from that service), and the free Postgres database that held the saves at first, which **Render deletes on January 26, 2027**. Keep `SAVE_SECRET` the same, or signed copies stop working.

`npm run build` also packs everything a live server needs into `dist/`: the page already compressed, and the server in one file. Three.js is included without the parts the game never uses (`tools/build.js`); if a new feature needs one of them, take it off that list.

## Load test

    npm run loadtest -- 300 20            # 300 players hunting for 20 seconds
    npm run loadtest -- 300 20 --crowd    # each realm piled onto one boss

## Settings

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | 3000 | Port to listen on |
| `STORE_KEY` | | Key of the save store. Without it, the store is not used |
| `STORE_URL` | `https://lfp.games/rad-deity-saves/` | Address of the save store |
| `DATABASE_URL` | | Postgres address for saves. With `STORE_KEY`, the old place they are brought from |
| `DB_FILE` | `data/saves.jsonl` | Save file used when there is no `STORE_KEY` or `DATABASE_URL` |
| `SAVE_SECRET` | | Signs the copies kept in browsers |
| `AI_PLAYERS` | 18 | Most AI players at once, 0 for none |
| `MAX_CLIENTS` | 700 | Connections allowed at once |
| `REALM_GOAL` | 4000 | Score needed to close a realm |
| `NODE_ENV` | | Set to `production` to keep page files in memory |

`GET /health` shows player counts and server step times. All players must be on one server process.

## Layout

- `shared/` rules, items, enemies (`regions.js` and `depths.js` hold the later ones), map generator and network format, used by both sides
- `server/` the game itself, saves and web server
- `client/` drawing, controls and panels
