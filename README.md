# fluffy-server
The Fluffiest Server you ever darn saw

This server gets repurposed often, but for now it is a secret santa manager. People can register for the event and any post request to /start will send out emails to the folks with their assigned people and any interests that person may have put in.

## Requirements
 - git
 - npm
 - mongodb database
   - add a "participants" collection
   - add an "events" collection
 - smtp email address
   - I used gmail

## Setup
1. Let's pull it down: `git clone https://github.com/cman131/fluffy-server.git`
2. Enter the new directory: `cd fluffy-server`
3. Install the dependencies: `npm install`
4. Set up your environment file: `cp .env.example .env`
5. Open `.env` and insert your information:
    - `MONGODB_URI`: url to your mongo database (ex: `mongodb://localhost:27017/fluffydb`)
    - SMTP settings (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, ...). Leave host or port
      empty to log emails to the console instead of sending them.
6. Done. Launch it: `npm start`
   - It should be running on <a href='http://localhost:3000'>localhost:3000</a>

## Configuration
Settings come from a `.env` file in the project root (local dev) or from real environment
variables (production). Real environment variables win over `.env`. `.env` is git-ignored;
`.env.example` is the template.

| Env var | Purpose |
|---------|---------|
| `MONGODB_URI` | MongoDB connection string |
| `SITE_BASE_URL` | Public URL, used in email links (required when `NODE_ENV=production`) |
| `SMTP_HOST` | SMTP host (e.g. `smtp.gmail.com`); with the port, enables sending |
| `SMTP_PORT` | SMTP port (e.g. `587`) |
| `SMTP_SECURE` | `true` for port 465, `false` otherwise (default `false`) |
| `SMTP_USER` | SMTP login |
| `SMTP_PASS` | SMTP password |
| `SMTP_FROM` | Sender address, or `Name <address>` (default `SMTP_USER`) |
| `SMTP_REJECT_UNAUTHORIZED` | Set `false` to accept self-signed TLS certificates (default `true`) |

**Upgrading:** `config.js` is no longer read, and the `FLUFFY_` prefix was dropped. Move your
settings into `.env` (or your production env file) using the names above:
`FLUFFY_MONGO_URL` → `MONGODB_URI`, `FLUFFY_SITE_BASE_URL` → `SITE_BASE_URL`, and
`FLUFFY_SMTP_*` → `SMTP_*`. Update `/etc/fluffy-server.env` on your server before the next
deploy, or the app will start without a database URL or SMTP settings.

`PORT` (default 3000) sets the listen port. The server binds to `127.0.0.1` only
(override with `HOST`), so in production it must sit behind a reverse proxy.

## Deploying on Ubuntu with nginx
Each site gets its own port, systemd unit and nginx `server_name`. Example for
`{DOMAIN}` = your site's domain, e.g. `santa.example.com` (served at both `{DOMAIN}` and `www.{DOMAIN}`) on port 3101:

1. Install Node (>= 20) and nginx. Install Node system-wide (e.g. from NodeSource) so `/usr/bin/node` exists.
   ```
   sudo apt install nginx
   ```
2. Create a service user and clone. Your personal account owns the checkout (so you can
   `git pull` / `npm ci` without root); the `fluffy` service user only gets read access:
   ```
   sudo useradd --system --create-home fluffy
   sudo mkdir /srv/fluffy-server && sudo chown "$USER":fluffy /srv/fluffy-server
   git clone https://github.com/cman131/fluffy-server.git /srv/fluffy-server
   cd /srv/fluffy-server && npm ci --omit=dev
   sudo chown -R "$USER":fluffy /srv/fluffy-server
   chmod -R g+rX,o-rwx /srv/fluffy-server
   ```
   Run `npm` as your own user, not via `sudo`. The recursive `chown` after the install is
   required: files you create belong to your default group, so without it the `fluffy` user
   can't read them and the service fails with `Cannot find module '.../bin/www'`.
   `deploy/deploy.sh` repeats this after each update. The systemd unit also needs a
   system-wide `/usr/bin/node` (see step 1).
3. Env file: copy the example, then fill it in (set `SITE_BASE_URL` to the public https URL):
   ```
   sudo cp .env.example /etc/fluffy-server.env
   sudo vim /etc/fluffy-server.env
   ```
   Then lock it down:
   ```
   sudo chown root:root /etc/fluffy-server.env && sudo chmod 600 /etc/fluffy-server.env
   ```
4. systemd: edit `User=`, `WorkingDirectory=` and `PORT=` in `deploy/fluffy-server.service`, then
   ```
   sudo cp deploy/fluffy-server.service /etc/systemd/system/
   sudo systemctl daemon-reload && sudo systemctl enable --now fluffy-server
   ```
5. nginx: DNS must have A/AAAA records for both `{DOMAIN}` and `www.{DOMAIN}`. Generate the site
   config from the template (replaces `{DOMAIN}`):
   ```
   DOMAIN=santa.example.com   # your domain
   sed "s/{DOMAIN}/$DOMAIN/g" deploy/nginx-fluffy.conf.example | sudo tee /etc/nginx/sites-available/fluffy-server
   ```
   Set the `proxy_pass` port (must match `PORT` in the systemd unit), then enable the site:
   ```
   sudo vim /etc/nginx/sites-available/fluffy-server
   sudo ln -s /etc/nginx/sites-available/fluffy-server /etc/nginx/sites-enabled/
   sudo nginx -t && sudo systemctl reload nginx
   ```
6. HTTPS (one certificate covering both names):
   ```
   sudo certbot --nginx -d {DOMAIN} -d www.{DOMAIN}
   ```
7. Smoke test; all should return `200` (the stylesheet with `content-type: text/css`):
   ```
   curl -I https://{DOMAIN}/
   curl -I https://www.{DOMAIN}/
   curl -I https://{DOMAIN}/stylesheets/style.css
   ```

Later updates: run `/srv/fluffy-server/deploy/deploy.sh` as your personal user, from any
directory (it uses `sudo` for `systemctl`, `chown` and `journalctl`). It pulls, runs `npm ci`,
fixes permissions, restarts the service, then polls `http://127.0.0.1:<PORT>/` (the port is read
from the systemd unit) for up to 15 seconds. If the app doesn't respond, it prints the recent
service logs and exits non-zero. Any failure prints the `git reset --hard <previous commit>`
command to roll back; the script never rolls back on its own.

The script also removes any legacy `location /stylesheets/ { alias ... }` block that points at
this checkout from `/etc/nginx/sites-available` and `/etc/nginx/conf.d` (older templates
included it, and it 403s because `www-data` can't read the checkout, leaving pages unstyled).
It backs the file up as `<file>.bak-<timestamp>`, runs `nginx -t`, and reloads nginx (restoring
the backup if the test fails). Because bash is still running the pre-update script during the
first deploy after this change, run `deploy.sh` a second time to apply it.
