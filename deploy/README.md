# deploy

Installazione di un'istanza e immagine del toolkit.

| Cartella | Contenuto |
|---|---|
| `compose/` | Istanza completa con Docker Compose: server, sito, server MCP, worker, PostgreSQL con pgvector, SeaweedFS (object storage S3), servizio di embedding. Per un'amministrazione piccola |
| `helm/` | La stessa istanza su Kubernetes: [`helm/docs-italia`](helm/docs-italia/README.md) |
| `toolkit/` | Immagine Docker del toolkit: Bun, Python con Sphinx, Chromium per il PDF, Java per PlantUML ed `epubcheck`. Usata in CI, dal worker e dallo studio (`compose.yml` nei repository dei documenti) |
| `github/` | Workflow da copiare nei repository dei documenti, che richiama il workflow riusabile `.github/workflows/documento.yml` |

Stato:

- `toolkit/Dockerfile`: costruito e provato (1,66 GB): build completa con PDF da Chromium ed EPUB validato da `epubcheck`. `examples/esempio-myst/compose.yml` lo usa per studio e anteprima.
- `github/`: scritto, **non ancora provato** su GitHub.
- `compose/`: istanza con PostgreSQL (pgvector), SeaweedFS e server, che serve anche il server MCP su `/mcp`; provata con `teamdigitale` sincronizzato da GitHub. Mancano sito e servizio di embedding, che arriveranno con le loro fasi. Si avvia con `cp .env.example .env` e `docker compose up -d`.
- `helm/`: chart `docs-italia` (server, worker, sito, SeaweedFS), provato su kind con PSA `restricted` e NetworkPolicy: sync di `teamdigitale` da GitHub e build con PDF ed EPUB validato. Pubblicato dalla CI su `oci://ghcr.io/italia/charts/docs-italia`, con l'immagine `ghcr.io/italia/docs-italia-toolkit`.

Piano di progetto: sezioni 4.1, 4.3, 5.1, 8.
