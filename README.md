# NECTA MD — Power beyond limits

WhatsApp bot by **nullforge** · Wild Lirt Studio · *Build Wild. Code Smart.*
Node 20+, `@whiskeysockets/baileys`, 16 command categories, 375 commands.

## Quick start
```bash
npm install
cp .env.example .env        # set OWNER_NUMBER (and PAIR_NUMBER if different)
npm run validate            # loads every command, prints counts
npm start                   # prints an 8-digit pairing code
```
WhatsApp → Linked devices → Link with phone number → enter the code. Then send `.ping` and `.menu`.

## Render (free tier)
1. Push to GitHub, create a Web Service from `render.yaml`.
2. Free disk is ephemeral, so use **Mongo mode**: `SESSION_MODE=mongo` + `MONGO_URI` (Atlas free), or attach a $1/mo Render Disk mounted at `./auth` and `./data`.
3. Point UptimeRobot at `https://<app>.onrender.com/health` every 5 min to avoid sleep.
4. 512 MB RAM is tight with sharp. Skip ffmpeg-heavy commands (audio, tomp3, gif reactions) on free tier.

## Layout
```
index.js · config.js · render.yaml · .env.example
lib/        router, loader, menu, database (lowdb/Mongo), mongo-session, auto-follow, guards
services/   ai/ downloaders/ media/ channels/
commands/   one file per category (arrays of command objects)
assets/     menu-bg.jpg (mascot) · SVG sources
scripts/    validate.js · backup.js
```
Command shape: `{ name, aliases, category, description, cooldown, ownerOnly, sudoOnly, groupOnly, adminOnly, botAdmin, dangerous, run(ctx) }`.
`ctx` has `sock, msg, jid, sender, args, text, prefix, config, db, commands, settings, reply(), send(), react(), group()`.

## Good to know
- **Count:** the handoff said 325 total, but its category table adds up to 375. Each category matches its table row exactly, so the total is 375.
- **AI keys** are optional; commands answer with a clear "not configured" message until you add them.
- **Downloaders** use free scrapers (tikwm, cobalt). They break often; set `DOWNLOADER_API_URL` or `COBALT_API_URL`/`COBALT_API_KEY` for stability.
- **Channel admin commands** (`chsetcover`, `chsetreactioncode`, etc.) depend on the Baileys fork and fail with a clear message if the method is missing. The bot must be a channel admin.
- **Dangerous pack** = pranks and bot self-control only, all audit-logged; destructive owner commands need `confirm`. No crash payloads, spam loops, malware or account attacks.
- **Safety:** rate limit 10 cmds/min, per-command cooldowns, owner/sudo walls, no-prefix mode only in private mode.
- Baileys is unofficial and can get numbers banned. Use a spare number first.
- This code was syntax-checked and its command loading was verified with stubbed dependencies, but it has **not** been run against live WhatsApp. Expect to fix small API drifts on first deploy.
