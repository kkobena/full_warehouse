# Plan — Tableaux de bord d'accueil par profil

> État au 30/11/2026. Analyse du code existant et plan d'implémentation par phases.
> Aucune requête directe en base n'a été faite : le constat repose sur le code et les migrations.

## 1. Comment l'accueil est choisi

`home.component.html` affiche le composant donné par le layout résolu côté serveur
(`GET /api/dashboard-layouts/resolved`, `DashboardResolverService`), dans cet ordre :

1. le layout personnel de l'utilisateur marqué par défaut ;
2. le layout par défaut de son rôle (`dashboard_layout_authority`) ;
3. sinon `DefaultDashboard` (« aucun tableau de bord configuré »).

Seed de `V1.4.9__dashboard_layout_authority.sql` :

| Rôle | Layout | `component_key` | Écran |
|---|---|---|---|
| `ROLE_ADMIN`, `ROLE_PHARMACIEN` | `home-base` | `PHARMACIEN` | `HomeBaseComponent` (codé en dur) |
| `ROLE_CAISSIER` | `caissier-dashboard` | `CAISSIER` | `CaissierDashboardComponent` |
| `ROLE_RESPONSABLE_COMMANDE` | `/commande` | `COMMANDE` | `CommandeHomeComponent` (l'écran des commandes) |
| `ROLE_VENDEUR` | `/sales-home/prevente` | `ROUTE` | redirection vers la prévente |
| layout créé par l'utilisateur | — | `CUSTOM` | `DashboardViewComponent` (grille de widgets) |

Trois briques coexistent donc, sans se parler :

- **`home-base`** : écran figé, 16 appels HTTP, rafraîchi toutes les 2 min.
- **Les widgets** (`features/dashboard`, `service/dashboard/widget/**`) : 40 tuiles, droit et
  licence par tuile (`nav_item widget.<clé>`), modèles « Pilotage officine », « Ma caisse »,
  « Stock et achats ». Utilisées seulement si l'utilisateur compose lui-même un layout.
- **Le Pilotage** (`/pilotage`, 8 onglets) : l'analyse approfondie, avec comparaison N-1 « à date »,
  jours ouvrés, fréquentation par heure, objectifs, remises, démarque. Il accepte les liens profonds
  `?onglet=…&periode=…&du=…&au=…&comparaison=…`.

**Constat principal :** le pharmacien reçoit par défaut l'écran le moins riche des trois. Plusieurs
manques relevés dans `home-base` sont déjà résolus par un widget ou par un onglet du Pilotage :
panier moyen, CA vs N-1, courbe du CA, stock dormant, péremptions valorisées, « À faire
aujourd'hui », commandes en cours, livraisons du jour.

## 2. Analyse par profil

### 2.1 Pharmacien / administrateur — `home-base`

**Ce qui répond aux usages :** badges d'alerte cliquables, CA net et marge sur la même période,
séparation comptant / tiers payant / dépôt (dépôt hors CA), encours créances TP (> 90 j, taux de
recouvrement) et différés, stock valorisé daté, infobulles qui définissent chaque indicateur.

**Écarts avec les usages courants d'un titulaire :**

| Besoin | Situation dans `home-base` | Déjà disponible ailleurs |
|---|---|---|
| « Où en suis-je par rapport à d'habitude ? » | % vs période précédente, comparaison faussée (voir 3.1) | widget `ca-vs-n1`, Pilotage « Tableau de bord » |
| Tendance | aucune courbe | widget `ca-evolution`, Pilotage |
| Panier moyen, fréquentation | nombre de ventes seulement | widget `panier-moyen`, Pilotage « Clients & équipe » (carte de chaleur heure × jour) |
| Caisses de l'officine (ouvertes, écarts) | absent | **nulle part pour toutes les caisses** (`ma-caisse` = la sienne) |
| Stock dormant | absent | widget `stock-dormant`, `rotation-stock`, `analyse-abc` |
| Péremptions à échéance | un badge mêlant périmés et proches | widget `peremptions` (6 mois), `peremptions-valorisees` |
| Commandes / livraisons | absent | widgets `commandes-en-cours`, `livraisons-du-jour` |
| Actions du jour | badges | widget `a-faire` |
| Remises accordées | absent | Pilotage « Rentabilité & remises », `/journal-remises` |
| Objectif du mois | absent | Pilotage « Objectifs » |

**Ce qui prend trop de place :** quatre classements de produits (valeur, quantité, Pareto
quantité, Pareto montant), un Pareto sur « Auj. » qui n'a pas de sens, un score fournisseur à
12 mois qu'on consulte une fois par mois.

### 2.2 Caissier — `caissier-dashboard`

Bonne couverture : état de la caisse, fond et espèces théoriques, encaissements par mode, différés
à relancer avec urgence, ventes récentes, actions (nouvelle vente, mouvement de caisse, ticket Z,
ouvrir / fermer). Points mineurs :

- pas de rafraîchissement automatique (bouton seulement) ;
- « voir la vente » ouvre le journal sans sélectionner la vente (`voirDetailVente`) ;
- les livraisons attendues ne concernent le caissier que dans les petites officines : à rendre
  masquable plutôt qu'à supprimer.

### 2.3 Responsable commande et vendeur

L'écran des commandes (onglet suggestions) et la redirection vers la prévente sont des choix
opérationnels justes. Pas de changement proposé, hormis la possibilité de leur attribuer le modèle
de widgets « Stock et achats ».

## 3. Défauts relevés dans `home-base`

### 3.1 Comparaison du CA faussée sur « Auj. »

`caEvolutionPct` (`home-base.component.ts:234`) compare la journée **en cours** à la journée
**entière** d'hier : en matinée, la baisse affichée est presque toujours de 60 à 80 %. L'officine
étant fermée le lundi, le mardi se compare à zéro (flèche masquée) et le mercredi à un mardi.
Le widget `ca-net` a le même défaut (`WidgetPeriods.Period.previous()`, `VentesWidgets.java:47`).
Le Pilotage gère la comparaison « à date », mais au jour près, pas à l'heure près.

### 3.2 Périodes glissantes présentées comme calendaires

« Mois » = du même jour du mois dernier à aujourd'hui (`reculeDUnePeriode`), « Semaine » = 7 jours
glissants. Un pharmacien lit « Mois » comme « mois en cours ». Le Pilotage, lui, raisonne en mois
civil : le même libellé donne deux chiffres différents selon l'écran.

### 3.3 Liens d'alerte cassés

- **Modif. Prix** → `/produit` (`home-base.component.ts:424`) : **cette route n'existe pas**
  (seule `/produits` existe).
- **Ruptures** → `/produits?rupture=true` : le module `features/products` ne lit aucun paramètre
  d'URL, on arrive sur le catalogue complet sans filtre.

### 3.4 Raccourcis vers les rapports (`dashboard-periode-selector`)

```
CA avancé → /reports/sales      Marges & Résultat → /reports/finance
Facturation → /facturation      Différés → /differes
```

- **Pas de contrôle de droit** : ces routes sont protégées par `abilitySubject`
  (`rapport-ventes`, `rapport-finance`, `factures`…), mais le lien s'affiche toujours. Un
  utilisateur sans le droit clique et se fait refuser.
- **La période n'est pas transmise** : on choisit « Semestre » sur l'accueil, on clique « CA
  avancé » et on retombe sur la période par défaut du rapport. Aucun de ces écrans
  (`/reports/*`, `/facturation`, `/differes`) ne lit de paramètre d'URL ; seul `/pilotage` le fait.
- **Il manque les destinations les plus utiles** : le Pilotage (qui est l'analyse approfondie),
  `/reports/stock`, `/reports/partners`, `/journal-remises`, `/gestion-peremption`.
- Les liens sont regroupés loin des chiffres qu'ils détaillent : l'usage attendu est « je vois un
  chiffre, je clique dessus pour comprendre ».

### 3.5 Autres

- `marge12Mois` est chargé toutes les 2 min mais n'est affiché nulle part (`home-base.component.ts:299`).
- Un seul `forkJoin` de 16 requêtes : une erreur et rien ne s'affiche, sans message (`:338`).
  Les synthèses 12 mois (stock, fournisseurs, créances) sont rechargées toutes les 2 min alors
  qu'elles ne bougent pas dans la journée.
- Unités mélangées : meilleures ventes en `montantHt`, tiers payant en `montantTtc`, colonnes
  toutes intitulées « Montant ».
- Pareto : le pied de colonne additionne les pourcentages (`computeAmountrow20x80`), ce qui n'a
  de sens que si `pourcentage` est une part individuelle — à vérifier.

## 4. Décision structurante

Deux voies pour le profil pharmacien :

- **A. Améliorer `home-base` en place.** Rapide, mais on maintient en double ce que les widgets
  savent déjà faire (et leurs tests serveur), sans droits par tuile ni personnalisation.
- **B. Faire de la grille de widgets l'accueil par défaut du pharmacien** (layout système
  `CUSTOM` créé par migration et rattaché à `ROLE_PHARMACIEN` / `ROLE_ADMIN`), `home-base` restant
  disponible pendant la transition puis retiré.

**Recommandation : B, en passant par les phases 0 à 2 qui valent dans les deux cas.** Les widgets
apportent déjà le contenu manquant, le contrôle de droit et de licence par tuile, la
personnalisation par l'utilisateur et un rafraîchissement par tuile. Il leur manque deux choses
que `home-base` a : le bandeau d'alertes en tête et les liens vers les rapports (phase 3).

## 5. Plan d'implémentation

Tailles : **S** < ½ j · **M** ½–2 j · **L** > 2 j.

### Phase 0 — Correctifs immédiats (front, `home-base`)

> **Faite le 30/11/2026**, sauf 0.7 partiellement : seules les meilleures ventes sont étiquetées
> « Montant HT » (champ `montantHt`). L'unité des montants fournisseurs et Pareto n'a pas été
> vérifiée. Choix retenus : « Modif. Prix » reste une pastille non cliquable (aucun écran ne liste
> le journal) ; « Ruptures » ouvre `/reports/stock?alerte=RUPTURE`, rapport filtré à l'ouverture.

| # | Tâche | Fichiers | Taille |
|---|---|---|---|
| 0.1 | Modif. Prix : pointer vers un écran existant qui liste les modifications de prix (journal `logs`, type `MODIFICATION_PRIX_PRODUCT_A_LA_VENTE`, cf. `DashboardAlertService`), sinon rendre le badge non cliquable | `home-base.component.ts:423` | S |
| 0.2 | Ruptures : lire `rupture=true` dans `features/products` (filtre initial) ou rediriger vers `/reports/stock` | `features/products/**` | S–M |
| 0.3 | Masquer chaque raccourci et chaque badge si `AbilityService.can('display', sujet)` est faux | `home-base.component.html:61-78` | S |
| 0.4 | Retirer `marge12Mois` du `forkJoin` | `home-base.component.ts:299` | S |
| 0.5 | `catchError` par source : une requête en échec n'empêche plus les autres ; message discret | `home-base.component.ts:310` | S |
| 0.6 | Séparer les rafraîchissements : période (2 min) / synthèses stables (stock, créances, fournisseurs : 15 min) | `home-base.component.ts:246` | S |
| 0.7 | Libellés « Montant HT » / « Montant TTC » explicites | `home-base.component.html` | S |

### Phase 1 — Comparaisons justes (serveur + front) — **faite le 30/11/2026**

| # | Tâche | État |
|---|---|---|
| 1.1 | « Auj. » se compare au **même jour de la semaine précédente, jusqu'à la même heure**. Migration `V2.1.84__ca_borne_horaire.sql` : `sales_summary_json` reçoit une borne facultative sur `sales.created_at` (la colonne de la fréquentation horaire du pilotage) ; `VenteRecordParamDTO.heureMax` borne le dernier jour de la période ; `SalesRepository.fetchSalesSummaryJusqua` | **fait** |
| 1.2 | Widgets : `WidgetPeriods.Period.reference(maintenant)` remplace `previous()` pour `ca-net`, `marge-brute`, `panier-moyen`, `ventes-annulees`, `synthese-activite` ; `ca-vs-n1` borné à la même heure sur la journée en cours. Un jour → même jour S-1 ; un mois commencé le 1er → mois précédent à date ; une année au 1er janvier → N-1 aux mêmes dates ; sinon même durée juste avant. Tests `WidgetPeriodsTest` | **fait** |
| 1.3 | Référence sans vente (officine fermée) : « aucune vente le lun. 23 nov. » au lieu d'une flèche absente ; côté widgets, `previousValue` nul et le libellé le dit | **fait** |
| 1.4 | Référence datée sous le pourcentage (« vs mar. 24 nov. à 10 h 05 ») : `previousLabel` des widgets, `libelleReference` de l'accueil | **fait** |
| 1.5 | Accueil : Auj. / **Hier** / Semaine (depuis lundi) / Mois (depuis le 1er) / Année (depuis le 1er janvier), toutes « à date » (`home-base/periode-accueil.ts`, testé). Le semestre glissant est retiré. Toutes les sources reçoivent des dates explicites en mode `daily` : la fenêtre `weekly` de 8 jours et le chevauchement d'un jour avec la fenêtre précédente disparaissent de l'accueil | **fait** |

Reste ouvert : `CommonStatService.buildPeriode` garde ses fenêtres glissantes (`weekly` = 8 jours), et certains
rapports calculent les leurs — traité dans [PLAN-PERIODES-STATISTIQUES.md](PLAN-PERIODES-STATISTIQUES.md). Le libellé de période de la grille de
widgets (barre de contexte, B6) n'offre pas encore le choix de la référence.

### Phase 2 — Contenu orienté usages — **faite le 30/11/2026**

| # | Tâche | État |
|---|---|---|
| 2.1 | Panier moyen en sous-ligne de « CA net » (CA net ÷ nombre de ventes) | **fait** |
| 2.2 | « Meilleures ventes » : une seule carte, triée en valeur ou en quantité (sélecteur), totaux et graphique suivant le tri | **fait** |
| 2.3 | Pareto retiré de l'accueil ; lien « Analyser tous les produits (Pareto) » vers `/pilotage?onglet=analyser&axe=PRODUIT`, sur la période affichée (`PERSONNALISEE`, `du`, `au`), si l'utilisateur a droit à l'onglet | **fait** |
| 2.4 | « Achats par fournisseur » : classement et montant seulement ; score, délai et qualité 12 mois sortis vers `/reports/partners` (lien en pied de carte, selon le droit `rapport-partners`). L'accueil ne charge plus `supplier-performance/summary` | **fait** |
| 2.5 | Péremptions scindées : le serveur renvoie `perimeCount` (produits dont le lot le plus proche est déjà périmé, `MvStockAlertRepository.countByAlertTypeAndExpiryDateBefore`) ; alertes « Périmés en stock » (critique) et « Péremptions proches » (à traiter, moins de 3 mois — le seuil de `mv_stock_alert`, pas 6). `peremptionCount` garde le total pour les badges de menu | **fait** |
| 2.6 | Carte « À faire aujourd'hui » : le widget `a-faire` posé dans l'accueil (`app-data-widget`, `DashboardContext` fourni par l'accueil et rafraîchi avec lui) | **fait** |
| 2.7 | Carte « Stock dormant » : le widget `stock-dormant` (10 lignes, valeur immobilisée) | **fait** |
| 2.8 | « Caisses du jour » : widget `caisses-du-jour` (`CaisseWidgets`) — caisses ouvertes quel que soit leur jour d'ouverture, puis celles ouvertes aujourd'hui et fermées ; état, espèces, attendu, écart au billetage. Cloisonnement par magasin du service de supervision. `nav_item` par `V2.1.85__widget_caisses_du_jour.sql` (ADMIN, PHARMACIEN) ; ajouté au modèle de grille « Pilotage officine » | **fait** |
| 2.9 | Caissier : rafraîchissement toutes les 5 min ; « voir » une vente ouvre le journal des ventes filtré sur son numéro (`/sales-home/gestion?recherche=`, onglet journal forcé, journée entière) | **fait** |

Les cartes 2.6 à 2.8 n'apparaissent que si le widget est autorisé au profil **et** compris dans la licence
(`/api/dashboard-widgets/allowed`). Un profil sans droit sur `a-faire` ou `stock-dormant` ne voit donc pas ces cartes
tant que les rôles ne sont pas ajustés dans l'écran d'attribution des menus.

### Centre d'alertes (remplace 2.5 pour l'affichage, et B5)

**Constat.** Les alertes s'affichaient à deux endroits — pastilles de l'accueil et badges du menu
(`navigation.service.ts`, `applyNavBadges`) — toutes avec le même poids, et en pulsation sans fin.
Une pastille « Ajustements », simple traçabilité, avait la forme d'une « Rupture ».

**Principes retenus** (Carbon, Atlassian, Material ; NN/g ; WCAG 2.2.2 et 1.4.1) :

- un **centre d'alertes** accessible de partout : cloche + compteur → panneau latéral ;
- l'**accueil** garde un résumé visible de ce qui demande une action : un tableau de bord ne cache
  pas l'information critique derrière un clic ;
- les **badges du menu** servent à se repérer : ils restent, sans animation ;
- une **seule pulsation** quand le nombre de sujets augmente, jamais en boucle ;
- la gravité se dit par l'icône et le mot, pas par la seule couleur.

**Trois gravités**, source unique `shared/alertes/alertes-officine.model.ts` :

| Gravité | Alertes | Comptée par la cloche |
|---|---|---|
| Critique | ruptures, péremptions | oui |
| À traiter | à commander, factures tiers payant échues, factures fournisseurs échues | oui |
| Activité (24 h) | ajustements, prix modifiés en caisse, entrées en stock | non |

La cloche compte des **sujets** (au plus 5), pas des produits : 14 ruptures + 31 péremptions ne
font pas un « 45 » lisible. Une alerte n'est montrée qu'à qui peut ouvrir son écran.

| # | Tâche | État |
|---|---|---|
| A1 | Classification partagée et `AlertesOfficineService` (droits, gravité max, libellé accessible, pulsation unique, annonce `aria-live`) + tests | **fait** |
| A2 | Panneau `app-panneau-alertes`, monté une fois dans `main.component` : groupes par gravité, lien « traiter » vers l'écran filtré, activité repliée, « Rien d'urgent » | **fait** |
| A3 | Cloche dans la barre de navigation ; entrée « Alertes » en tête de la barre latérale (pastille quand elle est repliée) | **fait** |
| A4 | Badges du menu sans pulsation infinie | **fait** |
| A5 | Accueil : pastilles limitées à critique + à traiter, « Rien d'urgent », bouton « Tout voir » qui ouvre le panneau | **fait** |
| A6 | `/facturation?onglet=…` ouvre l'onglet demandé (factures, comptes fournisseurs) | **fait** |
| A7 | Serveur : séparer périmés (critique) et proches de la péremption (à traiter) — fait avec 2.5. Reste : phrase de contexte (valeur immobilisée, part en classe A) | **en partie** |
| A8 | Bouton « Vérifier maintenant » dans le panneau — à faire seulement après avoir réduit le cache serveur `dashboardAlertCounts`, sinon il promet une fraîcheur qu'il ne donne pas | à faire |
| A9 | Badges du menu : aligner `/commande` (aujourd'hui `max(ruptures, urgents)`) sur la même classification | à faire |
| A10 | Option B : widget `bandeau-alertes` branché sur le même service | **fait** (4.1) |

### Phase 3 — Liens contextuels vers les rapports — **faite le 30/11/2026** (3.3 en partie)

Principe : **chaque chiffre mène à l'écran qui l'explique, sur la même période**. Le bandeau
de raccourcis est remplacé par un lien « Détail » dans l'en-tête de chaque carte ou tuile,
masqué si l'utilisateur n'a pas le droit.

| Carte / tuile | Destination | Droit |
|---|---|---|
| CA net, évolution | `/pilotage?onglet=tableau-de-bord` | `pilotage.tableau-de-bord` |
| Marge brute | `/pilotage?onglet=rentabilite-remises` | `pilotage.rentabilite-remises` |
| Ventes comptant / tiers payant / dépôt | `/reports/sales` | `rapport-ventes` |
| Modes de règlement | `/pilotage?onglet=tresorerie-tiers-payant` | `pilotage.tresorerie-tiers-payant` |
| Ventes par tiers payant, créances TP | `/facturation` | `factures` |
| Différés clients | `/differes` | droit de la route |
| Achats, fournisseurs | `/pilotage?onglet=achats-stock`, puis `/reports/partners` | `pilotage.achats-stock` / `rapport-partners` |
| Stock valorisé, dormant | `/reports/stock` | `rapport-stock` |
| Meilleures ventes, Pareto | `/pilotage?onglet=analyser` (axe produit) | `pilotage.analyser` |
| Panier moyen, fréquentation | `/pilotage?onglet=clients-equipe` | `pilotage.clients-equipe` |
| Remises | `/journal-remises` | `journal-remises` |
| Péremptions | `/gestion-peremption` | `peremptions` |

| # | Tâche | État |
|---|---|---|
| 3.1 | `shared/lien-detail/cibles-detail.ts` : table `CIBLES_DETAIL` (route, onglet, droits, libellé, lecture de la période) et `construireLienDetail(cible, periode)`. Pilotage : `periode=PERSONNALISEE&du&au` ; rapport des ventes : `du&au` ; encours et photographies du jour : sans période | **fait** |
| 3.2 | `app-lien-detail` : « Détail » + icône (icône seule dans le bandeau de chiffres), infobulle, masqué sans les droits (ADMIN passe, comme ailleurs sur l'accueil). Posé sur les 9 chiffres du bandeau et les cartes ; le bandeau de raccourcis et le pied « Pareto » sont retirés | **fait** |
| 3.3 | `?onglet=` lu par `/reports/sales`, `/reports/stock`, `/reports/partners` et `/mvt-caisse` (`lireOngletDemande`, onglet ignoré s'il n'est pas autorisé) ; `?du=&au=` lu par le tableau de bord CA, ouvert en période personnalisée. Reste : `/reports/finance` et les autres rapports de ventes, qui ne lisent pas encore `du`/`au` | **en partie** |
| 3.4 | `/facturation` lisait déjà `?onglet=`. Les cibles de l'accueil vers la facturation et les différés sont des encours, sans période : pas de filtre initial nécessaire pour l'instant | **sans objet** |
| 3.5 | `WidgetDefinition.detail` (table `DETAILS` de `widget-registry.ts`, mêmes cibles que l'accueil) ; lien dans l'en-tête de `widget-tile`, avec la période propre de la tuile, sinon celle du tableau de bord | **fait** |

Destinations retenues, quand elles diffèrent du tableau ci-dessus : « Ventes par tiers payant » → onglet *Édition* de
la facturation ; « Créances TP » → onglet *Factures* ; « Caisses du jour » → `/mvt-caisse?onglet=gestion-caisse` ;
« Stock dormant » → Pilotage *Achats & stock* sans période (le rapport stock n'a pas d'onglet dormants) ; la qualité
fournisseurs → `/reports/partners?onglet=supplier-performance`.

### Phase 4 — Convergence vers les widgets — **faite le 30/11/2026, sans retrait de `home-base`**

Décision : les deux accueils coexistent. L'accueil classique reste l'accueil par défaut des rôles ; chaque utilisateur
choisit le sien dans le sélecteur « Mon accueil » (en-tête de l'accueil classique, barre d'outils de la vue en tuiles).

| # | Tâche | État |
|---|---|---|
| 4.1 | Widget de mise en page `bandeau-alertes` (sans cadre, 12×1) : les pastilles de l'accueil classique, même service (`AlertesOfficineService`), « Tout voir » ouvre le panneau ; non cliquables dans l'éditeur | **fait** |
| 4.2 | Modèle `pharmacien` enrichi : bandeau, `ca-vs-n1`, `a-faire`, `caisses-du-jour`, `commandes-en-cours`, `peremptions`, `stock-dormant` (et `alertes-officine` remplacé par le bandeau) ; modèle `stock` avec bandeau | **fait** |
| 4.3 | `V2.1.86__accueil_au_choix.sql` : tableaux de bord système `CUSTOM` « Pilotage officine » (ADMIN, PHARMACIEN) et « Stock et achats » (ADMIN, PHARMACIEN, RESPONSABLE_COMMANDE), **proposés, pas imposés** (`is_default = FALSE`). Un administrateur peut toujours en faire l'accueil d'un rôle (« Attribuer à un rôle ») | **fait** |
| 4.4 | Modèle « Stock et achats » pour `ROLE_RESPONSABLE_COMMANDE` : livré avec 4.3 | **fait** |
| 4.5 | Périodes « Cette semaine » (`THIS_WEEK`, du lundi à aujourd'hui) et « Ce trimestre » (`THIS_QUARTER`) ; côté serveur, une semaine commencée le lundi se compare aux mêmes jours de la semaine précédente, un trimestre au trimestre précédent à la même portion (`WidgetPeriods.reference`) | **fait** |
| 4.6 | Retrait de `home-base` | **abandonné** : les deux accueils restent au choix |

**Choix de l'accueil** (`GET /api/dashboard-layouts/accueils`, `PUT /api/dashboard-layouts/accueils/{id}`) :

- la liste réunit les tableaux de bord système proposés aux rôles de l'utilisateur (hors redirections) et ses tableaux
  de bord personnels ; l'accueil classique s'appelle « Accueil classique » ;
- choisir l'accueil de son rôle retire le choix personnel ; choisir un autre modèle système en crée une **copie
  personnelle** (colonne `modele_id`), reprise — avec ses retouches — aux choix suivants ; un modèle copié n'est plus
  proposé qu'au travers de sa copie ;
- le choix est enregistré côté serveur : il suit l'utilisateur d'un poste à l'autre.
- « Revenir au modèle » (vue en tuiles, sur une copie de modèle) remet la copie dans l'état du modèle système, après
  confirmation (`PUT /api/dashboard-layouts/{id}/revenir-au-modele`) ; elle reste l'accueil de l'utilisateur.

### Option B — axes d'amélioration de la grille de widgets

Ce qu'il faut apporter à `features/dashboard` pour qu'elle remplace `home-base` sans régression.
Les constats viennent de `dashboard-view`, `widget-tile`, `data-widget`, `dashboard-grid`,
`context-bar` et des fournisseurs serveur.

**Fonctionnel**

| # | Axe | Constat | Proposition | Taille |
|---|---|---|---|---|
| B1 ✅ | Personnaliser l'accueil attribué | `canEdit` exige d'être propriétaire : sur un layout système, le bouton « Personnaliser » n'apparaît pas | « Personnaliser » sur un layout système = `clone` (l'API existe) en layout personnel par défaut, puis ouvrir l'éditeur ; « Revenir au modèle de l'officine » pour supprimer la copie | M |
| B2 ✅ | Tuiles refusées sur un layout imposé | En lecture, une tuile non autorisée ou non souscrite affiche un cadenas : sur un accueil attribué à un rôle, c'est du bruit | Masquer ces tuiles en lecture (et tasser la grille) ; les garder visibles seulement dans l'éditeur | S |
| B3 ✅ | Aller au détail | Aucune tuile ne mène à un écran (seulement « Agrandir ») | `detailRoute` + traduction de la période (phase 3.5) ; lien dans l'en-tête de tuile | M |
| B4 ✅ | Agir depuis une ligne | Les tableaux (`a-faire`, `stock-dormant`, `peremptions`, `differes-a-relancer`, `suggestions-reappro`) sont en lecture seule | Lignes cliquables : produit → fiche produit, différé → client, suggestion → commande. Le serveur renvoie un identifiant et un type de cible par ligne | M |
| B5 ✅ | Bandeau d'alertes | `alertes-officine` est un tableau dans une tuile ; on perd les pastilles cliquables en tête | Widget `bandeau-alertes`, sans cadre, pleine largeur, pastilles cliquables avec contrôle de droit (même logique que la phase 0) | M |
| B6 ✅ | Comparaison | Une seule référence (`period.previous()`), fausse sur « Aujourd'hui » | Phase 1 côté serveur, puis choix de la référence dans la barre de contexte : période précédente / même jour semaine précédente / N-1 | M |
| B7 ✅ | Périodes | `PERIOD_OPTIONS` n'a ni « Cette semaine » ni « Semestre », que `home-base` proposait | Ajouter « Cette semaine », « Ce trimestre » ; aligner les libellés sur le Pilotage | S |
| B8 ✅ | Caisses de l'officine | `ma-caisse` ne montre que la caisse de l'utilisateur | Nouveau widget `caisses-du-jour` (phase 2.8) | L |
| B9 ✅ | Ventes dépôt | `ventes-par-type` les montre en part d'un tout, comme si elles faisaient partie du CA | Les exclure du graphe ou les afficher à part, avec la mention « hors CA » de `home-base` | S |
| B10 ✅ | Coût du rafraîchissement | Un appel HTTP par tuile, tous relancés à chaque tick | Un rythme par tuile selon sa nature (`usesPeriod: false` → 15 min) ; cache serveur court sur les synthèses | S–M |
| B11 | Accueil des autres profils | Le caissier garde son écran dédié | Ne pas le migrer : son écran porte des actions (ouvrir/fermer caisse, ticket Z, mouvement) qu'une grille de lecture ne remplace pas | — |

**Interface**

| # | Axe | Proposition | Taille |
|---|---|---|---|
| U1 ✅ | Hiérarchie | Première ligne réservée : bandeau d'alertes, puis 4 indicateurs maximum (CA, marge, panier, encaissé). Le modèle `pharmacien` en met 4, à garder ainsi | S |
| U2 ✅ | Densité | Une tuile `synthese-activite` (3×3) remplace 4 tuiles KPI quand l'écran est petit ; proposer deux modèles : « Écran large » et « Portable » | S |
| U3 ✅ | Écrans étroits | La grille GridStack n'a pas de point de rupture (`column: GRID_COLUMNS` fixe) : prévoir une colonne unique sous ~768 px, dans l'ordre de lecture | M |
| U4 ✅ | Lecture de l'évolution | Toujours afficher la référence datée (« vs mar. 24 nov. à 11 h ») ; flèche neutre quand l'officine était fermée | S |
| U5 ✅ | Couleur de l'évolution | `sensFavorable` existe : vérifier chaque tuile (annulations, créances, différés = baisse favorable) | S |
| U6 ✅ | Unités | Afficher la devise et HT/TTC dans l'en-tête de colonne et l'unité du KPI, partout | S |
| U7 ✅ | États | Vide « Rien à signaler » en vert pour les tuiles d'alerte (c'est une bonne nouvelle), neutre pour les tuiles d'activité | S |
| U8 ✅ | Fraîcheur | Heure de dernière mise à jour dans la barre de contexte ; tuile en échec signalée sans masquer les autres (déjà le cas par tuile) | S |
| U9 ✅ | Éditeur | Aperçu du modèle avant de l'appliquer ; ajouter une tuile au bon endroit (premier trou libre) plutôt qu'en bas | M |

**Faits le 30/11/2026** : B1 (« Personnaliser » sur un tableau de bord système = copie personnelle devenue l'accueil, puis éditeur), B2 (tuiles non autorisées masquées en lecture), B3 (phase 3.5), B5 (4.1), B7 (« Cette semaine », « Ce trimestre »), B8 (2.8). Puis le 30/11/2026 :

- **B4** — champ réservé `_lien` (`{cible, id, du?}`, `WidgetFormat.lien`) sur les lignes de `a-faire` (tâche produit →
  fiche produit, tâche facture → factures), `stock-dormant` et `suggestions-reappro` (fiche produit),
  `differes-a-relancer` (différés du client depuis la vente la plus ancienne : `/differes?client=&du=`, la requête
  renvoie désormais `customer_id`). Le front (`models/lien-ligne.ts`) rend la ligne cliquable — souris et clavier — si
  l'utilisateur peut ouvrir la cible ; jamais dans l'éditeur. `peremptions` reste un graphe, sans lignes. Une
  suggestion mène à la fiche produit plutôt qu'à une commande : il n'existe pas d'écran de commande pré-rempli.
- **B6** — « Comparer à » dans la barre de contexte : *Période comparable* (règle automatique), *Période précédente*,
  *Même période N-1*. Enregistré avec le tableau de bord (`context.comparaison`), transmis aux tuiles datées en
  paramètre `comparaison`, lu par `WidgetPeriods.comparaison` et `Period.reference(maintenant, comparaison)`.
  `ca-vs-n1` reste toujours en N-1.
- **B9** — `ventes-par-type` ne trace plus le dépôt ; son montant passe au pied, « Ventes dépôt (hors CA) ».
- **B10** — `rafraichissementLent` (stock, encours, fournisseurs : 16 tuiles) : le rafraîchissement automatique ne
  les recharge qu'au plus tous les quarts d'heure ; « Actualiser » recharge tout (`DashboardContext.tickManuel`).
  Cache serveur (1/12/2026) : les quatre synthèses (`synthese-activite`, `sante-stock`, `synthese-achats`,
  `bilan-finances`, déclarées par `WidgetDataProvider.enCache`) sont gardées 2 minutes dans `DashboardWidgetService`,
  par widget, période, magasin et paramètres (comparaison comprise). Les droits sont vérifiés avant la lecture du
  cache ; le login n'entre pas dans la clé, ces synthèses ne dépendent pas de l'utilisateur.

Partie interface, le 30/11/2026 :

- **U1** — déjà en place : le modèle « Pilotage officine » ouvre sur le bandeau d'alertes puis 4 indicateurs.
- **U2** — nouveau modèle « Pilotage compact » (portable) : `synthese-activite` remplace les 4 indicateurs. Modèle
  d'éditeur seulement (`dashboard-templates.ts`), pas de tableau de bord système en base.
- **U3** — `columnOpts` GridStack : une colonne sous 768 px (largeur de fenêtre), dans l'ordre de lecture (`list`).
  Les positions à une colonne ne sont jamais renvoyées au store, et la grille est figée en écran étroit, même dans
  l'éditeur : la disposition enregistrée reste celle à 12 colonnes.
- **U4** — sans évolution calculable (officine fermée), la tuile garde la référence datée (« aucune vente le … ») avec
  une flèche neutre.
- **U5** — la couleur suit enfin `sensFavorable` (elle l'ignorait). `achats-periode` et `synthese-achats` passent en
  `NEUTRE` : acheter davantage n'est ni bon ni mauvais en soi.
- **U6** — les colonnes de montant portent la devise dans l'en-tête. HT/TTC (1/12/2026) : les en-têtes de colonne
  le disent côté serveur (« Montant TTC », « Valeur achat TTC ») ; les indicateurs portent `base` dans le registre,
  affichée après la devise. Ventes en TTC (`netAmount`), panier moyen en HT (`montantHt`) — d'où « Panier HT » dans
  les métriques secondaires de `ca-net` et `synthese-activite`, qui le présentaient à côté d'un CA TTC. Stock et
  achats au prix d'achat, TTC dans ce modèle. Sans base : encaissements, encours, créances, `marge-12-mois` et la
  valeur de `analyse-abc` (source non vérifiée).
- **U7** — tuiles d'alerte (`alerte`) vides : « Rien à signaler » en vert, coche ; tuiles d'activité : neutre.
- **U8** — « Mis à jour à HH:mm » dans la barre de contexte (dernier chargement réussi d'une tuile).
- **U9** — aperçu miniature de chaque modèle dans l'éditeur ; une tuile ajoutée va au premier emplacement libre
  (`trouverPlaceLibre`), sinon sous la dernière.

**Ordre conseillé pour B** : B2, B5, B1 (sans eux, l'accueil imposé est moins bon que
`home-base`), puis B3/B6/B7, puis la migration 4.3 ; B4, B8 et U3 ensuite.

## 6. Ordre conseillé et critères de fin

1. **Phase 0** d'abord : corrige des liens cassés et des droits mal appliqués, sans débat.
2. **Phase 1** : sans elle, la donnée la plus regardée de l'accueil reste fausse le matin.
3. **Phase 3.1–3.2** puis **phase 2** en parallèle.
4. **Décision A/B** avant la phase 4 ; les phases 0 à 3 servent dans les deux cas.

Critères de fin :

- aucun lien de l'accueil ne mène à une route inexistante ou refusée ;
- à 10 h un mardi, l'évolution du CA compare au mardi précédent à 10 h ;
- tout chiffre de l'accueil ouvre un écran de détail sur la même période ;
- l'accueil d'un pharmacien montre : CA et tendance, marge, panier moyen, caisses, actions du jour,
  alertes de stock séparées par échéance, encours TP et différés ;
- tests : `ng test` pour la traduction de période et `construireLienDetail` ; tests serveur pour
  la règle de comparaison (`WidgetProvidersTest`) et pour le nouveau widget de caisses.
