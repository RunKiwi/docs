---
id: planner
title: How Kiwi decomposes a task into parallel agent workers
sidebar_label: The Planner
description: "The Planner turns one high-level task into a DAG of scoped worker specs, persists it as an immutable manifest, and enqueues each worker onto the lease queue."
sidebar_position: 3
---

# How Kiwi decomposes a task into parallel agent workers

The Planner is the Control Plane component (`pkg/planner`) that turns a high-level task into a **DAG of worker specs**, persists it as an immutable manifest, and enqueues one unit of work per worker onto the [lease queue](./control-plane).

## From a task to a plan

You submit a `PlanRequest` — a task description, a repo URL and ref, an optional target file (or files), the worker model, and an optional test command to guard the change. The Planner asks a frontier model to decompose that task into a `Plan`:

```go
// pkg/planner/planner.go
type Plan struct {
    Summary string          // one-line description of the whole plan
    Workers []PlannedWorker // the DAG nodes
}

type PlannedWorker struct {
    ID        string   // node id, unique within the plan
    Task      string   // the natural-language goal for this worker
    File      string   // target file this worker edits
    Files     []string // optional: multiple target files
    Model     string   // the model this worker runs on (customer's key)
    TestCmd   string   // per-worker guard command (optional)
    DependsOn []string // ids of workers that must SUCCEED first
}
```

Two seams keep this flexible:

- The `Planner` interface has two implementations: a deterministic **HeuristicPlanner** (used by default and in tests) and a frontier-model-backed **LLMPlanner** (production). Both produce the same `Plan` shape.
- The **planner model** that does the decomposition is distinct from the **worker model** that does the edits. Both run on *your* provider key: the planner model's id selects a provider by the [same routing rule](./models) the workers use, and planning reads that provider's stored key. An optional `planner_model` overrides the decomposition model, falling back to the platform default (`claude-opus-4-8`) when empty.

The **worker model is yours to choose, not the planner's**: the model named on the request is applied to every worker the plan produces, overriding anything the decomposition suggested. The planner is never told which providers your org holds keys for, so it is not asked to pick one — a model id selects the provider, and a guessed one would route the work to a key you never connected. The planner's suggestion is used only when the request named no model at all.

## What a worker spec contains

Each planned worker is expanded into a `worker-spec` payload — the self-contained unit a daemon leases and executes:

| Field | Meaning |
| :--- | :--- |
| `id` | `<job_id>-<worker_id>` — the queued task id |
| `task` | the worker's natural-language goal |
| `job_task` | the original top-level task (for context) |
| `file` / `files` | the target file(s) to edit |
| `model` | the worker model (runs on the customer's key) |
| `test_cmd` | the guard command — it must still pass after the change |
| `depends_on` | ids of sibling workers that must SUCCEED first |
| `repo_url` / `ref` | where to get the code |
| `job_id` | links the worker back to its job and manifest |

The `test_cmd` resolves per-worker first, then falls back to the plan-wide command from the request. If neither is set, the daemon **infers one from the repository** — submitting a prompt and nothing else is the product, so a missing test command is not a reason to refuse the work.

## Plans are validated at submit time

Before a plan is persisted it is checked, and an invalid one is rejected while the submitter is still there to see it:

- a **cycle** in `depends_on`,
- a `depends_on` naming a **worker that does not exist**,
- a **duplicate** worker id,
- **more workers than the per-job limit**, and
- **two workers that touch the same file with no dependency path between them** — an undeclared conflict, since nothing orders their edits.

A cyclic plan used to be accepted and then manifest as tasks that silently never became leasable, with nothing to diagnose it.

Fan-out is sharded **by target file**, and the heuristic planner will not fan out at all unless there are at least two distinct ones: N workers carrying the same task and the same file is duplicated work racing on one worktree at N times the cost, so a single worker is the correct plan rather than a degraded one.

## Decomposition flow

```mermaid
flowchart TB
  Req["PlanRequest<br/>task · repo · ref · model · test_cmd"]
  Ref{"Shared context?<br/>(opt-in, org-scoped)"}
  P["Planner.Plan()<br/>Heuristic or LLM"]
  Plan["Plan{summary, workers[]}"]
  M[("Immutable content-addressed<br/>Manifest (SHA-256)")]
  Q[("Enqueue one QueuedTask<br/>per worker — single transaction")]

  Req --> Ref
  Ref -- "resolve prior-job learnings" --> P
  Ref -- "off (default)" --> P
  P --> Plan
  Plan --> M
  Plan --> Q
```

## The manifest is immutable and content-addressed

Once the Planner produces a `Plan`, the service canonicalizes the task, repo, ref, summary, and workers into a JSON document and hashes it with SHA-256 — that hash **is** the manifest id. The manifest and all of its worker tasks are then written in a **single database transaction**: if any worker fails to enqueue, the manifest is rolled back too, so there are never partial plans. Submissions can be made idempotent with an `Idempotency-Key` header, which dedupes retried submissions to the same job.

## Shared context (opt-in)

At submit time the planner can optionally draw on your org's **prior jobs** so related work informs the new decomposition:

- **Auto** — semantic nearest-neighbour over past jobs using pgvector embeddings.
- **Manual** — you pick specific prior jobs to reference.

It is **off by default**, strictly **org-scoped** (you can only ever reference your own jobs), and injected at **plan time only**. Auto mode may use extra tokens for the embedding lookup.

Next: [DAGs](./dags) — what the `depends_on` edges buy you, and how they are scheduled.
