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
4. Setup the config file: `cp config.js.template config.js`
5. Open config.js and insert your information:
    - Url to mongo database. (ex: `mongodb://localhost:27017/fluffydb`)
    - SMTP settings (`smtpHost`, `smtpPort`, `smtpUser`, `smtpPass`, ...). Leave host or port
      empty to log emails to the console instead of sending them.
6. Done. Launch it: `npm start`
   - It should be running on <a href='http://localhost:3000'>localhost:3000</a>

## Configuration
Settings come from environment variables, falling back to `config.js` (local dev):

| Env var | `config.js` key | Purpose |
|---------|-----------------|---------|
| `FLUFFY_MONGO_URL` | `url` | MongoDB connection string |
| `FLUFFY_SITE_BASE_URL` | `siteBaseUrl` | Public URL, used in email links |
| `FLUFFY_SMTP_HOST` | `smtpHost` | SMTP host (e.g. `smtp.gmail.com`); with the port, enables sending |
| `FLUFFY_SMTP_PORT` | `smtpPort` | SMTP port (e.g. `587`) |
| `FLUFFY_SMTP_SECURE` | `smtpSecure` | `true` for port 465, `false` otherwise (default `false`) |
| `FLUFFY_SMTP_USER` | `smtpUser` | SMTP login |
| `FLUFFY_SMTP_PASS` | `smtpPass` | SMTP password |
| `FLUFFY_SMTP_FROM` | `smtpFrom` | Sender address, or `Name <address>` (default `smtpUser`) |
| `FLUFFY_SMTP_REJECT_UNAUTHORIZED` | `smtpRejectUnauthorized` | Set `false` to accept self-signed TLS certificates (default `true`) |

**Upgrading:** `FLUFFY_EMAIL` / `email` and `FLUFFY_EMAIL_PASSWORD` / `epass` were removed. Rename
them to `FLUFFY_SMTP_USER` / `smtpUser` and `FLUFFY_SMTP_PASS` / `smtpPass`, and set
`FLUFFY_SMTP_PORT` / `smtpPort` (the old setup used SSL, so keep that with port `465` and
`smtpSecure` `true`, or switch to `587` with `smtpSecure` `false`). Without a host
and port, emails are only logged.

`PORT` (default 3000) sets the listen port. The server binds to `127.0.0.1` only
(override with `HOST`), so in production it must sit behind a reverse proxy.

## Deploying on Ubuntu with nginx
Each site gets its own port, systemd unit and nginx `server_name`. Example for
`fluffy.example.com` on port 3101:

1. Install Node (>= 20) and nginx: `sudo apt install nginx`; install Node system-wide (e.g. from NodeSource) so `/usr/bin/node` exists.
2. Create a service user and clone:
   ```
   sudo useradd --system --create-home fluffy
   sudo git clone https://github.com/cman131/fluffy-server.git /srv/fluffy-server
   sudo chown -R fluffy: /srv/fluffy-server
   cd /srv/fluffy-server && sudo -u fluffy npm ci --omit=dev
   ```
3. Env file: `sudo cp deploy/fluffy-server.env.example /etc/fluffy-server.env`, fill it in, then
   `sudo chown root:root /etc/fluffy-server.env && sudo chmod 600 /etc/fluffy-server.env`.
4. systemd: edit `User=`, `WorkingDirectory=` and `PORT=` in `deploy/fluffy-server.service`, then
   ```
   sudo cp deploy/fluffy-server.service /etc/systemd/system/
   sudo systemctl daemon-reload && sudo systemctl enable --now fluffy-server
   ```
5. nginx: copy `deploy/nginx-fluffy.conf.example` to `/etc/nginx/sites-available/fluffy-server`, set
   `server_name` and the `proxy_pass` port, then
   ```
   sudo ln -s /etc/nginx/sites-available/fluffy-server /etc/nginx/sites-enabled/
   sudo nginx -t && sudo systemctl reload nginx
   ```
6. HTTPS: `sudo certbot --nginx -d fluffy.example.com`
7. Smoke test: `curl -I https://fluffy.example.com/` should return `200`.

Later updates: run `deploy/deploy.sh` from `/srv/fluffy-server`.
