---
id: observability
title: Observability for agent runs — jobs, workers, and per-step telemetry
sidebar_label: Observability
description: "Inspect any Kiwi run end to end: which workers ran, in what order, what each edit and review verdict was, and where the pull request landed."
sidebar_position: 12
---

# Observability for agent runs — jobs, workers, and per-step telemetry

Every task Kiwi runs is inspectable end-to-end: which workers ran, in what order, what each one did, why one has not started yet, and where each PR landed. Observability is built on a few primitives plus the dashboard.

## Jobs

A **job** is one submitted plan. It carries the plan summary, accumulated cost, and a status that rolls up from its worker tasks (the [queued tasks](./control-plane)). Because the plan is a [DAG](./dags), a job's progress reflects the whole graph — which workers have `SUCCEEDED`, which are `LEASED` and running, and which are still `QUEUED` behind a dependency. The dashboard renders that graph in the job detail view.

## The run timeline

The daemon runs the Actor–Critic loop in its own process, so **nothing else observes it**. It therefore emits an event per phase — `initial_test`, `actor`, `critic`, `test` — each with its outcome, duration, and the tokens and cost it consumed. Those events are what the dashboard's task drawer renders, phase by phase: Actor proposed, Critic approved or rejected, test passed or failed.

```mermaid
flowchart LR
  E0["step 0<br/>initial_test"] --> E1["step 1<br/>actor · proposed"]
  E1 --> E2["step 1<br/>critic · rejected"]
  E2 --> E3["step 2<br/>actor · proposed"]
  E3 --> E4["step 2<br/>critic · approved"]
  E4 --> E5["step 2<br/>test · passed"]
```

The **Critic's reasons are quoted in full** — that is the only place a run explains itself in words. Raw test output stays out of the timeline, as it always has, because it can carry secrets. The same events are the evidence a [verified execution record](./execution-record) is assembled from, which is why they are stored as append-only rows that outlive the queue row they describe.

## Why a task has not started

A `QUEUED` task on its own says only "nobody has leased this yet" — the same display whether work is about to begin or can never begin at all. So each queued task also reports a **blocked reason**, a stable code plus a sentence:

| Reason | Meaning |
| :--- | :--- |
| `awaiting_runner` | the healthy case — a live daemon serves this fleet and has not picked it up yet |
| `waiting_on_dependencies` | its [DAG](./dags) predecessors are unfinished |
| `provisioning` | a Free-tier daemon is being cold-started for the org |
| `provision_failed` | the last cold-start failed outright, with the launcher's reason attached |
| `no_runner` | no daemon is registered that could ever lease it |
| `runner_offline` | daemons are registered but none has heartbeated recently |
| `concurrency_cap` | the org is at its concurrent-job limit |
| `compute_cap` | the org is at its monthly agent-minute ceiling |

The diagnosis reads the **same code paths as the lease rules it describes**, including fleet routing, so an explanation cannot drift from the enforcement. It is a pure read that never affects scheduling, and it is best-effort: an explanation of a status must never be the reason the status request fails. Two of these were previously silent by construction — an org at a cap and an org with no work at all both produced "nothing leased".

In the dashboard the reasons split by severity: waiting reasons keep the spinner, while problems get a static warning, because animating a spinner over a job nobody can run is the UI asserting progress that is not happening.

## Job control

A job can be **cancelled**, **retried**, or **deleted** from the dashboard, and the API reports how many tasks each action actually affected — "cancel" on a job whose tasks all finished a second earlier is a success that changed nothing, and the caller should be able to tell. Cancellation reaches a running task: the Control Plane cannot call into a daemon, so it revokes the lease, and the daemon's renewal failure aborts the run in flight.

## Live topology

The Next.js dashboard renders a **live topology** of the running system. Crucially, it hangs each running **job off the executor daemon that leased it**, so you can see the whole swarm at once: which daemons are alive, which fleet they belong to, and what each is working on right now.

```mermaid
flowchart TB
  subgraph Fleet["Fleet (managed or byoc)"]
    D1["daemon-1"]
    D2["daemon-2"]
    D3["daemon-3"]
  end
  D1 --> J1["job A · worker 1"]
  D1 --> J2["job A · worker 2"]
  D2 --> J3["job B · worker 1"]
  D3 --> J4["job C · worker 1"]
```

The dashboard also surfaces jobs, fleets, [models](./models), integrations, spend, onboarding and settings — a single pane over the whole platform. Job lists can be filtered, sorted and grouped by date, with the view persisted in the URL so a filtered list is a shareable link.

## Spend

**Spend** is computed from each call's token usage at the price of the model that actually ran, using the same model-to-provider routing the daemon used — so a job's cost cannot be attributed to a provider it did not run on. Planning is metered too: the planner runs on your own key, and what a decomposition cost is recorded against the job it produced. When planning runs on an operator key instead, nothing is billed to the org, because charging a customer for a call made on Kiwi's credential would overstate a figure they cannot reconcile against their own provider invoice.

## Surfaces for automation

Beyond the dashboard, the same job state is reachable programmatically:

- The **`kiwi` CLI** — submit, resume (`kiwi submit -resume -task-id <id>`), and inspect.
- **Node and Python SDKs** — programmatic submission for CI/CD and auto-triage (e.g. Sentry), published as `@runkiwi/sdk` on npm and `kiwi-sdk` on PyPI.
- The **Linear webhook** — issues labeled `kiwi` (or moved to *In Progress*) become planner jobs, closing the loop from issue tracker to PR.
- The **GitHub webhook** — a merged PR appends a signed merge link to the job's [execution record](./execution-record), capturing who approved it.
