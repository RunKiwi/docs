# DNS runbook — docs.runkiwi.dev

This site is served on **Vercel** at the custom domain **`docs.runkiwi.dev`**. You must create one
DNS record at whoever manages the `runkiwi.dev` zone. Vercel provisions and renews TLS automatically
once the record resolves.

> You cannot complete this from the repo alone — the DNS record must be created by a person with
> access to the `runkiwi.dev` DNS zone. The steps below are copy-pasteable.

## Step 1 — Add the domain in Vercel

1. Open the `RunKiwi/docs` project in the Vercel dashboard.
2. **Settings → Domains → Add** and enter `docs.runkiwi.dev`.
3. Vercel shows the exact record to create. For a subdomain it is a **CNAME** to
   **`cname.vercel-dns.com`** (this is the value to use).

## Step 2 — Create the DNS record

In the `runkiwi.dev` DNS zone (Cloudflare, Namecheap, Route 53, etc.), create:

| Type | Name / Host | Value / Target | TTL | Proxy |
| :--- | :--- | :--- | :--- | :--- |
| `CNAME` | `docs` | `cname.vercel-dns.com` | Auto / 3600 | **DNS only** |

Notes:

- **Name/Host** is just `docs` (the provider appends `.runkiwi.dev`). Some providers want the FQDN
  `docs.runkiwi.dev`.
- If you use **Cloudflare**, set the record to **DNS only** (grey cloud), not Proxied (orange
  cloud), so Vercel can issue its own TLS certificate. You may re-enable proxy later if desired.
- If your provider forbids a CNAME at this name, use the Vercel-provided A record instead
  (`76.76.21.21` at time of writing — always use the value Vercel shows in Step 1, which is
  authoritative).

### Copy-paste examples

Cloudflare (wrangler / API-style):

```
Type:   CNAME
Name:   docs
Target: cname.vercel-dns.com
Proxy:  DNS only
```

AWS Route 53 (CLI):

```bash
aws route53 change-resource-record-sets --hosted-zone-id <ZONE_ID> --change-batch '{
  "Changes": [{
    "Action": "UPSERT",
    "ResourceRecordSet": {
      "Name": "docs.runkiwi.dev",
      "Type": "CNAME",
      "TTL": 3600,
      "ResourceRecords": [{ "Value": "cname.vercel-dns.com" }]
    }
  }]
}'
```

## Step 3 — Verify

1. Wait for propagation (usually minutes; up to ~1 hour).
2. Check resolution:

   ```bash
   dig +short docs.runkiwi.dev
   # expect: cname.vercel-dns.com (and Vercel edge IPs)
   ```

3. In Vercel **Settings → Domains**, `docs.runkiwi.dev` should flip to **Valid Configuration**.

## Step 4 — TLS

Vercel automatically issues and renews a Let's Encrypt certificate once the record resolves — no
action required. Confirm:

```bash
curl -sI https://docs.runkiwi.dev | head -n 1   # expect: HTTP/2 200
```

## Rollback

To move off Vercel, delete the `docs` CNAME (or repoint it at the new host's target). No other
records are involved, so removal is clean and immediate once TTL expires.
