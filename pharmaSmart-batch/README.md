# pharmaSmart-batch

Pipeline de consolidation quotidien (Spring Batch) — SEMOIS, classification ABC, snapshot de stock, rapprochement
référentiel, avoirs, purge des ventes en attente.

> **Ce module n'est plus une application autonome.** Depuis le chantier A de
> [docs/PLAN-FUSION-BATCH-DANS-APP.md](../docs/PLAN-FUSION-BATCH-DANS-APP.md), c'est une
> **bibliothèque** de `pharmaSmart-app` : le pipeline s'exécute dans la JVM de l'application, il
> n'y a plus de service Windows `pharmasmart-batch`, plus de jar exécutable, plus d'installeur.

## Ce que le module contient

| Répertoire | Contenu |
|---|---|
| `batch/pipeline/` | Étapes tasklet du domaine (`PipelineQuotidienStepsConfig`) et déclencheur (`PipelineQuotidienScheduler`) |
| `batch/classification/` | Étape chunk de classification ABC-Pareto |
| `batch/semois/` | Étape chunk de recalcul SEMOIS (VMM, stock-objectif) |
| `batch/referentiel/` | Rapprochement des produits nouveaux avec le référentiel BDPM |
| `batch/inventaire/` | Import de lignes d'inventaire (job déclaré, pas encore déclenché) |
| `batch/config/` | `asyncJobOperator` |

**Aucune règle métier ici** : tout est délégué aux services de `pharmaSmart-domain`
(`ClassificationCriticiteService`, `SemoisCalculationService`, `RapprochementProduitService`,
`PurgeVentesEnAttenteJob`, `AvoirExpirationJob`…). Le module n'apporte que l'infrastructure Spring
Batch : chunks, listeners de skip, reprise depuis l'étape en échec et historique des exécutions.

## Configuration

Il n'y a plus de `application.yml` dans ce module — un fichier à la racine du classpath serait
chargé par l'application et imposerait ses propres valeurs. Tout est dans
`pharmaSmart-app/src/main/resources/config/application.yml` :

| Propriété | Rôle |
|---|---|
| `spring.batch.job.enabled: false` | empêche Boot de lancer un job au démarrage |
| `spring.batch.jdbc.table-prefix` | tables `BATCH_*`, créées par la migration Flyway V2.1.91 |
| `pharma-smart.batch.active` | interrupteur de `PipelineQuotidienScheduler` |
| `pharma-smart.batch.chunk-size` | taille de chunk des étapes SEMOIS et classification |
| `pharma-smart.batch.cron-schedule` | cron du pipeline, en plus du rattrapage au démarrage |

## Build

```bash
# Compiler le module seul
mvnw.cmd -pl pharmaSmart-batch -am compile -DskipTests

# Le livrable est celui de l'application, qui embarque ce module
mvnw.cmd clean package -Pprod
```

> ⚠️ **Un `clean` est obligatoire sur un poste qui a construit ce module avant la fusion.**
> L'ancien `target/classes/application.yml` survit à la suppression de sa source, repart dans le
> jar et impose `web-application-type: none` à l'application : elle démarre alors sans serveur web,
> et l'erreur affichée parle de sécurité (`AuthenticationConfiguration` introuvable), pas de batch.
> `mvnw.cmd clean -pl pharmaSmart-batch` suffit — constaté le 2026-12-07, détaillé au §4.1 du plan.

## Déclenchement

1. **Rattrapage au démarrage** (`ApplicationReadyEvent`, asynchrone) — en officine, le poste étant
   éteint la nuit, c'est le mécanisme qui fait le travail en pratique.
2. **Cron** `pharma-smart.batch.cron-schedule`, utile quand le poste reste allumé (jours de garde).

Spring Batch ignore un job déjà `COMPLETED` pour la date du jour et reprend un job `FAILED` à son
étape en échec : les deux déclencheurs peuvent coexister sans double traitement.

## Où est l'assemblage du job

Dans **`pharmaSmart-app`** : `com.kobe.warehouse.config.batch.PipelineQuotidienJobConfig`. Trois de
ses quatorze étapes appellent des services du module application (facturation, certification FNE,
inventaire tournant), que ce module-ci ne peut pas voir — il en est la dépendance, pas l'inverse.
Les huit étapes tasklet qui ne touchent que le domaine sont ici, dans
`PipelineQuotidienStepsConfig`.

Le nom Spring Batch du job reste `nightlyPipelineJob`, clé d'identité des instances dans
`BATCH_JOB_INSTANCE` : le renommer repartirait d'un historique vide.

## Postes déjà équipés

Le chantier C a retiré les scripts, l'installeur et la configuration du service
`pharmasmart-batch`. Sur un poste où il reste installé, **le pipeline s'exécute deux fois** :
il est désinstallé par l'installeur NSIS, par `service/pharmasmart-setup.ps1 install -Target app`
ou à la main par `src-tauri/service/remove-batch-service.ps1`.
