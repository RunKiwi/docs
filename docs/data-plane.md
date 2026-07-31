---
id: data-plane
title: The Actor–Critic loop — verifying agent code against your own tests
sidebar_label: Data Plane & the loop
description: "Kiwi's daemon runs an Actor–Critic loop where a second model reviews each edit before it is written, and your test command guards the change against regressions."
sidebar_position: 6
---

# The Actor–Critic loop — verifying agent code against your own tests

The Data Plane daemon (`cmd/kiwidaemon`, `pkg/daemon`) is the only component that touches your source code and your [model key](./models). It is a **pull-model** worker: nothing connects *to* it; it polls the Control Plane, does the work, and reports back.

## The pull model

On first boot the daemon generates its keypairs and registers with the Control Plane using a **single-use join token** (mint one with `POST /api/v1/daemon/join-token`, or from the dashboard's Fleets page). After registration its persisted identity key is sufficient, and the token can be omitted on restart.

It then heartbeat-polls the Control Plane over HTTPS. Each poll can return a leased worker spec plus that org's **sealed credentials**. Because the daemon only ever makes *outbound* HTTPS connections, it runs cleanly inside a customer VPC with no inbound firewall holes — the foundation of the BYOC model.

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant API as Control Plane API
  participant Planner
  participant Queue as Lease queue
  participant Daemon
  participant Box as Sandbox
  participant Git as Your repo

  User->>API: submit task + repo
  API->>Planner: decompose
  Planner->>Queue: enqueue worker-specs (DAG)
  loop heartbeat poll (HTTPS)
    Daemon->>API: poll for work (signed)
    API->>Queue: LeaseNextTask (deps satisfied?)
    Queue-->>API: leased spec + sealed creds
    API-->>Daemon: worker-spec + sealed creds
  end
  Daemon->>Daemon: unseal creds in memory (X25519)
  Daemon->>Git: provision worktree from cached bare clone
  Daemon->>Box: phase A — install deps (network, no secrets)
  loop Actor–Critic (max steps / budget)
    Daemon->>Daemon: Actor proposes edit (+ optional Critic)
    Daemon->>Box: phase B — run guard test (no network)
    Box-->>Daemon: output, pass/fail
  end
  Daemon->>Git: commit + open Pull Request
  Daemon->>API: complete (SUCCEEDED, PR URL)
```

## Workspace provisioning

Rather than clone a repo for every task, the daemon keeps a **cached bare clone** per repository (`pkg/gitcache`) and provisions each worker an instant workspace with `git worktree`. One job maps to one branch, so sibling workers on the same job share a job branch. The git cache keeps at most `-max-cached-repos` bare clones (default 20), evicting the least-frequently-used; `0` disables the bound.

The daemon can also **discover the target file(s)** from the task and **infer the test command** when they are not given, so a task submitted through the API or dashboard needs only a description and a repo. It resolves the planner's file hints against the real repository tree, and repairs a hint whose extension names the wrong language — a planner naming `examples/advanced.rs` in a Go repository is an unwinnable position, because the Actor may change a file's contents but never its name.

## Getting the repository ready

Before the loop starts, the daemon works out **which image** the repo needs and installs its dependencies in a networked phase with no credentials in it. Both are inferred from what the repository already declares — you never pass an image or an install command. That two-phase split, and what it buys, is on [Sandbox & isolation](./sandbox).

## The Actor–Critic loop

The loop (`pkg/loop`) is deliberately decoupled — it depends only on the LLM provider interface and the local filesystem, so it can run in the daemon or elsewhere without pulling in sandbox, store, or crypto packages. It is driven by one injected function, `TestFunc`, which runs the verification command and reports `(output, passed, err)`. Which provider the Actor and Critic call is decided by the worker's **model id** — Anthropic, OpenAI or Gemini — and the daemon unseals only that provider's key. See [Models & provider keys](./models).

```mermaid
flowchart TB
  Start["Run test once<br/>(record the baseline)"]
  Actor["Actor: propose the change"]
  Critic{"Critic gate?<br/>(optional)"}
  Apply["Write edit to worktree"]
  Test["Run guard test in sandbox"]
  Green{"Passing?"}
  Changed{"Anything actually<br/>changed?"}
  Success["SUCCEEDED — open PR"]
  Guard{"Budget / max-steps /<br/>stall / 3 rejections?"}
  Fail["Stop — report the reason"]

  Start --> Actor
  Actor --> Critic
  Critic -- "rejected" --> Guard
  Critic -- "approved / no critic" --> Apply
  Apply --> Test --> Green
  Green -- "yes" --> Changed
  Changed -- "yes" --> Success
  Changed -- "no" --> Fail
  Green -- "no" --> Guard
  Guard -- "no" --> Actor
  Guard -- "yes" --> Fail
```

Key behaviors, straight from the code:

- **The task is the goal; the test is a guard.** The loop runs the test first to record a **baseline**, then does the work you asked for regardless of whether the suite was already green. One rule covers both directions — *red → green* means the fix worked, *green → green* means the change landed without breaking anything. It does **not** stop early on a green suite: that once made additive work impossible, reporting success for a run that never called the model.
- **A run that changes nothing is a failure.** An unchanged worktree is reported as such, with what to do about it, rather than being dressed up as a success with no PR attached.
- **It will not edit a failing test.** While the suite is red, the failing test *is* the job, and editing it lets a fix be faked by weakening the assertion — so the loop refuses and says to point the task at the code under test. When the suite is green that reasoning does not apply, and "add tests for the parser" is an ordinary request the old blanket refusal used to reject.
- **Actor proposes, Critic reviews.** The Actor returns a full corrected file (or a set of files in multi-file mode). The Critic is *optional*: when present it gates each edit before it touches disk and can send the Actor back with feedback; when absent, the test command **is** the review. A target file that does not exist yet is a file to **create**, not an error.
- **Safety rails.** The loop halts on a **budget cap** (default `$0.50`/task), a **max-steps** cap (default 6 iterations), a **stall** — the same failing output three times means the Actor is going in circles — or **three consecutive Critic rejections**, which consume an Actor call each and apply nothing. Three rather than two: a Critic's first reasons often do land, and stopping on a second attempt would throw away recoverable runs. An approval resets the count, because that is iteration working rather than stalling.
- **Multi-file safety.** In multi-file mode the model's returned paths are mapped back to the input files by exact or path-boundary suffix match, and empty or traversing paths are rejected — a write can never land outside the target set.
- **A truncated reply is an error, not data.** When a response hits the output ceiling the provider reports it rather than handing the loop a half-written file that parses as corrupt JSON.

## Opening the PR

When the guard test passes and the worktree actually changed, the daemon commits and opens a **pull request** using the org's git token (unsealed in memory, never written into the sandbox). A `SUCCEEDED` task always corresponds to a real PR — the daemon treats "green test but no PR" as a failure rather than reporting a misleading success. It then reports completion (with the PR URL) back to the Control Plane, which transitions the task to `SUCCEEDED` and may unblock its dependents, and the run is sealed into a [verified execution record](./execution-record).

## Running a daemon

```bash
kiwidaemon -api-url https://api.runkiwi.dev \
    -key-path ~/.kiwi/daemon.key -cache-dir /tmp/kiwi-cache \
    -poll-interval 5s -max-cached-repos 20 -max-steps 6 -max-budget 0.50 \
    -join-token "$KIWI_JOIN_TOKEN"
```

For the shared Free tier, pass `-sandbox-runtime runsc` (or set `KIWI_SANDBOX_RUNTIME=runsc`) so the test command runs under gVisor. See [Sandbox & isolation](./sandbox).
