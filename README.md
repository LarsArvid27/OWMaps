# owmaps.vport.app

- `index.html`: the public page. Win rates come from the Google Sheet.
- `admin/index.html`: `/admin`, where you add characters (name, role, picture).
- `src/worker.js`: saves those characters in Cloudflare KV.

The admin password is the secret `ADMIN_PASSWORD` in the `owmaps` Worker
(Cloudflare → Workers → owmaps → Settings → Variables and Secrets).

When editing `index.html` by hand, start from the copy in this repo: older
copies don't load the characters added in `/admin`.
