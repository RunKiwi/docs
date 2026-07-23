# Kiwi Docs

The public documentation site for **Kiwi** — [docs.runkiwi.dev](https://docs.runkiwi.dev).

Kiwi turns a task into a swarm of coding agents that fix your code and open a pull request. This
site documents how the platform works: the two-plane model, the planner, DAGs, the lease queue,
the Actor–Critic loop, the sandbox and isolation model, credentials, tiers, and observability.

Built with [Docusaurus](https://docusaurus.io/) (classic preset, TypeScript) with Mermaid diagrams
rendered natively via `@docusaurus/theme-mermaid`.

## Local development

```bash
npm ci
npm start          # dev server at http://localhost:3000
npm run build      # production build into ./build
npm run serve      # serve the production build locally
```

`npm run build` must succeed cleanly — it is what the deploy runs.

## Content

Docs live in `docs/`, ordered by `sidebars.ts`:

1. `introduction.md` — what Kiwi is, the task → PR flow, the two-plane model
2. `architecture.md` — components and how they connect
3. `planner.md` — task decomposition into worker specs
4. `dags.md` — what/why a DAG, and how it is created, scheduled, and monitored
5. `control-plane.md` — roles, API, and the lease-queue state machine
6. `data-plane.md` — the pull-model daemon and the Actor–Critic loop
7. `sandbox.md` — why only the test runs sandboxed; the drivers
8. `security.md` — X25519 sealing, BYOC vs managed, the zero-knowledge caveat
9. `tiers.md` — the Free fleet, provisioner cold-start, scale-to-zero
10. `observability.md` — jobs, events, checkpoints, topology

All architectural claims are derived from the [`kiwi`](https://github.com/RunKiwi/kiwi) repository
(`README.md`, `CLAUDE.md`, and the source packages).

## Deployment

Deployed on **Vercel** (see [`vercel.json`](./vercel.json) and [`deploy/README.md`](./deploy/README.md)),
matching the [`website`](https://github.com/RunKiwi/website) repo for consistency. Custom domain
setup for `docs.runkiwi.dev` is in [`DNS-RUNBOOK.md`](./DNS-RUNBOOK.md).
