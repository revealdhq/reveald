# REVEALD admin console — deploy notes

The admin console is its own small Node process. The public scanner (`server.js`) is not modified.

## 1. Set the password (once, on the server)
```
cd /opt/reveald/03-web          # wherever 03-web lives
node admin/set-admin-password.js            # writes ../admin-data/admin.json (outside the web root)
# or: node admin/set-admin-password.js --print   → put the hash in ADMIN_PASSWORD_HASH instead
```
12+ characters. Only a scrypt hash is stored. Five wrong tries lock that IP for 10 minutes.

## 2. Run it (systemd example)
```
[Service]
WorkingDirectory=/opt/reveald/03-web
Environment=ADMIN_PORT=8790 ADMIN_HOST=127.0.0.1 PUBLIC_ORIGIN=http://127.0.0.1:3000 TRUST_PROXY=1
ExecStart=/usr/bin/node admin/admin-server.js
Restart=always
```
`PUBLIC_ORIGIN` = where the public `server.js` listens (used by the System tab health checks).

## 3. nginx
```
location = /admin            { proxy_pass http://127.0.0.1:8790; }
location ^~ /admin/          { proxy_pass http://127.0.0.1:8790; }
location ^~ /api/admin/      { proxy_pass http://127.0.0.1:8790; proxy_set_header X-Forwarded-For $remote_addr; }

# optional: a real 503 while Maintenance is on (the console writes/removes 03-web/maintenance.on)
location / {
  if (-f /opt/reveald/03-web/maintenance.on) { return 503; }
  proxy_pass http://127.0.0.1:3000;
}
error_page 503 /index.html;   # the page itself shows the maintenance screen from site-config.js
```
Without the nginx rule, maintenance still works: every public page reads `site-config.js` and covers itself with the maintenance screen. The scan API keeps answering tools either way.

## What the console edits
`03-web/site-config.js` (public, no secrets): mode + maintenance message, notice bar, X / GitHub / Telegram links (shown only when set), token ticker + CA + explorer + venue link, official contracts list. Change log: `../admin-data/changes.json`.
