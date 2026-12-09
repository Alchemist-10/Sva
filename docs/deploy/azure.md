# Azure deployment and cost plan

Owner: Akshay (deployment owner; his Azure for Students subscription). Decision: ADR 0006. Evidence and sources: `docs/research/azure-deploy-cost.md`. Everything here uses the Azure CLI (`az`); the portal is only a fallback where noted.

## 1. Target

| Item | Value |
| --- | --- |
| Subscription | Azure for Students, USD 100 credit, 12 months, spending limit ON (never remove it) |
| Region | `centralindia` (fallback `southindia` if policy blocks Central India) |
| VM | `Standard_B2als_v2` (2 vCPU, 4 GiB), Ubuntu 24.04 LTS, 64 GiB Standard SSD, Standard static public IP |
| Runtime | Docker Compose: `caddy`, `server`, `api`, `db` (unless Flexible Server), one-shot `migrate` |
| Database | Azure Database for PostgreSQL Flexible Server B1ms (free 12 months for students) if step 0 shows it is allowed in the region; else the `db` container |
| Domain | `SVA_DOMAIN`, a subdomain the lead controls (for example `sva.<domain>`). App at `app.${SVA_DOMAIN}` or `${SVA_DOMAIN}/` decided in the F-LND-1/F-OPS-1 ticket; landing at the apex. Fallback FQDN: `<label>.centralindia.cloudapp.azure.com` |
| Images | `ghcr.io/moneytosms/sva-{api,server,caddy}` built by GitHub Actions; the `caddy` image embeds the static UI export |
| Deploy | Pull-based: a systemd timer on the VM runs `docker compose pull && docker compose up -d` every 5 minutes. No Azure credentials in GitHub |
| Secrets | `/etc/sva/.env` on the VM, mode 600, written once over SSH |

## 2. Cost plan

Prices from the Azure Retail Prices API, Central India, accessed 2026-12-10.

| Line item | 24x7 per month | Nightly shutdown (12 h/day) | Worst case per month |
| --- | --- | --- | --- |
| VM B2als_v2 | 17.96 | 8.98 | 32.70 (if forced to B2s) |
| OS disk E6 64 GiB | 5.28 | 5.28 | 5.28 |
| Static public IP | 3.65 | 3.65 | 3.65 |
| Egress (first 100 GB free) | 0 | 0 | 11.00 (200 GB) |
| Blob backups (Cool) | 0.05 | 0.05 | 0.50 |
| Postgres Flexible B1ms | 0 (free window) | 0 | 22.08 (after free window) |
| AI services (Speech F0, Document Intelligence F0) | 0 | 0 | 0 (F0 cannot bill) |
| **Total (USD)** | **26.94** | **17.96** | **75.36** |

- Hackathon window plan: run 24x7 from deploy until one week after the showcase, then nightly shutdown, then delete. Expected spend for the first month about USD 27, leaving about USD 73.
- No paid AI: Speech and Document Intelligence use F0 only; external LLM calls use Sarvam's own credit (not Azure). Never create an Azure OpenAI or paid Cognitive Services resource on this subscription.
- Images are built in GitHub Actions (free for public repos), never on the VM.
- Deallocated VM still costs about USD 9 per month (disk and IP). Delete the resource group when done.

## 3. Guardrails (all five, in this order)

1. **Spending limit** at USD 100 stays on. At exhaustion Azure disables resources; backups in Blob become read-only.
2. **Nightly auto-shutdown** at 01:00 IST (`--time 1930` UTC) outside showcase days.
3. **Budget** USD 60 per month, alerts at 50%, 80%, 100% actual and 100% forecast to all four teammates. If the CLI refuses on the student offer, create it in the portal (Cost Management, Budgets) and note that here.
4. **Guard cron on the VM** (`deploy/scripts/cost-guard.sh`, hourly): sums month-to-date cost via the VM's managed identity and runs `az vm deallocate` on itself above USD 70. Cost data lags up to 24 h, which is why the guard sits USD 30 below the limit.
5. **Teardown date**: put `az group delete -n rg-sva -y` on the team calendar for the agreed end date.

## 4. Runbook

Run from a machine with `az` 2.x logged into the student subscription. Replace values in `<>`.

