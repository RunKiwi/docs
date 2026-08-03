---
id: sandbox
title: How to sandbox AI-generated code with default-deny networking
sidebar_label: Sandbox & isolation
description: "Kiwi splits the sandbox in two: dependencies install with a network and no secrets, then model-generated code runs with secrets and no network."
sidebar_position: 8
---

# How to sandbox AI-generated code with default-deny networking

Kiwi's isolation model rests on one decision: **the LLM Actor and Critic run in the daemon process, and only your repository's own commands run in the sandbox.**

That sandbox runs in **two phases**, because the two things a repository needs are in direct conflict. Installing dependencies requires a network. Running model-generated code must not have one. Most designs trade one against the other. Kiwi separates them.

## Two phases

| | Phase A (install) | Phase B (verify) |
| :--- | :--- | :--- |
| Network | **on** | **off** (`--network none`) |
| Credentials | **none**, an empty environment | the ones your test command needs |
| What runs | your repository's own lockfile install | your test command, over model-generated code |
| When | once, before the loop | every iteration of the loop |

State the security property precisely and it is stronger than "the sandbox has no network":

> **Model-generated code never has network access, and the phase that does never holds a secret.**

We hand phase A a nil environment. No org git token, no registry credential, no model key. A malicious `postinstall` hook in a dependency can reach the network and has nothing to send. Phase B gets the credentials your test needs and no route off the machine.

One trade comes with that, and we would rather state it than bury it: **dependencies behind a private registry will not install**. Handing that credential to a networked container running third-party install hooks is the exposure the split exists to avoid. Public dependencies only, for now.

```mermaid
flowchart TB
  subgraph Daemon["Daemon process (trusted)"]
    Actor["Actor / Critic (LLM)"]
    Key["LLM API key<br/>Git token"]
  end

  subgraph A["Phase A: install (untrusted code, no secrets)"]
    Inst["npm ci · go mod download · pip install…<br/>network ON, empty environment"]
  end

  subgraph B["Phase B: verify (untrusted code, no network)"]
    Test["Test command<br/>--network none"]
    Code["Model-generated code"]
  end

  Inst -- "network, nothing to exfiltrate" --> Net["Registry ✓"]
  Actor -- "writes files to worktree" --> Code
  Daemon -- "runs" --> Test
  Test -.->|no key, no egress| X["Internet ✗"]

  classDef trust fill:#e8f7ee,stroke:#2f9e57,color:#123;
  classDef untrust fill:#fdecea,stroke:#d3492f,color:#123;
  class Actor,Key trust;
  class Test,Code,Inst untrust;
```

Both phases run in the **same image and the same runtime**, so dependencies land where they get used. The lockfile picks phase A's command rather than guesswork: `pnpm-lock.yaml`, `yarn.lock` and `package-lock.json` all describe the same `package.json`, and running the wrong one fails outright. Go, Python, Rust, Ruby, PHP, Maven and Gradle work the same way. A repository declaring no dependencies skips the phase.

A timeout bounds phase A (5 minutes by default, `KIWI_INSTALL_TIMEOUT`). A failed install **ends the task with the reason attached** instead of leaving it for the loop to discover. Let the Actor see `Cannot find module 'react'` and it will earnestly edit code, burning your whole budget to learn the run could never have worked.

## The model keys enter neither phase

