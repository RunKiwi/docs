---
id: observability
title: Observability for agent runs — jobs, workers, and per-step telemetry
sidebar_label: Observability
description: "Inspect any Kiwi run end to end: which workers ran, in what order, what each edit and review verdict was, and where the pull request landed."
sidebar_position: 11
---

# Observability for agent runs — jobs, workers, and per-step telemetry

Every task Kiwi runs is inspectable end-to-end: which workers ran, in what order, what each one did, and where each PR landed. Observability is built on three primitives plus the dashboard.

## Jobs

A **job** is one submitted plan. It carries the plan summary, accumulated cost, and a status that rolls up from its worker tasks (the [queued tasks](./control-plane)). Because the plan is a [DAG](./dags), a job's progress reflects the whole graph — which workers have `SUCCEEDED`, which are `LEASED` and running, and which are still `QUEUED` behind a dependency.

## Events

Each job has an **append-only event trace** — a per-job log with a **monotonic sequence** and **phase** markers. As a worker moves through planning, editing, testing, and opening its PR, it appends events, so you can replay exactly what happened without guessing. The sequence is monotonic per job, giving a total order even across concurrent workers.

```mermaid
flowchart LR
  E0["seq 0<br/>planned"] --> E1["seq 1<br/>leased"]
  E1 --> E2["seq 2<br/>worktree ready"]
  E2 --> E3["seq 3<br/>actor edit"]
  E3 --> E4["seq 4<br/>test run"]
  E4 --> E5["seq 5<br/>test green"]
  E5 --> E6["seq 6<br/>PR opened"]
```

## Checkpoints

Durable **checkpoints** let a job resume rather than restart. If execution is interrupted, the recorded checkpoint captures enough state to pick back up — complementary to the lease queue's crash recovery, which returns an unfinished worker to `QUEUED` for another daemon.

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

The dashboard also surfaces jobs, fleets, [models](./models), integrations, spend, and settings — a single pane over the whole platform. Spend is computed from each call's token usage at the price of the model that actually ran, using the same model-to-provider routing the daemon used.

## Surfaces for automation

Beyond the dashboard, the same job state is reachable programmatically:

- The **`kiwi` CLI** — submit, resume (`kiwi submit -resume -task-id <id>`), and inspect.
- **Node and Python SDKs** — programmatic submission for CI/CD and auto-triage (e.g. Sentry).
- The **Linear webhook** — issues labeled `kiwi` (or moved to *In Progress*) become planner jobs, closing the loop from issue tracker to PR.
