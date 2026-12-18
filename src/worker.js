// index.html and /admin are served as static files.
// Anything that isn't a file (the /api/* routes) reaches this code.
const KEY = "heroes";
const EMPTY = { rev: 0, heroes: [] };

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;

    if (path === "/api/heroes") {
      if (request.method === "GET") return json(await load(env));
      if (request.method === "PUT") return save(request, env);
      return json({ error: "method not allowed" }, 405);
    }
    if (path === "/api/auth" && request.method === "POST") {
      if (!env.ADMIN_PASSWORD) return json({ error: "ADMIN_PASSWORD is not set in Cloudflare yet" }, 500);
      return allowed(request, env) ? json({ ok: true }) : json({ error: "Wrong password" }, 401);
    }
    return env.ASSETS.fetch(request);
  }
};

async function load(env) {
  return (env.OWMAPS_KV && await env.OWMAPS_KV.get(KEY, "json")) || EMPTY;
}

async function save(request, env) {
  if (!allowed(request, env)) return json({ error: "Wrong password" }, 401);
  if (!env.OWMAPS_KV) return json({ error: "The storage OWMAPS_KV is not connected" }, 500);
  let d;
  try { d = await request.json(); } catch { return json({ error: "Invalid data" }, 400); }
  const err = check(d);
  if (err) return json({ error: err }, 400);
  // Another tab or device saved something newer than what this one loaded
  if ((await load(env)).rev > d.rev) return json({ error: "The list changed somewhere else. Reload this page and try again" }, 409);
  const out = {
    rev: Math.max(Date.now(), d.rev + 1),
    heroes: d.heroes.map(({ n, r, img, o, v }) => (v ? { n, r, img, o, v } : { n, r, img }))
  };
  await env.OWMAPS_KV.put(KEY, JSON.stringify(out));
  return json(out);
}

function check(d) {
  if (!d || typeof d.rev !== "number" || !Array.isArray(d.heroes)) return "Invalid data";
  if (d.heroes.length > 200) return "Too many characters";
  for (const h of d.heroes) {
    if (!h || typeof h.n !== "string" || !h.n.trim() || h.n.length > 40 || /[<>"&]/.test(h.n)) return "Invalid name";
    if (!["T", "D", "S"].includes(h.r)) return `Choose a role for ${h.n}`;
    if (typeof h.img !== "string" || h.img.length > 60000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(h.img)) return `Invalid picture for ${h.n}`;
    if (h.v !== undefined && !(Number.isFinite(h.o) && Array.isArray(h.v) && h.v.length < 200 && h.v.every(Number.isFinite))) return `Invalid numbers for ${h.n}`;
  }
  return null;
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}

// Constant-time compare so the password can't be guessed by timing.
function allowed(request, env) {
  const header = request.headers.get("authorization") || "";
  const a = encodeURIComponent(env.ADMIN_PASSWORD || "");
  const b = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!a || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
