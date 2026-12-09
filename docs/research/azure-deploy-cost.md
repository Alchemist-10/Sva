# Cheapest robust Azure hosting for Sva 1.0 on Azure for Students credit

Researched 2026-12-10. Prices are USD list prices from the Azure Retail Prices API (Central India unless stated), 730 h/month. INR not converted (credit is USD-only).

## Question

Cheapest robust way to host Sva 1.0 (Next.js web, FastAPI speech/extraction API, small Postgres account server, TLS) on an Azure for Students subscription, fully managed via Azure CLI, without ever exhausting the credit.

## Short answer

- Recommendation: one Linux VM, **Standard_B2als_v2** (2 vCPU, 4 GiB, AMD burstable) in **Central India**, Docker Compose (web, api, caddy, optional postgres), 64 GiB Standard SSD OS disk, Standard static public IP, Azure DNS label. About **$26.9/month 24x7**, about **$18/month** with 12 h/day auto-shutdown.
- The "free 12 months" student VMs (B1s, B2pts v2, B2ats v2) all have **1 GiB RAM** (B2ats v2 verified; B1s and B2pts v2 are the same 1 GiB class). They cannot hold the speech models. Do not use them for the API.
- Credit is **$100 for 12 months** (official page, no card). 24x7 for 12 months does not fit: even a stopped VM costs ~$6-9/month in disk plus static IP. Plan for a 1-3 month window, then delete the resource group.
- Hard stop already exists: student subscriptions carry a spending limit equal to the credit. At exhaustion resources are disabled (VMs deallocated). This is the primary kill switch. Budgets are alert-only and lag 8-24 h.
- Container Apps and App Service lose on cost or RAM for this workload (details below). Do not use them for the API.
- Free managed Postgres: student offer gives 750 h/month Flexible Server B1ms + 32 GB for 12 months. Use it to take Postgres off the 4 GiB box if the student region policy allows it; otherwise run Postgres in Compose.
- TLS: Caddy with Let's Encrypt on a subdomain of a domain the team owns (A record, free at any registrar/Cloudflare). Azure DNS label is the zero-cost fallback, but Let's Encrypt rate limits are a risk there (inference, see below).
- Deploy: GitHub Actions builds to GHCR (free for public repo); VM pulls (systemd timer or Watchtower). No Azure credentials in GitHub, no open SSH to the internet.
- Biggest unknown: the **student region policy** may not allow Central India or B2als_v2 on your subscription. Check first (command in runbook).
- Azure AI free tiers (Speech F0, Document Intelligence F0) are usable as optional cloud adapters; Azure OpenAI on student subscriptions is unreliable (policy/region blocks reported).

## 1. Azure for Students: credit, expiry, restrictions

Verified (azure.microsoft.com/en-in/free/students, fetched 2026-12-10):
- "USD 100 free credit" to use "within 12 months"; renewable annually while a full-time student; no credit card; one account per person; not usable on Marketplace.
- 12-month free services: 750 h each of B1s, B2pts v2 (Arm) and B2ats v2 (AMD) VMs; 750 h Postgres Flexible Server Burstable B1MS with 32 GB storage and 32 GB backup; 1 Standard Container Registry (100 GB); also MySQL B1MS, SQL MI.
- Always free: Container Apps grant (180,000 vCPU-s, 360,000 GiB-s, 2M requests), App Service up to 10 apps (1 GB, 1 h/day), Functions 1M requests, Cosmos DB free tier, SQL serverless.
- At exhaustion: Microsoft emails you to move to pay-as-you-go; if you do not, "your subscription and its products are disabled".