Your Anthropic, OpenAI or Gemini key stays in the daemon process, which calls the provider directly. Kiwi withholds every model key from the sandbox environment (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`) while still passing through non-model credentials your test command needs. See [Models & provider keys](./models).

**Session mode goes further.** In [Agentic Session Mode](./session-mode) the sandbox persists across the Implementer's tool calls, and by default it receives **no credentials at all**. The model chooses the commands there, and their output travels back to the daemon, so a credential in that environment could be read and echoed without needing a network. If your tests need one, opt in with `KIWI_SESSION_ALLOW_TEST_CREDS=true` and accept that trade knowingly.

Kiwi's differentiation sits in the layer above the sandbox, in the planner and the swarm. The sandbox itself is a well-scoped, minimal-trust execution surface.

## Which image the sandbox uses

You never pass an image. The daemon works it out from what your repository already declares, in order:

1. a **devcontainer** image, if you have one;
2. the **test command's executable**, the strongest signal, because the command names the binary that has to exist. This settles a polyglot repo: a Go service with a frontend has both `go.mod` and `package.json`, and only the command says which one you are testing;
3. **marker files**, with versions read from `go.mod`, `.nvmrc`, `engines.node` and `.python-version`.

It always returns something, because there is nobody to ask. It also **self-corrects**. Kiwi classifies the first failing run, and a missing runtime or version mismatch swaps the image and re-runs once before any of that output reaches the Actor. Only the first failure gets examined, so a genuine test failure costs you nothing extra, and anything unrecognised counts as an honest result. Falsely blaming the environment would hide a real failure.

## When a repository cannot be verified offline

Some projects need the network to *build*, not merely to install. A Next.js app importing `next/font/google` downloads the font on every build, so warming a cache in phase A does not help. The fetch is part of the build, and the build is exactly what has to run without a network.

No agent can fix that by editing code, so Kiwi tells you instead. It classifies the **first** verification run, at a point where nothing model-generated has executed yet, which is what makes the call safe. The loop stops at step 0 and the task names the cause. We kept the classification narrow: assertion errors, type errors and unused variables never get blamed on the network. Telling you to change your repository when the agent simply gave up is the more damaging of the two mistakes.

## The drivers

The sandbox driver is pluggable (`pkg/sandbox`), selected per daemon. Kiwi ships three.

| Driver | Selected by | Use |
| :--- | :--- | :--- |
| **Docker** | default | Development and BYOC. Your test runs in a container. |
| **gVisor (`runsc`)** | `-sandbox-runtime runsc` / `KIWI_SANDBOX_RUNTIME=runsc` | The shared **Free tier**. `runsc` is a user-space kernel that intercepts syscalls, giving stronger isolation between co-tenant workloads on a shared host. |
| **Firecracker** | `KIWI_SANDBOX=firecracker` | A microVM driver for hardened managed execution. |

:::note Status
Docker and gVisor are on the live path: Docker for dev and BYOC, gVisor for the deployed Free tier. The **Firecracker** microVM driver for the managed-dedicated path is **written but not yet deployed or hardware-validated**. The [status table](https://github.com/RunKiwi/kiwi#status) has the current state.
:::

## Resource bounds

Isolation aside, we bound the test run so one task cannot monopolize a host:

- a **wall-clock timeout** per task, from your org's `TaskTimeoutSeconds` limit;
- a **sandbox disk** ceiling (`MaxSandboxDiskMB`);
- the daemon's loop caps, **max-steps** and **max-budget**, which bound how many times a task can invoke the sandbox (see [the Actor–Critic loop](./data-plane)).

## Egress isolation on the shared host

On the Free tier, the free-fleet host runs each daemon's sandbox as a sibling container under `runsc`. Egress gets two layers, because they defend different things.

1. **The verification sandbox has no network at all.** `--network none`, set by the daemon and locked by a unit test so it cannot regress quietly. This layer contains model-generated code.
2. **The host blocks the cloud metadata endpoint.** The *daemon* container legitimately has a network, since it must reach the Control Plane and the LLM APIs, and on a cloud VM the metadata endpoint (`169.254.169.254`) serves the machine's service-account token. Rules in Docker's `DOCKER-USER` chain drop traffic to its token ports while leaving `:53` open, because on GCP that same address is also the DNS resolver and blocking the whole IP takes the fleet offline. Public egress stays untouched. RFC1918 blocking is available and off by default.

Layer 2 ships as scripts in the repository's `deploy/free-fleet/`, with a verifier that proves the metadata fetch fails while ordinary HTTPS still works. The fleet operator applies it, since iptables rules do not survive a reboot on their own. See the [status table](https://github.com/RunKiwi/kiwi#status).
