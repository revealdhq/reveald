# REVEALD

**Quantum exposure scanner for EVM addresses.**

Paste a public `0x` address and REVEALD checks whether that address's secp256k1
public key has been exposed on-chain. A signed outgoing transaction reveals the
sender's public key — REVEALD recovers it with `ecrecover`, finds the earliest
transaction that exposed it, and proves the recovery by re-deriving the address
from the recovered key. The result is an exposure report and a 0–100 score
computed with an open formula (below).

Site: https://reveald.xyz

## Paste-only, by design

- REVEALD never asks you to connect a wallet, sign a message, or share a seed
  phrase or private key. It only reads public chain data.
- Input that looks like a seed phrase, private key, or signature is refused
  server-side. Never paste secrets into any website, including this one.
- Exposure does **not** mean a key is compromised today. Deriving a private key
  from a public key would require a large, fault-tolerant quantum computer
  running Shor's algorithm. None exists today. The score measures what *would*
  be at risk if one did — so you can check an address before you trust it.

## The score (open formula)

If no public key exposure is found, the score is **0**. Otherwise the total
(0–100) is the sum of five printed components:

| Component | Points | Rule |
| --- | --- | --- |
| Public key | 40 | Flat, once the public key is recoverable from an outgoing transaction |
| Value | 0–25 | `round(25 × min(1, log10(1 + ETH balance) / 3))` |
| Time | 0–15 | `round(15 × min(1, days exposed / 1825))` |
| Reach | 0–10 | `2 × min(5, chains with signed activity)` |
| Controls | 0 or 10 | 10 if the key controls a contract or privileged role |

The same formula is printed on the site and in its docs, and every scan shows
the arithmetic behind its own score. The implementation is `scoreOf()` in
`server.js`.

## Supported chains

Full public-key recovery (earliest exposing transaction + proof):

- Ethereum (1)
- Robinhood Chain (4663)
- Elysium (99901)

Additional balance/activity checks:

- Arbitrum One (42161), Base (8453), OP Mainnet (10), Polygon (137)

All reads use public RPC endpoints and explorer APIs; no API keys required.

## Running locally

Requires Node.js (18+). No dependencies to install — the server uses only the
Node standard library plus the bundled `crypto.js`.

```sh
node server.js
```

Configuration is by environment variables (names only; set your own values):

| Variable | Purpose |
| --- | --- |
| `PORT`, `HOST` | Listen address for the site server |
| `TRUST_PROXY` | Set to `1` when running behind a reverse proxy |
| `POOL_BASE_URL`, `POOL_API_KEY`, `POOL_MODEL` | Optional: an OpenAI-compatible chat endpoint powering the "Ask" explainer, which answers only from scan facts. If unset, the explainer is disabled. Its output is filtered so it can never name providers or echo configuration. |

Admin console (site mode, social links, token fields — one config source):

```sh
node admin/set-admin-password.js   # set the admin password hash
node admin/admin-server.js
```

Admin variables: `ADMIN_PORT`, `ADMIN_HOST`, `PUBLIC_ORIGIN`,
`REVEALD_ADMIN_DATA`, `ADMIN_PASSWORD_HASH`. See `admin/DEPLOY-ADMIN.md`.

Public site settings live in `site-config.js` (written by the admin console;
empty values stay hidden on the site).

## Token

The $REVEALD token launches on Pons, a third-party launchpad on Robinhood
Chain (Arbitrum Orbit L2, chain ID 4663). It carries no promise of value or
return. Official addresses are published on the site's Contracts page — trust
only those.

## Repository layout

- `server.js` — scanner API, scoring, explainer gateway, maintenance gate
- `crypto.js` — secp256k1 / keccak helpers used for key recovery and proof
- `index.html`, `app.js`, `scenes.js`, `styles.css`, `i18n*.js` — the site
  (EN / KO / JA / Traditional Chinese)
- `docs.html`, `docs.js` — documentation, including the score formula
- `admin/` — admin console (site mode, links, token config)
- `site-config.js` — public site settings, single source of truth
