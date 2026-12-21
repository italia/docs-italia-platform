# Chart Helm: docs-italia

L'istanza di `deploy/compose` su Kubernetes: server (API e dashboard), worker
della coda, sito pubblico e un volume per i file pubblicati (un
PersistentVolumeClaim ReadWriteMany). PostgreSQL è esterno (con `pg_trgm`).
Nessun pod del chart tiene dati suoi. Server, worker e sito usano tutti
l'immagine del toolkit (`deploy/toolkit/Dockerfile`), che contiene anche il sito
compilato.

| Percorso sull'host | Servizio |
|---|---|
| `/` | sito (Astro, porta 4321) |
| `/api`, `/dashboard/`, `/mcp` | server (porta 8080, `WORKER=0`); `/mcp` è il server MCP |

Il worker è un secondo Deployment dello stesso server con `WORKER=1`, senza
Service: esegue sync e build (Sphinx, Chromium per i PDF, Java per PlantUML ed
epubcheck) in `/tmp`. Le migrazioni girano in un Job hook
pre-install/pre-upgrade.

## Installazione

Valori minimi:

```yaml
image:
  tag: "sha-<commit>"
imagePullSecrets: [{ name: ghcr-secret }]
ingress:
  host: docs.example.org
config:
  dashboardAdminEmails: admin@example.org
  smtpFrom: "Docs Italia <no-reply@example.org>"
secrets:
  databaseUrl: postgres://docs_italia:…@db.example.org:5432/docs_italia?sslmode=require
  adminToken: …           # openssl rand -hex 32
  smtpUrl: smtp://utente:password@smtp.example.org:587
storage:
  storageClassName: azurefile-csi   # ReadWriteMany
networkPolicy:
  postgres:
    cidrs: [203.0.113.10/32]
```

```bash
helm install docs-italia oci://ghcr.io/italia/charts/docs-italia --version <chart> \
  -n docs-italia -f values.yaml --wait --timeout 10m
curl -fsS -X POST -H "Authorization: Bearer $ADMIN_TOKEN" https://docs.example.org/api/admin/sync/<organizzazione>
```

**Motori di ricerca**: `config.noindex` è `"1"` per default. Sito, API e
dashboard rispondono con `X-Robots-Tag: noindex` e `robots.txt` esclude
tutto, perché l'istanza non deve comparire nei risultati con un dominio
diverso da docs.italia.it. Si mette a `"0"` solo il giorno del passaggio del
dominio (todo.md, 0.3, G4).

Al posto di `secrets.*` si può indicare un Secret con le stesse chiavi
(`DATABASE_URL`, `ADMIN_TOKEN`, …): `secrets.existingSecret`. Se lo sincronizza
una `SecretProviderClass` del driver Secrets Store CSI (per esempio da Azure Key
Vault), indicarla in `secrets.secretProviderClass`: server, worker e Job la
montano, così il driver crea il Secret prima che partano.

La CI (`.github/workflows/ci.yml`) esegue solo `helm upgrade
--reset-then-reuse-values` con chart e immagine nuovi: il primo install si fa a
mano. Per il cluster developers-italia-prod i values degli ambienti stanno in
`teamdigitale/k8s-configuration`, `helm/docs-italia/`.

## File

Server e worker tengono pacchetti e file scaricabili nel volume che montano in
`/data` (`STORAGE_DIR`, lo storage su file system del server); li serve l'API.
Il claim è `ReadWriteMany` perché lo montano due Deployment, anche durante un
rollout: la storage class deve supportarlo (Azure Files, NFS). Resta se la
release viene disinstallata (`storage.keep`); `storage.existingClaim` usa un
claim creato altrove. Con `storage.enabled: false` si usa uno storage
S3-compatibile esterno (`config.env` e `S3_SECRET_ACCESS_KEY`).

## Sicurezza

- Tutti i container girano con uid/gid 1000, filesystem di sola lettura,
  nessuna capability, `seccompProfile: RuntimeDefault` e nessun token del
  ServiceAccount: rispettano il Pod Security Standard `restricted`. Scrivono
  solo in `/tmp` (emptyDir; per il worker `worker.tmpSizeLimit`), `/dev/shm`
  (Chromium) e nel volume dei file (server e worker).
- NetworkPolicy: tutto chiuso, poi ingress-nginx → sito e server; sito →
  server; server → PostgreSQL (`networkPolicy.postgres.cidrs`), SMTP e HTTPS su
  Internet (GitHub, JWKS delle Actions); worker → PostgreSQL e HTTPS su
  Internet; Job di migrate → solo PostgreSQL.
  Le regole usano i selector per i pod del cluster, perché con Cilium un
  `ipBlock` non corrisponde mai a IP di pod o nodi.

## Note

- `config.trustProxy` è `"1"` di serie: il server legge l'ultima voce di
  `X-Forwarded-For`, quella aggiunta da ingress-nginx (le precedenti le sceglie
  il client). Senza, i limiti di frequenza del magic link e del server MCP
  valgono per tutta l'istanza, perché ogni richiesta arriva dall'ingress. Va
  messo a `""` se la NetworkPolicy è spenta o il server è raggiungibile senza
  l'ingress davanti: un client potrebbe scegliere il proprio indirizzo.
- Un solo worker (`strategy: Recreate`): la coda in PostgreSQL basterebbe per
  più repliche, ma ogni build tiene occupati fino a 2 CPU e 3 GiB.
