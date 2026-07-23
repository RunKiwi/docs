# Deploying the Kiwi docs

The docs site is a static Docusaurus build deployed on **Vercel**.

## Why Vercel

The Kiwi marketing site ([`RunKiwi/website`](https://github.com/RunKiwi/website)) already deploys on
Vercel (`vercel.json` + `@vercel/analytics`). We host the docs on the same provider for operational
consistency — one dashboard, one DNS/TLS story, one set of team access. Docusaurus is a static
output, so Vercel serves it from CDN with no server runtime.

## Build settings

Configured in [`../vercel.json`](../vercel.json):

| Setting | Value |
| :--- | :--- |
| Framework preset | `docusaurus-2` (Docusaurus v2/v3) |
| Install command | `npm ci` |
| Build command | `npm run build` |
| Output directory | `build` |

## One-time setup

1. In the Vercel dashboard, **Add New → Project** and import the `RunKiwi/docs` repository (grant the
   Vercel GitHub app access to the RunKiwi org if prompted).
2. Vercel auto-detects the settings above from `vercel.json`. Accept them and deploy.
3. Every push to `main` triggers a production deploy; pull requests get preview deployments.
4. Add the custom domain `docs.runkiwi.dev` under **Project → Settings → Domains**, then create the
   DNS record per [`../DNS-RUNBOOK.md`](../DNS-RUNBOOK.md).

## CLI alternative

```bash
npm i -g vercel
vercel link            # link this dir to the RunKiwi/docs Vercel project
vercel --prod          # production deploy
```

## Alternative: Cloudflare Pages

If the team ever prefers Cloudflare Pages instead, the same static output works there:

- Build command: `npm run build`
- Output directory: `build`
- Then point `docs.runkiwi.dev` at the Pages project (`<project>.pages.dev`) via CNAME.

Vercel is the recommended choice here purely to match the existing website deployment.
