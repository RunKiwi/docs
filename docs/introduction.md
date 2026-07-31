---
id: introduction
title: Kiwi — coding agents that run in infrastructure you control
sidebar_label: Introduction
description: "Kiwi plans a task into a DAG of coding agents, runs each one in a sandbox against your own test command, and opens a pull request. Managed, or entirely in your own VPC."
slug: /
sidebar_position: 1
---

# Kiwi — coding agents that run in infrastructure you control

**Kiwi turns a task into a swarm of coding agents that fix your code and open a pull request.**

You describe a task and point Kiwi at a repository. A **Control Plane** decomposes the task into a DAG of worker specs; a **Data Plane** runs each worker in an isolated sandbox through an **Actor–Critic loop** — editing files and re-running your test command until it passes — and then opens a PR.

> **The task → PR flow, in one sentence:** submit a task and a repo, Kiwi plans it into workers, runs each worker until its test command goes green, and returns a real pull request.

## Two planes

Kiwi is split into two cooperating planes with a clean seam between them:

- **Control Plane** (`cmd/kiwid`, `pkg/orchestrator`) — the API, authentication, the **Planner**, a Postgres **lease queue**, and encrypted credential storage. It decides *what* work needs doing and hands it out; it never runs your code.
- **Data Plane** (`cmd/kiwidaemon`, `pkg/daemon`) — a pull-model daemon that polls the Control Plane over HTTPS, unseals its org's credentials in memory, provisions a workspace, runs the loop, and opens the PR. It is the only component that touches your source and your model key.

```mermaid
flowchart LR
  subgraph Surfaces
    CLI["kiwi CLI"]
    Dash["Dashboard (Next.js)"]
    SDK["Node / Python SDK"]
    WH["Linear webhook"]
  end

  subgraph CP["Control Plane — cmd/kiwid"]
    API["API + Auth"]
    Planner["Planner"]
    Queue[("Lease queue<br/>Postgres")]
    Creds[("Sealed credentials")]
  end

  subgraph DP["Data Plane — cmd/kiwidaemon"]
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

The same Data Plane daemon can run in two deployment models:

- **Managed** — Kiwi operates the Data Plane for you. The fastest way to start; every signup begins here on the Free tier.
- **BYOC (Bring Your Own Cloud)** — you run the Data Plane daemon inside your own cloud. Your code and credentials never leave your VPC, and the Control Plane never sees plaintext credentials.

:::note Zero-knowledge is a BYOC property
In **BYOC**, the daemon runs in your cloud and the Control Plane never sees plaintext credentials. In **managed** mode, Kiwi operates the daemon and holds its private key, so it *can* decrypt — **managed is not zero-knowledge**. See [Security & credentials](./security).
:::

## What is live today

A task flows **end-to-end** — submit one and get a real PR back. The self-serve **Free tier is deployed to production**: a signup runs tasks on a Kiwi-operated shared fleet (per-org daemon processes, gVisor sandbox, agent-minute metering). Still in progress: billing / Pro upgrade, hardened multi-tenant egress isolation, and the Firecracker managed-*dedicated* path. See the [status table](https://github.com/RunKiwi/kiwi#status) in the repository for the authoritative list.

## Where to go next

- [Architecture overview](./architecture) — the components and how they connect.
- [The Planner](./planner) — how a task becomes a set of worker specs.
- [DAGs](./dags) — how workers are parallelized where safe and ordered where necessary.
- [Models & provider keys](./models) — Anthropic, OpenAI or Gemini, on your own key.
- [Tiers & the Free fleet](./tiers) — the fastest path to your first PR.
