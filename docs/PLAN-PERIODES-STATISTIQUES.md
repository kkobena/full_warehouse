# Plan — Périodes des statistiques et des rapports

> Issu de la phase 1 du [plan du tableau de bord d'accueil](PLAN-TABLEAU-DE-BORD-ACCUEIL.md) (30/11/2026). L'accueil
> et les widgets comparent désormais des périodes calendaires « à date » ; il reste à corriger la source commune,
> `CommonStatService.buildPeriode`, et les écrans de rapports qui calculent leurs propres fenêtres.

## 1. Constat

### 1.1 `CommonStatService.buildPeriode`

```java
return switch (venteRecordParam.getDashboardPeriode()) {   // défaut : daily
    case daily -> Pair.of(fromDate ?? today, toDate ?? today);
    case weekly -> Pair.of(now.minusWeeks(1), now);       // now = fromDate ?? today
    case monthly -> Pair.of(now.minusMonths(1), now);
    case halfyearly -> Pair.of(now.minusMonths(6), now);
    case yearly -> Pair.of(now.minusYears(1), now);
};
```

Défauts des modes autres que `daily` :

| Défaut | Effet |
|---|---|
| Bornes incluses (`between`) | « Semaine » = **8 jours**, « Mois » = 29 à 32 jours, « Année » = 366 ou 367 jours |
| Fenêtres glissantes présentées comme calendaires | « Mois » le 5 décembre couvre du 5 novembre au 5 décembre, pas décembre |
| `fromDate` sert de **fin** de fenêtre, `toDate` est ignoré | Sémantique trompeuse : reculer `fromDate` d'une période donnait la fenêtre précédente, qui chevauchait la courante d'un jour (voir la phase 0 de l'accueil) |

### 1.2 Qui l'appelle

Seule l'interface `CommonStatService` porte cette logique. Les autres méthodes `buildPeriode` du code sont des
homonymes sans rapport : titres de rapports PDF (`CommonReportService`), `FinancialTransactionServiceImpl`,
`ReglementDataServiceImpl`, la planification de facturation.

| Service | Points d'accès | Appelants connus |
|---|---|---|
| `SaleStatServiceImpl` (CA, ventilations par type, mode de règlement, par période) | `GET /api/dashboard/ca`, `/ca-by-type-vente`, `/ca-by-mode-paiment`, `/ca-by-periode` | accueil, widgets |
| `AchatStatServiceImpl.getAchatPeriode` | `GET /api/dashboard/ca-achats` | accueil, widgets achats |
| `ProductStatServiceImpl` (top produits, 20/80) | `GET /api/produits/stat/ca`, `/vingt-quantre-vingt` | accueil |
| `TiersPayantServiceImpl.fetchAchatTiersPayant` | `GET /api/tiers-payants/achats-summary` | accueil |

**Depuis la phase 1, plus aucun client connu n'envoie autre chose que `daily`** : l'accueil envoie des dates
explicites, les widgets passent par `Period.toVenteParam()` (daily), aucun écran ni service Java ne pose
`dashboardPeriode`, et ni `sales-android` ni `src-tauri` ne l'emploient. Les branches glissantes sont donc du code
mort, mais **toujours exposées** par cinq points d'accès publics.

### 1.3 Mêmes défauts dans les écrans de rapports

| Écran | Préréglage | Fenêtre réelle | Correct ? |
|---|---|---|---|
| `entities/reports/dashboard-ca` (`getDateRange`) | « 7 derniers jours » | aujourd'hui − 7 → aujourd'hui = **8 jours** | non |
| idem | « 30 derniers jours » | aujourd'hui − 30 → aujourd'hui = **31 jours** | non |
| idem | « Cette année » | 1er janvier → aujourd'hui | oui |
| `features/dashboard/models/period.ts` (`resolvePeriod`) | 7 / 30 derniers jours, mois, année | `shift(-6)`, `shift(-29)`, calendaire | oui — c'est la référence |
| `features/pilotage/ui/barre-periode` | mois / année précédents | calendaires | oui |

Ailleurs, des **défauts de six mois** sont voulus et ne sont pas des comparaisons : avoirs (liste, PDF, Excel),
analyse de panier. Ils ne sont pas concernés ici, mais leur libellé doit dire « 6 derniers mois ».

### 1.4 Constaté en passant

- `ProductStatServiceImpl.buildSalesLineSpecification` : quand `produitId` est renseigné, la spécification
  réapplique le **filtre de période** au lieu de filtrer sur le produit. Le filtre produit est donc sans effet.
- Widgets d'achats (`StockAchatsWidgets` ligne ~332, `CompositeWidgets` ligne ~128) : comparent encore à
  `period.previous()`, pas à `period.reference(...)` comme les widgets de vente depuis la phase 1.
- La règle de période calendaire existe maintenant en **trois exemplaires** : `WidgetPeriods.Period.reference`
  (Java), `home-base/periode-accueil.ts` et `features/dashboard/models/period.ts` (TypeScript).

## 2. Décision

**Recommandé : `buildPeriode` ne fait plus que respecter les dates reçues.**

- `fromDate` / `toDate` sont la seule source de vérité ; absentes, la journée en cours.
- `dashboardPeriode` est déprécié. Pendant une version, une valeur autre que `daily` est encore acceptée mais
  **convertie en période calendaire à date**, comme sur l'accueil et au pilotage : semaine depuis le lundi, mois
  depuis le 1er, semestre depuis le 1er janvier ou le 1er juillet, année depuis le 1er janvier. Un avertissement
  est journalisé pour repérer un client oublié.
- La version suivante retire l'énumération des paramètres (`VenteRecordParamDTO`, `VenteRecordParam`,
  `AchatRecordParam`, `CaPeriodeFilter` côté front).

Écarté : corriger seulement le « + 1 jour » des fenêtres glissantes. Les libellés « Semaine », « Mois » resteraient
faux pour un pharmacien, qui les lit comme calendaires, et les écarts avec le pilotage demeureraient.

## 3. Plan

### Phase 1 — Filet de sécurité

| # | Tâche | Taille |
|---|---|---|
| 1.1 | Test unitaire de `CommonStatService.buildPeriode` qui fige le comportement actuel des cinq modes, pour rendre le changement visible dans la revue | S |
| 1.2 | Journaliser en `WARN` tout appel reçu avec un `dashboardPeriode` autre que `daily` (point d'accès et valeur) | S |

### Phase 2 — Une seule règle de période

| # | Tâche | Taille |
|---|---|---|
| 2.1 | Extraire une classe partagée `PeriodeCalendaire` (Java, module `pharmaSmart-app`) : bornes d'une période à date, période de référence, heure limite de la journée en cours, libellé daté. `WidgetPeriods.Period.reference` la délègue | M |
| 2.2 | `buildPeriode` : `daily` inchangé ; les autres modes passent par `PeriodeCalendaire` (calendaire à date), avec le `WARN` de 1.2 ; `@Deprecated` sur `dashboardPeriode` | S |
| 2.3 | Front : un seul module de périodes. `features/dashboard/models/period.ts` reçoit les fonctions de `home-base/periode-accueil.ts` (bornes, référence, libellé) ; l'accueil l'importe | M |

### Phase 3 — Écrans de rapports

| # | Tâche | Taille |
|---|---|---|
| 3.1 | `dashboard-ca` : remplacer `getDateRange` par `resolvePeriod` (7 jours = J−6 → J, 30 jours = J−29 → J). Ajouter « Ce mois » et « Hier » comme ailleurs | S |
| 3.2 | Passer en revue les autres écrans de `entities/reports` et `features` qui calculent leurs dates eux-mêmes (`new Date()` + `setDate`, `dayjs().subtract`) ; chaque préréglage s'appuie sur `resolvePeriod` | M |
| 3.3 | Libellés « 6 derniers mois » sur les défauts des avoirs et de l'analyse de panier | S |

### Phase 4 — Comparaisons restantes et corrections annexes

| # | Tâche | Taille |
|---|---|---|
| 4.1 | Widgets d'achats : `period.reference(...)` au lieu de `previous()`, avec libellé daté. Les commandes n'ont pas de sens à l'heure près : la référence se limite aux dates | S |
| 4.2 | `ProductStatServiceImpl` : filtrer réellement sur `produitId` (§ 1.4), avec un test | S |

### Phase 5 — Retrait (version suivante)

| # | Tâche | Taille |
|---|---|---|
| 5.1 | Si aucun `WARN` n'a été relevé chez les clients pilotes : retirer `dashboardPeriode`, `DashboardPeriode` et `CaPeriodeFilter`, et les branches de `buildPeriode` | S |

## État d'avancement — 2/12/2026

Les cinq phases sont faites. La phase 5 a été avancée le jour même, sans observation chez les clients pilotes :
aucun client du dépôt (écran web, `sales-android`, `src-tauri`) n'envoyait plus `dashboardPeriode`, et un client
externe qui l'enverrait encore le voit ignoré (Spring ne lie pas un paramètre inconnu) — il obtient la période de ses
dates au lieu d'une erreur.

- **1.1 / 1.2** — `PeriodeCalendaireTest` couvre `buildPeriode` (dates respectées, journée en cours par défaut, modes
  dépréciés) ; un mode autre que `daily` est journalisé en WARN avec le point d'accès (`PeriodesDepreciees`). Le test
  fige le **nouveau** comportement, pas l'ancien : l'ancien est décrit au § 1.1.
- **2.1** — `service/stat/PeriodeCalendaire` (record `debut`/`fin`) : périodes à date (`aDate`), `precedente`,
  `reference(comparaison)`, `heureLimite`, `libelle`. `WidgetPeriods.Period.previous/reference` et `Reference.dates`
  la délèguent.
- **2.2** — `buildPeriode` : `daily` inchangé ; les autres modes deviennent la période calendaire à date jusqu'à
  `fromDate` (ancienne sémantique : `fromDate` était la fin de la fenêtre). `DashboardPeriode` et le champ
  `dashboardPeriode` sont `@Deprecated(forRemoval = true)` ; côté front, `@deprecated` sur les deux modèles.
- **2.3** — `home-base/periode-accueil.ts` supprimé : `formaterBornes`, `calculerReference` (avec le choix de
  comparaison) et `derniersJours` sont dans `features/dashboard/models/period.ts`. L'accueil travaille en
  `PeriodPreset` et n'envoie plus `dashboardPeriode`.
- **3.1** — `dashboard-ca` : bornes par `resolvePeriod` (7 jours = J−6 → J) ; « Hier » et « Ce mois-ci » ajoutés.
- **3.2** — revue : seuls les raccourcis de la fiche produit (`features/products/ui/period-date-filter.ts`) étaient
  faux — « Hier » couvrait hier **et** aujourd'hui, « 7 j » 8 jours, « 3 mois » 91, « 1 an » 366. Ils passent par la
  règle commune. Le classement mensuel (`top-products`) et la barre du pilotage étaient justes. Les listes de
  facturation, avoirs et différés démarrent « il y a un mois » : un filtre par défaut modifiable, pas un préréglage
  nommé — laissé tel quel.
- **3.3** — les défauts de six mois (avoirs : liste, PDF, Excel ; recommandations du panier) sont commentés comme
  voulus. Aucun écran n'affiche ces défauts : la liste des avoirs envoie toujours ses dates, le PDF les imprime
  (« du … au … »), les recommandations ne sont appelées par aucun écran.
- **4.1** — fait avec l'alignement de la comparaison du tableau de bord : `achats-periode` et `synthese-achats`
  comparent à `reference(...)`, en journées entières, avec un libellé daté.
- **4.2** — `ProductStatServiceImpl` filtre sur `filterByProduitId` ; `ProductStatServiceImplFiltreProduitTest`.
- **5.1** — retirés : `DashboardPeriode`, le champ `dashboardPeriode` de `VenteRecordParamDTO`, la conversion
  journalisée (`PeriodesDepreciees`) et, côté écran, `CaPeriodeFilter` et le champ des deux modèles de paramètres.
  `buildPeriode` ne lit plus que `fromDate` / `toDate`. `PeriodeCalendaire.aDate`, qui ne servait qu'à la conversion,
  est retiré avec elle. Les points 1.1 et 1.2 (avertissement) n'ont donc plus d'objet.

## 4. Critères de fin

- Une période donnée (« Semaine », « 7 derniers jours », « Mois ») couvre **le même nombre de jours** sur l'accueil,
  les widgets, le pilotage et les rapports, et la fenêtre de comparaison ne chevauche jamais la courante.
- La règle de période existe une fois en Java et une fois en TypeScript, chacune testée.
- Aucun point d'accès ne recalcule une fenêtre à partir d'une énumération.
