---
id: introduction
title: "Kiwi: coding agents that run in infrastructure you control"
sidebar_label: Introduction
description: "Kiwi plans a task into a DAG of coding agents, does what you asked, proves it broke nothing by running your own test command, and opens a pull request. Managed, or entirely in your own VPC."
slug: /
sidebar_position: 1
---

# Kiwi: coding agents that run in infrastructure you control

**Kiwi turns a task into a swarm of coding agents that do what you asked and open a pull request.**

You describe a task and point Kiwi at a repository. A **Control Plane** breaks the task into a DAG of worker specs. A **Data Plane** runs each worker in an isolated sandbox through an **Actor–Critic loop**, making the change you described, re-running your test command to prove it broke nothing, and opening a PR.

> **The whole flow in one sentence:** submit a task and a repo, Kiwi plans it into workers, each worker makes its change and verifies it against your test command, and you get a real pull request.

:::note Your description is the goal; your tests are the guard
The task you write is what Kiwi tries to achieve. Your test command is a **guard** proving the change broke nothing. Keeping those two apart is what makes additive work possible: adding an example to `examples/` will not make a healthy suite start failing, so a run that read a green suite as "nothing to do" would report success without doing the work. See [the Actor–Critic loop](./data-plane).
:::

## Two execution modes

Pick the loop that fits the task.

- **File Loop (default)**: fast single-turn edits. The planner assigns files to workers and the Actor–Critic loop rewrites them whole. Use it for bounded work, like fixing a known bug in a known file.
- **[Agentic Session Mode](./session-mode)**: for open-ended work, where nobody knows up front which files need touching. An **Architect** sets each round's objective and reviews the result. An **Implementer** works the repository with real tools: read, grep, edit, run a shell.

## Two planes

Kiwi splits into two cooperating planes with a clean seam between them.

- **Control Plane** (`cmd/kiwid`, `pkg/orchestrator`) holds the API, authentication, the **Planner**, a Postgres **lease queue**, and encrypted credential storage. It decides what work needs doing and hands it out. It never runs your code.
- **Data Plane** (`cmd/kiwidaemon`, `pkg/daemon`) polls the Control Plane over HTTPS, unseals its org's credentials in memory, provisions a workspace, runs the loop, and opens the PR. It is the only component that touches your source or your model key.

```mermaid
flowchart LR
  subgraph Surfaces
    CLI["kiwi CLI"]
    Dash["Dashboard (Next.js)"]
    SDK["Node / Python SDK"]
    WH["Linear webhook"]
  end

  subgraph CP["Control Plane (cmd/kiwid)"]
    API["API + Auth"]
    Planner["Planner"]
    Queue[("Lease queue<br/>Postgres")]
    Creds[("Sealed credentials")]
  end

  subgraph DP["Data Plane (cmd/kiwidaemon)"]
    Daemon["Pull-model daemon"]
    Loop["Actor–Critic loop"]
    Sandbox["Sandbox<br/>(test command only)"]
  end

  Repo[("Your git repo")]
  PR["Pull Request"]

  CLI --> API
  Dash --> API
  SDK --> API
  WH --> API
  API --> Planner --> Queue
  Daemon -- "poll (HTTPS)" --> API
  Queue -- "lease" --> Daemon
  Daemon --> Loop --> Sandbox
  Daemon --> Repo
  Daemon --> PR
```

## Managed or BYOC

The same Data Plane daemon runs in either deployment model.

- **Managed**: Kiwi operates the Data Plane for you. It is the fastest way to start, and every signup begins here on the Free tier.
- **BYOC (Bring Your Own Cloud)**: you run the Data Plane daemon inside your own cloud. Your code and credentials never leave your VPC, and the Control Plane never sees a plaintext credential.

:::note Zero-knowledge is a BYOC property
In **BYOC** the daemon runs in your cloud and the Control Plane never sees plaintext credentials. In **managed** mode Kiwi operates the daemon and holds its private key, so Kiwi *can* decrypt. **Managed is not zero-knowledge.** See [Security & credentials](./security).
:::

## What is live today

A task flows end to end. Submit one and you get a real PR back.

The self-serve **Free tier runs in production**: a signup runs tasks on a Kiwi-operated shared fleet, with per-org daemon processes, a gVisor sandbox, and agent-minute metering. Every job also produces a [verified execution record](./execution-record).

Two things are still in build. **Pro** has no self-serve checkout, so we set it up with you by email, and Pro runs the daemon in your own cloud today. The Firecracker managed-dedicated path is written but not yet deployed. The [status table](https://github.com/RunKiwi/kiwi#status) in the repository is the authoritative list.

## Where to go next

- [Architecture overview](./architecture): the components and how they connect.
- [The Planner](./planner): how a task becomes a set of worker specs.
- [Agentic Session Mode](./session-mode): the Architect/Implementer loop for open-ended work.
- [DAGs](./dags): where workers run in parallel and where they have to wait.
- [Models & provider keys](./models): Anthropic, OpenAI or Gemini, on your own key.
- [The execution record](./execution-record): the signed, hash-chained account of what ran.
- [Tiers & the Free fleet](./tiers): the fastest path to your first PR.