Verified (learn.microsoft.com spending-limit, updated 2026-11-29): the spending limit equals the credit and cannot be customised; when hit, deployed services are disabled for the rest of the billing period; VMs stopped and deallocated; storage becomes read-only; for multi-month-credit subscriptions services re-enable at the next billing period and must be redeployed. Not blocked by the limit: Marketplace and third-party items. That page does not name Azure for Students; treat applying it to the student offer as **Inference** (the student page's "disabled" wording matches).

Conflict: a web search surfaced snippets claiming other credit/validity figures (90/180 days, $1,000). Those came from search snippets of other pages, not fetched. Trust the fetched official page ($100/12 months) but confirm in the portal: Cost Management + Billing > Credits.

Region restriction (community reports only, no official doc found): student subscriptions get a Microsoft-managed Azure Policy "Allowed resource deployment regions" with a small list that varies per subscription. One user's list included centralindia, eastasia, austriaeast, southeastasia, koreacentral. Others report RequestDisallowedByAzure for VMs/storage and Azure OpenAI. Microsoft Q&A claims regions cannot be added. Check yours before anything else.

## 2. VM pricing (Retail Prices API, Linux, Consumption, 730 h)

| SKU | vCPU / RAM | Central India $/h | $/month | South India $/h | $/month |
|---|---|---|---|---|---|
| B1s | 1 / 1 GiB | 0.0112 | 8.18 | 0.0145 | 10.59 |
| B2ats v2 | 2 / 1 GiB | 0.00615 | 4.49 | 0.0133 | 9.71 |
| B2als v2 | 2 / 4 GiB | **0.0246** | **17.96** | 0.053 | 38.69 |
| B2s (v1) | 2 / 4 GiB | 0.0448 | 32.70 | 0.058 | 42.34 |
| B2ls v2 | 2 / 4 GiB | 0.0448 | 32.70 | 0.0587 | 42.85 |
| B2as v2 | 2 / 8 GiB | 0.0492 | 35.92 | 0.106 | 77.38 |

- B2als v2 RAM (4 GiB) and burst (base 30% per vCPU, 36 credits/h banked, max 864) verified on the Basv2 Learn page (updated 2026-07-27). B2ats v2: 1 GiB, base 20%.
- Spot B2als v2 is $0.02214/h in Central India, only 10% cheaper and evictable. Not worth it. Reserved instances are not available on this credit.
- Whisper plus ONNX decoding is CPU-bound; a 30% baseline means sustained load drains credits. Fine for demo bursts; watch `CPUCreditsRemaining`. B2s v1 and B2ls v2 are the non-AMD alternatives at 1.8x price. If B2als v2 is policy-blocked or out of stock, fall back to B2s in Central India ($32.70).
- Basic Public IP retirement: not verified here. Use Standard SKU static IPv4.

Other line items (Central India, Retail API):
- Standard SSD managed disk: E4 (32 GiB) $2.64/mo, E6 (64 GiB) $5.28/mo, E10 (128 GiB) $10.56/mo. Premium SSD P4 (32 GiB) $5.28, P10 (128 GiB) $19.71. Standard SSD is enough. Disk is billed while the VM is deallocated.
- Public IP: Standard static $0.005/h = $3.65/mo, billed also when deallocated. Basic static $0.0036/h.
- Egress: first 100 GB/month is $0 (tier 0), then $0.11/GB (Internet routing). Ingress free.
- Disk operations $0.002 per 10K ops (negligible).
- Snapshots (Standard SSD LRS) $0.132/GB-month of stored data. Blob Cool LRS $0.011/GB-month, Hot $0.02.
- Postgres Flexible Server Burstable B1MS $0.0245/h = $17.89/mo, storage $0.131/GB-mo (both free 12 months on the student offer, within 750 h and 32 GB).

## 3. Architecture comparison

| Option | Monthly cost (est.) | Fit | Verdict |
|---|---|---|---|
| A. 1 VM B2als v2 + Compose (web, api, caddy, pg) | ~$27 24x7 | Models stay in-process, same Dockerfiles, `compose.yaml` works | Recommended |
| A2. Same + student free Flexible Server PG | ~$27 (PG $0 in free window) | Saves ~250 MB RAM, managed backups | Recommended if region allows |
| B. Container Apps (consumption) + Flexible Server | high | API replica needs ~2 vCPU / 3-4 GiB always warm | Reject |
| C. App Service | Free F1 too small; paid B1 (1.75 GiB) too small | Models do not fit | Reject |

Container Apps math (Retail API, Central India): vCPU active $2.4e-5/s (about $62/vCPU-month), idle vCPU $3e-6/s ($7.8/vCPU-month), memory $3e-6/GiB-s ($7.8/GiB-month). Free grant 180,000 vCPU-s = 50 vCPU-hours, about 7% of one vCPU-month. A 2 vCPU / 4 GiB replica kept warm for models costs on the order of $47/month even if idle and more when active. Scale-to-zero means reloading Whisper, two Indic ONNX models and e5-small on each cold start (tens of seconds, Inference). Read-only root and `/tmp` tmpfs in `compose.yaml` also need rework. Verdict: VM is cheaper and simpler. (Inference on cold-start duration; pricing verified.)

App Service: always-free tier is F1 (1 GB, 1 h CPU/day per the student page "1 hour per day"), cannot host the API. Reject.

## 4. Memory budget on 4 GiB (Inference unless noted)

Known from repo (`backend/Dockerfile`) and Hugging Face API: IndicConformer ml int8 ONNX is **137.7 MB** (verified); hi int8 presumably similar (not fetched); faster-whisper base model.bin about 145 MB (from memory, not fetched); multilingual-e5-small int8 about 118 MB (not fetched). ONNX Runtime and CTranslate2 RSS is typically 2-3x file size once loaded plus activations.

| Component | Estimated RSS |
|---|---|
| OS + dockerd + containerd | 350-450 MB |
| Caddy | 30-50 MB |
| Next standalone (`node server.js`) | 150-250 MB |
| FastAPI + uvicorn + Python libs | 150-250 MB |
| faster-whisper base int8 loaded | 300-500 MB |
| IndicConformer ml + hi ONNX int8 | 500-900 MB |
| e5-small ONNX | 200-300 MB |
| Postgres tuned (shared_buffers 64-128 MB, max_connections 20) | 150-250 MB |
| Total | about 1.8-2.9 GB |

- Likely fits in 4 GiB (3.4-3.7 GiB usable) with headroom, but a concurrent transcribe plus Indic decode could spike. Add a **2 GiB swap file** on the OS disk (swappiness 10) as insurance, set `mem_limit` per container (api 2g, web 400m, pg 300m), and `OMP_NUM_THREADS=2`.
- Measure before trusting: run `docker stats` during a transcription on the VM and record in `docs/validation.md`.
- Move off-box if tight: (1) Postgres to the free Flexible Server; (2) Sarvam/Azure Speech as consented cloud option; (3) build images in CI, never on the VM (npm build and model download need more than 4 GiB headroom and disk).
- Disk: images (python base + onnxruntime + ctranslate2 + models, roughly 3-4 GB, Inference) plus node image. 64 GiB OS disk is comfortable; 32 GiB (E4, $2.64) is possible if you `docker image prune` after each deploy.

## 5. TLS and domain

- Caddy automatic HTTPS needs inbound 80 and 443 and a DNS name pointing to the VM.
- Option 1 (recommended): subdomain of an owned domain, A record to the Standard static IP; DNS hosted at the registrar or Cloudflare (free). Azure DNS public zone costs about $0.50/zone/month plus per-query fees (zone price **not retrieved**, treat as unverified); not needed.
- Option 2 (fallback, free): `az network public-ip update --dns-name <label>` gives `<label>.centralindia.cloudapp.azure.com`. Caveat, **Inference**: `cloudapp.azure.com` is not in the Public Suffix List (only `cloudapp.net` is, checked in publicsuffix.org list 2026-12-10), so Let's Encrypt treats `azure.com` as the registered domain for its per-domain certificate rate limit (shared with every Azure user). Issuance may intermittently fail. Caddy can fall back to ZeroSSL automatically, which mitigates this.
- Mic capture requires a secure context, so HTTPS is mandatory for phones (the app's own invariant).

## 6. Cost guardrails (CLI)

Facts (MS Learn "Create and manage budgets", updated 2026-11-18): budgets only alert, they never stop spend; cost data lags 8-24 h, evaluated every 24 h; new subscriptions need up to 48 h before Cost Management works; up to 5 thresholds and 5 emails; action groups can call webhooks/automation at subscription or RG scope; Microsoft recommends REST over CLI. Student offers are **not named** as supported; whether `az consumption budget` works on a student subscription is **unverified, test on day 1**.

Layers (in order of reliability):
1. Native spending limit at $100 (hard stop, cannot be disabled without a card; keep it).
2. VM auto-shutdown daily (cuts compute, not disk/IP). `az vm auto-shutdown --time` takes UTC `HHMM`. The Learn page mentions auto-restart but the CLI has no built-in auto-start; start manually with `az vm start` (Inference; the Start/Stop VMs v2 solution adds cost).
3. Budget at $60/month with alerts at 50/80/100% actual and 100% forecast, email to three maintainers.
4. Self-defence cron on the VM (system-assigned identity with Reader on the subscription and Virtual Machine Contributor on the RG) that sums `az consumption usage list` for the month and runs `az vm deallocate` if above $70. Usage data lags up to a day, so the margin of $30 is for one day's worst spike (about $2-3 of VM + egress).
5. Calendar kill: delete the resource group on a fixed date after the hackathon (`az group delete`).

## 7. Deployment flow

Recommended pull-based, no Azure credentials in GitHub:
1. GitHub Actions (public repo, free minutes) builds `apps/web/Dockerfile` and `backend/Dockerfile` with `docker/build-push-action`, pushes to `ghcr.io/moneytosms/sva-{web,api}:<sha>` and `:prod`. Build runs on the runner, not the VM.
2. VM runs `docker compose pull && docker compose up -d` from a systemd timer (every 5 minutes) or Watchtower (about 20 MB RAM). Repo/GHCR packages public so no token; if private, a read-only PAT stored in `/etc/sva/ghcr` on the VM.
3. App secrets (Postgres password, Telegram token, JWT secret) in `/etc/sva/.env` on the VM (mode 600), seeded once by the maintainer over SSH. GitHub environments hold only build-time/public values. Note the repo rule: no `.env` is needed for the keyless default, secrets only apply to account server and bots.
4. Alternative push-based: `az vm run-command invoke` from Actions needs an Azure login (OIDC app registration). Student tenants may block app registration (**unverified**). SSH deploy needs port 22 open to GitHub runner IPs (not restrictable). Prefer pull.
5. SSH: NSG rule restricted to maintainer IPs (`--source-address-prefixes <ip>/32`), key-only auth, ufw plus fail2ban.

Backups: nightly `pg_dump | age -r <pubkey> | az storage blob upload` to a Cool-tier Standard LRS storage account via the VM managed identity (`Storage Blob Data Contributor`), 30-day lifecycle rule. A few MB per month costs well under $0.10. The account DB holds emails, phone numbers and emergency contacts, so encrypt (DPDP posture). Disk snapshots are an alternative ($0.132/GB-month of changed data) but cost more than dumps. If using the free Flexible Server, its built-in backup (32 GB free in the window) applies.

## 8. Free AI services on a student subscription

- Azure AI Speech F0 (verified, pricing page): 5 audio hours/month STT real-time, 0.5M characters/month neural TTS, no batch. Paid S1 STT $1.00 per audio hour (Retail API); neural TTS about $15 per 1M characters from the "Emb" meter (standard neural rate not retrieved, Inference). Only one F0 resource per subscription per region typically (Inference).
- Azure AI Document Intelligence F0 (verified): 500 pages/month, no premium features; paid per 1000 pages not retrieved. Usable for prescription OCR as optional consented adapter; free tier output limited (F0 processes only the first 2 pages per document, Inference from older docs).
- Azure OpenAI: the student page advertises it, but 2026 Microsoft Q&A threads report RequestDisallowedByAzure / InvalidTemplateDeployment from the student region policy and separate approval constraints. Treat as **not available** until a deployment actually succeeds. Free tiers do not carry a spend risk; set `ALLOW_EXTERNAL_PROVIDERS=false` by default per repo policy.

## 9. Cost table

Assumptions: Central India, 730 h, B2als v2, E6 64 GiB, Standard static IP, DNS free. Postgres in Compose (A) or free Flexible Server (A2, $0 inside the free window of 12 months).

| Line item | 24x7 1 month | 12 h/day 1 month (365 h) | Worst case 1 month |
|---|---|---|---|
| VM B2als v2 (worst: B2s fallback) | 17.96 | 8.98 | 32.70 |
| OS disk E6 64 GiB | 5.28 | 5.28 | 5.28 |
| Public IP Standard static | 3.65 | 3.65 | 3.65 |
| Egress (100 GB free; worst: 200 GB) | 0 | 0 | 11.00 |
| Disk ops, DNS, GHCR, Caddy | 0 | 0 | 0.50 |
| Blob backups | 0.05 | 0.05 | 0.50 |
| Postgres Flexible Server (outside free window) | 0 | 0 | 17.89 + 4.19 storage (32 GB) |
| Total | **26.94** | **17.96** | **75.71** |
| Share of $100 | 27% | 18% | 76% |

Runway at 24x7: $100 / $26.94 is about 3.7 months. Idle-but-stopped (deallocated) fixed cost is $8.93/month (disk E6 + IP), or $6.29 with E4. Worst case row is a stress bound, not a plan; the spending limit caps it anyway.

Hackathon-window plan: 1 month 24x7 ($27) leaves $73. Do not keep the VM 12 months.

## 10. Budget kill switch plan

- T0: confirm credit amount, region policy, SKU availability (runbook step 0). Keep the default spending limit on.
- Daily: auto-shutdown at 01:00 IST (19:30 UTC) when no demos; maintainers `az vm start` before showcase.
- Alerts: budget $60 (50/80/100% actual, 100% forecast) to three emails; action group webhook optional.
- Guard cron on VM at $70 month-to-date: `az vm deallocate`.
- Hard stop: spending limit at $100 disables everything (re-enable requires next period and redeploy; Sva has no server-only data except account DB, so keep backups in Blob and note blob storage also becomes read-only).
- End date: `az group delete -n rg-sva -y --no-wait` on the day after the showcase window closes.

## 11. Runbook outline (az CLI)

```bash
# 0. Pre-flight (check what the subscription allows)
az login
az account show --query "{name:name,id:id,state:state,offer:subscriptionPolicies.quotaId}" -o table
az provider register -n Microsoft.Compute -n Microsoft.Network -n Microsoft.Storage -n Microsoft.Consumption -n Microsoft.Insights --wait
az policy assignment list --query "[?contains(displayName,'region') || contains(displayName,'location')].{n:displayName,p:parameters}" -o json
az vm list-skus -l centralindia --size Standard_B2als_v2 --query "[].{sku:name,restr:restrictions[].reasonCode}" -o json

# 1. Resource group
RG=rg-sva; LOC=centralindia; VM=vm-sva; LABEL=sva-demo-$RANDOM
az group create -n $RG -l $LOC --tags project=sva purpose=hackathon

# 2. Network: IP, NSG (22 restricted, 80, 443)
MYIP=$(curl -s https://api.ipify.org)
az network public-ip create -g $RG -n pip-sva --sku Standard --allocation-method Static --dns-name $LABEL
az network nsg create -g $RG -n nsg-sva
az network nsg rule create -g $RG --nsg-name nsg-sva -n ssh  --priority 100 --protocol Tcp --destination-port-ranges 22  --source-address-prefixes $MYIP/32 --access Allow
az network nsg rule create -g $RG --nsg-name nsg-sva -n http --priority 110 --protocol Tcp --destination-port-ranges 80  --access Allow
az network nsg rule create -g $RG --nsg-name nsg-sva -n https --priority 120 --protocol Tcp --destination-port-ranges 443 --access Allow

# 3. VM (Ubuntu 24.04, SSH key only, 64 GiB Standard SSD, managed identity)
az vm create -g $RG -n $VM -l $LOC --size Standard_B2als_v2 \
  --image Canonical:ubuntu-24_04-lts:server:latest \
  --admin-username sva --generate-ssh-keys --authentication-type ssh \
  --os-disk-size-gb 64 --storage-sku StandardSSD_LRS \
  --public-ip-address pip-sva --nsg nsg-sva --assign-identity '[system]'
# (cloud-init: install docker, compose plugin, 2 GiB swap, ufw, fail2ban, systemd pull timer)

# 4. Auto-shutdown (UTC HHMM) with email warning
az vm auto-shutdown -g $RG -n $VM --time 1930 --email "you@example.com"

# 5. DNS: either A record at registrar to $(az network public-ip show -g $RG -n pip-sva --query ipAddress -o tsv)
#    or fallback FQDN: $LABEL.centralindia.cloudapp.azure.com

# 6. Managed identity roles (guard cron + backup upload)
PID=$(az vm show -g $RG -n $VM --query identity.principalId -o tsv)
SUB=$(az account show --query id -o tsv)
az role assignment create --assignee-object-id $PID --assignee-principal-type ServicePrincipal --role Reader --scope /subscriptions/$SUB
az role assignment create --assignee-object-id $PID --assignee-principal-type ServicePrincipal --role "Virtual Machine Contributor" --scope /subscriptions/$SUB/resourceGroups/$RG
az storage account create -g $RG -n svabackup$RANDOM --sku Standard_LRS --access-tier Cool --min-tls-version TLS1_2 --allow-blob-public-access false
# then Storage Blob Data Contributor to $PID on that account

# 7. Budget + alerts (test: may not be supported on student offers)
az monitor action-group create -g $RG -n ag-sva-budget --action email lead you@example.com
AG=$(az monitor action-group show -g $RG -n ag-sva-budget --query id -o tsv)
az consumption budget create-with-rg -g $RG --budget-name sva-60 --amount 60 --category Cost --time-grain Monthly \
  --start-date $(date -u +%Y-%m-01) --end-date 2027-03-01 \
  --notifications "{\"a50\":{\"enabled\":true,\"operator\":\"GreaterThanOrEqualTo\",\"threshold\":50,\"contact-emails\":[\"you@example.com\"],\"contact-groups\":[\"$AG\"]},\"a80\":{\"enabled\":true,\"operator\":\"GreaterThanOrEqualTo\",\"threshold\":80,\"contact-emails\":[\"you@example.com\"]},\"f100\":{\"enabled\":true,\"operator\":\"GreaterThanOrEqualTo\",\"threshold\":100,\"threshold-type\":\"Forecasted\",\"contact-emails\":[\"you@example.com\"]}}"
# Note: the Learn example is RG-scoped and uses start dates on the first of the month; if it errors, create the budget in the portal or via REST.

# 8. Operations
az vm deallocate -g $RG -n $VM     # stops compute billing (disk + IP still bill)
az vm start -g $RG -n $VM
az vm run-command invoke -g $RG -n $VM --command-id RunShellScript --scripts "docker compose -f /opt/sva/compose.yaml ps"
az consumption usage list --start-date $(date -u +%Y-%m-01) --end-date $(date -u +%F) --query "sum([].to_number(pretaxCost))"
az advisor recommendation list -o table   # cost category only; low value on one VM
az group delete -n $RG -y --no-wait       # kill switch / teardown
```

Compose adaptation (small diff, not applied): add `caddy` service on 80/443 with a Caddyfile `sva.example.com { reverse_proxy web:3000 }`, change `web` ports to internal only, add `postgres` (or point `DATABASE_URL` to the Flexible Server with `sslmode=require` and a firewall rule for the VM IP), add `mem_limit`s. The api service stays unexposed, as in `compose.yaml`.

## Risks and unknowns

- Student region/SKU policy may block Central India or B2als_v2 (community reports only). If South India only: B2als v2 is $38.69/month (2.2x), so compare B2s in Central India if allowed.
- `az consumption budget` on student offers unverified; fall back to the spending limit plus the VM guard cron.
- Credit figure conflict in search snippets (90/180 days, $1,000); the fetched official page says $100/12 months.
- RAM estimates for Indic ONNX and Whisper are Inference, not measured. B2als v2 CPU credit exhaustion under sustained transcription not measured.
- Let's Encrypt rate limit on `azure.com` via cloudapp label is Inference; use an owned domain.
- Free 12-month Postgres applies only to "new customers" and counts against the same subscription; after 12 months $17.89/month plus storage.
- Azure AI Speech/Document Intelligence/OpenAI behaviour on student policy is not verified by a deployment; both F0 tiers need region support.
- Cost data lag of 8-24 h means any alert-based guard can be a day late; only the spending limit is immediate.
- Spending limit applicability to the student offer is inferred from general docs plus the student page's "disabled" wording.

## Sources (all accessed 2026-12-10)

- https://azure.microsoft.com/en-in/free/students/ : $100 credit, 12 months, free services list, behaviour at exhaustion.
- https://azure.microsoft.com/en-us/free/students : same, US copy.
- https://learn.microsoft.com/en-us/azure/cost-management-billing/manage/spending-limit : spending limit behaviour.
- https://learn.microsoft.com/en-us/azure/cost-management-billing/costs/tutorial-acm-create-budgets : budgets are alert-only, latency, CLI example.
- https://learn.microsoft.com/en-us/azure/virtual-machines/sizes/general-purpose/basv2-series : B2ats/B2als/B2as RAM, burst credits.
- https://learn.microsoft.com/en-us/azure/virtual-machines/auto-shutdown-vm : `az vm auto-shutdown`, UTC default.
- https://prices.azure.com/api/retail/prices : VM, disk, IP, bandwidth, Postgres, snapshot, blob, Speech, Container Apps prices (filters by armRegionName centralindia/southindia).
- https://azure.microsoft.com/en-us/pricing/details/cognitive-services/speech-services/ : Speech F0 limits.
- https://azure.microsoft.com/en-us/pricing/details/ai-document-intelligence/ : 500 pages/month free.
- https://azure.microsoft.com/en-us/pricing/details/container-apps/ : Consumption free grant.
- https://huggingface.co/api/models/OpenVoiceOS/ai4bharat-indicconformer-ml-onnx/tree/e3c79c0a33835432119fd27bf7d53a40138a6401 : ml int8 model 137,677,313 bytes.
- https://publicsuffix.org/list/public_suffix_list.dat : only `cloudapp.net` listed, not `cloudapp.azure.com`.
- https://learn.microsoft.com/en-us/answers/questions/5638283/azure-policy-blocking-resource-deployment-in-multi , https://techcommunity.microsoft.com/discussions/microsoft-learn-for-educators/azure-for-students---locations-now-restricted-by-policy/4442469 : region policy reports (community, anecdotal).
- https://learn.microsoft.com/en-us/answers/questions/5843864/invalidtemplatedeployment-policy-violation-when-de : Azure OpenAI blocked by student policy (community).
- /Users/srimoneyshankar/Projects/Sva/compose.yaml, backend/Dockerfile, apps/web/Dockerfile : service layout, pinned models, read-only API.
