# Expose the dashboard at triage.business.example (Cloudflare Tunnel + Access)

Goal: reach the local dashboard from your phone at **https://triage.business.example**, behind
a login so only you can open it. We delegate **only** the `triage` subdomain to
Cloudflare — your main business.example site and email on Squarespace are untouched.

Your laptop must be on/awake (and the dashboard running) for the site to load.

---

## Phase 1 — Delegate triage.business.example to Cloudflare  (you, ~10 min + propagation)

1. Create a free account at https://dash.cloudflare.com.
2. **Add a site** → enter `triage.business.example`. Cloudflare detects it's a subdomain and
   switches to **"subdomain setup."** Choose the **Free** plan.
3. Cloudflare shows **two nameservers** (e.g. `xxx.ns.cloudflare.com`,
   `yyy.ns.cloudflare.com`) and the records to delegate. Copy those two nameservers.
4. In **Squarespace** → your business.example domain → **DNS settings**, add **two NS records**:
   - Host/Name: `triage`  Type: `NS`  Data: `xxx.ns.cloudflare.com`
   - Host/Name: `triage`  Type: `NS`  Data: `yyy.ns.cloudflare.com`
5. Back in Cloudflare, click **Done / Check nameservers**. Delegation usually activates
   in minutes (can take up to a few hours). When the `triage.business.example` zone shows
   **Active**, tell me — I'll run Phase 2.

---

## Phase 2 — Create the tunnel  (me, once the zone is Active)

I'll run, on your machine:
```bash
cloudflared tunnel login                 # opens browser — pick the triage.business.example zone
cloudflared tunnel create triage         # creates the tunnel + credentials
cloudflared tunnel route dns triage triage.business.example
# config.yml -> ingress: triage.business.example -> http://localhost:3000
cloudflared tunnel run triage            # (or install as a background service)
```
At this point `https://triage.business.example` reaches your local dashboard — but it's still
open, so we add auth in Phase 3 before relying on it.

---

## Phase 3 — Lock it behind a login  (you, ~5 min, my guidance)

1. Cloudflare dashboard → **Zero Trust** (one-time: pick a team name, Free plan).
2. **Access → Applications → Add an application → Self-hosted.**
3. Application domain: `triage.business.example`.
4. **Policy:** Action **Allow**, Include → **Emails** → your email
   (`personal@example.com`). Save.
5. Now opening triage.business.example prompts for your email and a one-time PIN — only you get in.

---

## Notes
- Keep the dashboard running: `cd dashboard && npm run dev` (or a `next start` service).
- The tunnel only forwards `triage.business.example` → `localhost:3000`; nothing else on your
  machine is exposed, and Access gates every request.
- To stop sharing: stop `cloudflared`, or delete the Access app / tunnel.
