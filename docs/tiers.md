---
id: tiers
title: "Managed vs BYOC: running coding agents in your own VPC"
sidebar_label: Tiers & the Free fleet
description: "Kiwi runs managed on our fleet or BYOC inside your cloud. The daemon, protocol and execution loop are identical; only who operates the machine changes."
sidebar_position: 11
---

# Managed vs BYOC: running coding agents in your own VPC

Kiwi has two fleet types. A **managed** fleet is operated by Kiwi; a **byoc** fleet runs in the customer's own cloud. On top of those, the product exposes tiers:

- **Free**: every signup runs on a Kiwi-operated **shared managed fleet**. Live in production.
- **Pro**: a dedicated fleet (managed-dedicated or BYOC). There is **no self-serve checkout**: an upgrade is arranged by contacting the team from the dashboard.

## The Free tier: one daemon process per org

The Free tier runs every signup on a Kiwi-operated **shared fleet**. Rather than a heavy VM per customer, it runs **one lightweight `kiwidaemon` process per org**, each with its own keypair (so the credential-sealing boundary is unchanged), packed onto shared hosts and **scaled to zero when idle**.

Usage is bounded by per-org limits enforced at lease time:

- **one concurrent job**,
- a **per-task wall-clock cap** (`TaskTimeoutSeconds`), and
- a monthly **agent-minute** ceiling (`MaxAgentMinutesPerMonth`).

A rolling-window abuse heuristic (e.g. a cryptomining signature) **auto-suspends** an abusive org. Both sandbox phases run under **gVisor (`runsc`)** for stronger isolation between co-tenants on the shared host, and the host blocks the cloud metadata endpoint. See [egress isolation](./sandbox).

When a task cannot start, the queue says why rather than spinning: at a cap, waiting on a cold start, or with no runner registered at all. See [Observability](./observability).

## Cold-start on submit

Because idle orgs are scaled to zero, there is usually no daemon running when you submit. The **provisioner** (`pkg/provisioner`) cold-starts one:

1. On submit, a `ProvisioningRequest` of type `provision` is enqueued for your org.
2. The provisioner claims it (atomically, `FOR UPDATE SKIP LOCKED`), mints a **single-use join token**, and launches a per-org `kiwidaemon` container.
3. The new daemon registers, begins polling, and leases your task.

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant API as Control Plane
  participant Prov as Provisioner
  participant Launcher as Docker launcher
  participant Daemon as Per-org daemon

  User->>API: submit task (org has no daemon)
  API->>Prov: enqueue ProvisioningRequest{provision}
  Prov->>Prov: claim (SKIP LOCKED)
  Prov->>API: mint single-use join token
  Prov->>Launcher: docker run kiwidaemon (runsc)
  Launcher-->>Daemon: start
  Daemon->>API: register + poll
  API-->>Daemon: lease worker-spec
  Note over Daemon: runs Actor–Critic loop → PR
```

## Scale to zero

A background **sweep** loop keeps the fleet lean:

- **Idle reclaim**: a free daemon whose org has had no task activity for the idle TTL (default 15 minutes) is reclaimed: a `reclaim` request stops the container and deregisters the daemon. The next submit cold-starts a fresh one.
- **Stale recovery**: a provisioning request stuck `in_progress` past the stale TTL (default 5 minutes) is reclaimed and retried. Provision and reclaim side effects are idempotent, so recovery is safe.

Cadences and TTLs are environment-tunable for operations.

## Where the Free tier runs

The Free tier is split across two execution substrates because the API/orchestrator run on **Cloud Run**, which cannot perform the provisioner's `docker run` launches or run a `runsc` sandbox:

1. **Control plane on Cloud Run**: `kiwi-api`, `kiwi-orchestrator`, `kiwi-frontend`, backed by Cloud SQL on a private IP. Cloud Run leaves the provisioner disabled, so it only runs the singleton sweepers.
2. **A Docker + gVisor GCE VM** (the "free-fleet host") with `runsc` registered as a Docker runtime, on the same VPC as Cloud SQL. It runs the control-plane binary with the provisioner enabled and cold-starts per-org daemon containers; each daemon's test sandbox runs as a sibling container under `runsc`.
3. **The `kiwidaemon` image** in Artifact Registry, built from the repository's `Dockerfile`.

## Pro

**Pro** moves you to a **dedicated fleet**, either managed-dedicated (a per-org VM) or BYOC (you run the daemon in your own cloud). The managed-dedicated path (per-org VM Terraform, KMS envelope crypto, Firecracker driver) is **written but not yet deployed or hardware-validated**, so Pro runs BYOC today. There is **no self-serve checkout**, so upgrading means talking to us. See the [status table](https://github.com/RunKiwi/kiwi#status).