```bash
# 0. Pre-flight: what does the subscription allow?
az login
az account show --query "{name:name,id:id,offer:subscriptionPolicies.quotaId}" -o table
az provider register -n Microsoft.Compute --wait; az provider register -n Microsoft.Network --wait
az provider register -n Microsoft.Storage --wait; az provider register -n Microsoft.Consumption --wait
az provider register -n Microsoft.DBforPostgreSQL --wait
az policy assignment list --query "[].{n:displayName,p:parameters}" -o json   # look for allowed locations
az vm list-skus -l centralindia --size Standard_B2als_v2 --query "[].{sku:name,restr:restrictions[].reasonCode}" -o json
az postgres flexible-server list-skus -l centralindia -o table | head   # is B1ms offered?

# 1. Variables and resource group
RG=rg-sva; LOC=centralindia; VM=vm-sva; LABEL=sva-$RANDOM; ALERT=<team-email>
az group create -n $RG -l $LOC --tags project=sva owner=akshay

# 2. Network
MYIP=$(curl -s https://api.ipify.org)
az network public-ip create -g $RG -n pip-sva --sku Standard --allocation-method Static --dns-name $LABEL
az network nsg create -g $RG -n nsg-sva
az network nsg rule create -g $RG --nsg-name nsg-sva -n ssh   --priority 100 --protocol Tcp --destination-port-ranges 22  --source-address-prefixes $MYIP/32 --access Allow
az network nsg rule create -g $RG --nsg-name nsg-sva -n http  --priority 110 --protocol Tcp --destination-port-ranges 80  --access Allow
az network nsg rule create -g $RG --nsg-name nsg-sva -n https --priority 120 --protocol Tcp --destination-port-ranges 443 --access Allow

# 3. VM with cloud-init (deploy/cloud-init.yaml installs Docker, compose, 2 GiB swap, ufw, fail2ban, the pull timer and the cost guard)
az vm create -g $RG -n $VM -l $LOC --size Standard_B2als_v2 \
  --image Canonical:ubuntu-24_04-lts:server:latest \
  --admin-username sva --ssh-key-values ~/.ssh/id_ed25519.pub \
  --os-disk-size-gb 64 --storage-sku StandardSSD_LRS \
  --public-ip-address pip-sva --nsg nsg-sva --assign-identity '[system]' \
  --custom-data deploy/cloud-init.yaml

# 4. Auto-shutdown
az vm auto-shutdown -g $RG -n $VM --time 1930 --email $ALERT

# 5. DNS: create an A record for SVA_DOMAIN (and app./www. if used) at the registrar pointing to:
az network public-ip show -g $RG -n pip-sva --query ipAddress -o tsv

# 6. Identity for the cost guard and backups
PID=$(az vm show -g $RG -n $VM --query identity.principalId -o tsv); SUB=$(az account show --query id -o tsv)
az role assignment create --assignee-object-id $PID --assignee-principal-type ServicePrincipal --role "Cost Management Reader" --scope /subscriptions/$SUB
az role assignment create --assignee-object-id $PID --assignee-principal-type ServicePrincipal --role "Virtual Machine Contributor" --scope /subscriptions/$SUB/resourceGroups/$RG
SA=svabackup$RANDOM
az storage account create -g $RG -n $SA --sku Standard_LRS --access-tier Cool --min-tls-version TLS1_2 --allow-blob-public-access false
az storage container create --account-name $SA -n pg --auth-mode login
az role assignment create --assignee-object-id $PID --assignee-principal-type ServicePrincipal --role "Storage Blob Data Contributor" --scope $(az storage account show -n $SA --query id -o tsv)
az storage account management-policy create --account-name $SA -g $RG --policy @deploy/blob-lifecycle.json   # delete after 30 days

# 7. Optional: free Postgres Flexible Server (only if step 0 allowed it)
az postgres flexible-server create -g $RG -n pg-sva -l $LOC --tier Burstable --sku-name Standard_B1ms \
  --storage-size 32 --version 18 --admin-user svaadmin --admin-password '<generated>' \
  --public-access $(az network public-ip show -g $RG -n pip-sva --query ipAddress -o tsv)
# DATABASE_URL=postgres://svaadmin:<pw>@pg-sva.postgres.database.azure.com:5432/sva?sslmode=require

# 8. Budget and alerts (portal fallback if refused)
az monitor action-group create -g $RG -n ag-sva --action email team $ALERT
az consumption budget create-with-rg -g $RG --budget-name sva-60 --amount 60 --category Cost --time-grain Monthly \
  --start-date $(date -u +%Y-%m-01) --end-date 2027-12-01 \
  --notifications '{"a50":{"enabled":true,"operator":"GreaterThanOrEqualTo","threshold":50,"contact-emails":["<team-email>"]},"a80":{"enabled":true,"operator":"GreaterThanOrEqualTo","threshold":80,"contact-emails":["<team-email>"]},"f100":{"enabled":true,"operator":"GreaterThanOrEqualTo","threshold":100,"threshold-type":"Forecasted","contact-emails":["<team-email>"]}}'

# 9. Secrets on the VM (once)
ssh sva@<ip> 'sudo install -d -m 700 /etc/sva && sudo tee /etc/sva/.env >/dev/null && sudo chmod 600 /etc/sva/.env' < local-prod.env
# keys: SVA_DOMAIN, DATABASE_URL (or POSTGRES_PASSWORD), BETTER_AUTH_SECRET, SVA_ADMIN_EMAILS, SMTP_URL, MAIL_FROM,
#       TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT,
#       SARVAM_API_KEY (optional), AZURE_SPEECH_KEY/REGION (optional), AZURE_DOCINTEL_KEY/ENDPOINT (optional),
#       BACKUP_STORAGE_ACCOUNT, BACKUP_AGE_RECIPIENT, COST_GUARD_LIMIT_USD=70
```

## 5. Day-to-day operations

```bash
az vm start -g rg-sva -n vm-sva                      # before demos; allow 3 minutes for models to load
az vm deallocate -g rg-sva -n vm-sva                 # stop compute billing
az vm run-command invoke -g rg-sva -n vm-sva --command-id RunShellScript \
  --scripts "cd /opt/sva && docker compose ps && docker stats --no-stream && free -m && df -h /"
az consumption usage list --start-date $(date -u +%Y-%m-01) --end-date $(date -u +%F) --query "sum([].to_number(pretaxCost))"
az group delete -n rg-sva -y --no-wait               # teardown
```

Restore test (monthly and before the showcase): download the latest backup, `age -d`, `pg_restore` into a scratch container, run `deploy/scripts/verify-restore.sh`.

## 6. Pre-showcase checklist

- [ ] VM started 1 hour before; `/api/health` ready; `docker stats` memory under 3.2 GiB.
- [ ] Month-to-date cost checked and recorded below.
- [ ] TLS valid on every hostname; Telegram webhook `getWebhookInfo` shows no errors.
- [ ] Latest backup under 24 h old; restore test passed this month.
- [ ] Auto-shutdown skipped for the showcase day (`az vm auto-shutdown -g rg-sva -n vm-sva --off`), re-enabled after.

## 7. Verification log

Fill in with real command output when executing (F-OPS-1). Date, who, step, result.

| Date | Who | Step | Result |
| --- | --- | --- | --- |
