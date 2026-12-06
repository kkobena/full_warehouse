# Plan — Organisation des boutons d'action (barres d'outils, barres de lot, pieds de modale)

> Rédigé le 2026-10-04, **repris le 2026-12-06** sur un nouveau relevé de tous les gabarits. Modèle et décisions 1, 3, 4 et 5
> **validés le 2026-12-06** (§8), **mis en œuvre le même jour** (§7, §9) : le garde-fou ne relève plus aucun écart.
> Le constat du §1 décrit l'état **avant** la mise en œuvre.
> S'appuie sur les thèmes de couleur ([PLAN-THEMES-APPLICATION.md](PLAN-THEMES-APPLICATION.md)).

## 0. Ce qui change dans cette reprise

1. **Le constat est refait** (§1) : 1 026 boutons au total, 211 dans les barres d'outils. La couleur a été alignée en octobre
   (§10) ; le problème restant est le **rang** : 79 % des boutons de barre sont pleins.
2. **Une contradiction est levée.** La version d'octobre proposait de sortir `info` et `warn` des barres (§3 d'alors), puis a
   décidé « Rechercher » en `info` et les exports en `warn` (§8, §10). Le modèle retenu ici les concilie, et les exports passent en `secondary` (§8, décision 4) :
   **la sévérité dit la nature de l'action, le style (plein / contour / texte) dit son rang.** Le registre du §10 est conservé tel quel.
3. **L'accessibilité n'est plus un chantier à part** (décision du 2026-12-05, module ventes) : on garde ce qui sert le clavier et les
   tests (ordre de tabulation, `aria-label` des boutons icône, cible minimale), la campagne axe/contraste par thème est retirée du plan.
4. **Décision 6 d'octobre réglée par le code** : `app-toolbar` porte déjà `role="toolbar"`, un `aria-label` et la navigation aux flèches
   (Début / Fin compris) pour toutes les barres.

## 1. Constat chiffré (relevé du 2026-12-06)

Relevé par script sur les gabarits `.html` (`app-button` et `app-split-button`).

| Zone                                                                 | Barres                       | Boutons                        | Sévérités                                                                                        | Styles                               |
| -------------------------------------------------------------------- | ---------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------ | ------------------------------------ |
| `app-toolbar` (zone actions)                                         | 96                           | 198 (dont 14 menus déroulants) | info 61 · primary 45 · secondary 43 · warn 39 · help 4 · danger 3 · success 1 · conditionnelle 2 | **plein 157** · contour 32 · texte 9 |
| Barres d'outils « à la main » (`div.pharma-toolbar`, hors composant) | 20 fichiers, 11 avec boutons | 13                             | primary 5 · secondary 4 · info 2 · warn 1 · success 1                                            | plein 11                             |
| Barres d'actions de lot (`div.bulk-action-bar`)                      | 8                            | 19                             | info 4 · success 4 · warn 4 · danger 3 · primary 2 · secondary 2                                 | contour 14 · plein 3 · texte 2       |
| Pieds de modale (≥ 2 boutons)                                        | 77                           | —                              | —                                                                                                | —                                    |
| **Toute l'application**                                              |                              | **1 026**                      | secondary 282 · primary 308 · info 150 · danger 97 · warn 84 · success 69 · help 12 · contrast 1 |                                      |

### 1.1 Barres d'outils : la couleur est réglée, pas le rang

| Mesure                                               | Valeur                                                                                                                                      | Lecture                                                                 |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Boutons par barre                                    | 1 bouton : 45 · 2 : 28 · 3 : 18 · 4 : 3 · **5 et plus : 8** (max. 8, `stock-abc`)                                                           | le plafond de 4 n'est dépassé que sur 8 écrans                          |
| Boutons **pleins** par barre                         | 0 : 13 · 1 : 47 · **2 : 31 · 3 : 11 · 4 à 6 : 5**                                                                                           | **47 barres** ont plusieurs boutons pleins qui se disputent l'attention |
| `primary` pleins par barre                           | 0 : 65 · 1 : 39 · **2 et plus : 3** (`presale-list`, `sales-journal`, `dashboard-editor`)                                                   | le principal unique est presque acquis                                  |
| Position du `primary` unique (barres de ≥ 2 boutons) | dernier : 11 · premier : 9 · milieu : 6                                                                                                     | aucune convention : il n'est au bord droit qu'une fois sur deux         |
| `danger` dans une barre d'outils                     | 3 : « Commander les urgents » (appro), « Exporter » (avoirs), « Analyser les écarts » (inventaire)                                          | **aucun n'est destructif** — rouge employé à contresens                 |
| Barres hors composant                                | 20 fichiers (`famille-produit`, `forme-produit`, `gamme-produit`, `laboratoire-produit`, `mode-payment`, `modif-ajustement`, six rapports…) | sans `role="toolbar"` ni flèches ; à migrer vers `app-toolbar`          |

### 1.2 Même action, rendus différents (Nielsen n° 4, WCAG 3.2.4)

| Action                                                            | Occurrences en barre | Écart relevé                                                                                                                                                         |
| ----------------------------------------------------------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| « Rechercher »                                                    | 35                   | ✅ toutes `info` plein ; 1 avec l'icône `pi-refresh` au lieu de `pi-search`                                                                                          |
| « Afficher »                                                      | 4                    | synonyme de « Rechercher » (`info`, `pi-search`) : à renommer                                                                                                        |
| « Nouveau »                                                       | 12                   | **icône `pi-check` ×6** (famille, forme, gamme, laboratoire, groupe tiers payant, modif. ajustement), `pi-plus` ×5, `pi-file` ×1 ; 1 en contour (`dashboard-editor`) |
| « Exporter » (bouton + menu)                                      | 8 + 9 menus          | **5 sévérités** (`warn`, `help`, `secondary`, `danger`, `info`) et 4 icônes (`pi-download`, `pi-file-export`, `pi-file-pdf`, `pi-file-excel`)                        |
| « Exporter PDF » / « PDF » / « Export PDF » / « Exporter en PDF » | 10 + 4 + 1 + 1       | quatre libellés pour une action ; `warn` plein ou contour                                                                                                            |
| « Imprimer »                                                      | 5                    | `warn` ; icône `pi-file-pdf` ×2 au lieu de `pi-print`                                                                                                                |
| « Importer » / « Importation » / « Importer CSV »                 | 7 + 2 + 1            | `secondary` en bouton, mais `warn` en menu (`bed-home`, `produit-home`) et `info` (`inventory-editor`)                                                               |
| « Actualiser » / « Rafraîchir »                                   | 9 + 8                | deux libellés ; 1 « Actualiser » en `secondary` contour                                                                                                              |
| « Effacer les filtres » / « Effacer filtres » / « Réinitialiser » | 3 + 1 + 2            | trois libellés ; plein ou contour                                                                                                                                    |
| « Retour »                                                        | 8                    | `secondary` mais plein ×2, texte ×5, contour ×1 ; icône `pi-angle-double-left` ×1                                                                                    |
| « Nouvelle vente dépôt »                                          | 2                    | `primary` sur un écran, `secondary` sur l'autre                                                                                                                      |
| Bouton icône sans libellé ni `ariaLabel`                          | 9                    | `sales-journal` ×3 (version mobile), actualiser ×3, `pi-filter-slash` ×1, icône liée ×2 — **introuvables par les tests Playwright**                                  |

### 1.3 Barres d'actions de lot

- Le composant `app-bulk-action-bar` existe (avec tests) mais **n'est employé nulle part** : les 8 barres sont du `div.bulk-action-bar` recopié.
- Bon point : les 3 actions destructives (supprimer, détruire) sont en `danger` **contour**, conformes.
- Les paires réversibles prennent des couleurs d'état : « Inclure » `success` / « Exclure » `warn`, « Réactiver » `success` / « Mettre en veille » `warn`.
  C'est lisible mais contraire au registre (ces sévérités ne doivent pas classer des actions, §3).
- « Désélectionner » : bouton texte sans libellé (`customer`, `produit-home`).

### 1.4 Pieds de modale

77 pieds à deux boutons ou plus : **64** ont le bouton plein principal en dernier (à droite) — la convention de fait de l'application.
2 l'ont ailleurs ; 11 confient la validation à une sévérité d'état (`info` « Enrégistrer » — faute de frappe comprise —, `warn` « Exclure le produit »,
sévérités calculées `success`/`warn`). C'est la référence à reprendre pour les barres : **principal à droite**.

## 2. Référentiels retenus

**Conception** (convergents entre Material 3, IBM Carbon, Shopify Polaris, GOV.UK, Apple HIG) :

- **Un seul bouton principal par vue ou par section**, seul à être plein et saturé.
- **Hiérarchie par la forme** (plein, contour, texte) plutôt qu'une couleur par sens ; la couleur seule ne porte pas le rang (WCAG 1.4.1).
- **Destructif séparé**, jamais en position principale, **confirmé** (Nielsen n° 5).
- **Cohérence** : même action = même libellé, même icône, même rang partout (Nielsen n° 4, WCAG 3.2.4).
- **Hick / Miller** : ≤ 4 contrôles visibles, le reste dans un menu.
- **Fitts** et **ordre de lecture** : le principal à une place constante. L'application place déjà la validation à droite dans 64 modales sur 77 :
  on garde le bord droit.

**Exigences retenues pour le comptoir** (le reste de WCAG n'est pas un objectif, §0) :

| Exigence                                                                   | Pourquoi ici                                                           |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Tout au clavier, ordre de tabulation = ordre visuel                        | ergonomie clavier, priorité de l'utilisateur                           |
| Bouton icône seul : `ariaLabel` (ou `label`) + `ngbTooltip`                | nom stable pour les tests Playwright (`getByRole('button', { name })`) |
| Cible ≥ 24 × 24 px, 8 px entre deux boutons ; 44 px dans l'espace de vente | clics rapides, postes tactiles au comptoir                             |
| Suppression, annulation de vente : confirmation                            | prévention des erreurs sur des données financières                     |

## 3. Modèle : la sévérité dit la nature, le style dit le rang

| Rang                            | Rôle                                                            | Rendu                                                                        | Par barre                                     |
| ------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------- |
| **N1 — Principal**              | l'action qui fait avancer l'écran (créer, enregistrer, valider) | sévérité du registre, **plein**                                              | **1** au plus                                 |
| **N1-F — Commande des filtres** | « Rechercher », collé aux filtres                               | `info` **plein** (décidé) ; seul bouton plein si l'écran n'a pas de création | 1 au plus                                     |
| **N2 — Secondaire**             | exporter, importer, actions fréquentes de second rang           | sévérité du registre, **contour**                                            | 0 à 2, au-delà menu « Plus ▾ »                |
| **N3 — Utilitaire**             | retour, aide, actualiser, effacer les filtres                   | **texte** ou icône seule + `ariaLabel` + info-bulle                          | 0 à 3                                         |
| **N4 — Destructif**             | supprimer, annuler une vente, détruire                          | `danger` **contour** ; plein uniquement dans la confirmation                 | 0 ou 1, séparé, jamais dans la barre d'outils |

Conséquences :

- **Au plus deux boutons pleins par barre** : le principal de l'écran et « Rechercher ». Aujourd'hui 47 barres en ont davantage.
- Le **registre du §10 reste la source de la sévérité**, à deux exceptions près décidées le 2026-12-06 : les exports passent de `warn` à `secondary`,
  et les paires réversibles des barres de lot quittent `success` / `warn` pour `secondary` (§8, décisions 4 et 5). Pour le reste, on ne recolorie rien :
  on passe en contour ou en texte ce qui n'est pas N1.
- `danger` est **réservé au destructif**. Une urgence (« Commander les urgents ») ou un écart (« Analyser les écarts ») se signale par un badge, pas par un bouton rouge.
- `success`, `warn`, `help`, `contrast` ne classent plus d'actions dans les barres : ce sont des couleurs d'**état** (orange = attention) ; « Finaliser / Encaisser » de l'espace de vente garde ses accents propres.

## 4. Placement

```
app-toolbar
[icône] Titre  [N3 Retour]  ·  filtres…  [N1-F Rechercher]  ·········  [N3 utilitaires]  [N2 Exporter ▾]  [N2]  [N1 PRINCIPAL]

Barre de lot
N sélectionné(s)  ·  [N2 paires réversibles]  ············  [N1 action finale, s'il y en a une]  [N4 Supprimer (contour)]  [N3 Désélectionner]

Pied de modale
································  [N3/N2 Annuler]  [N1 Enregistrer]
```

- **« Rechercher » reste au contact des filtres** : il appartient au formulaire de filtre (la touche Entrée le déclenche), pas au groupe d'actions de l'écran.
- **Le principal est le dernier, au bord droit**, comme dans les modales.
- **Un seul bouton « Exporter »**, le composant `app-export-button`, identique partout (`secondary` contour, `pi-download`) : avec un format, il exporte directement et nomme le format dans son infobulle ; avec plusieurs, il ouvre le menu PDF, Excel, CSV, Imprimer.
- **« Retour »** : N3 texte à gauche, près du titre.
- **Plafond : 4 contrôles visibles** dans le groupe d'actions ; au-delà, « Plus ▾ ».

## 5. Registre par action (cible)

La sévérité est celle du §10, sauf pour les exports et les paires réversibles (décisions 4 et 5 du §8) ; le tableau fixe en plus le **libellé unique**, l'**icône** et le **rang**.

| Action                                                   | Libellé unique                                                     | Icône                                                              | Sévérité    | Rang                                              | Synonymes à remplacer                                                                |
| -------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ | ----------- | ------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Créer                                                    | « Nouveau … » / « Ajouter … »                                      | `pi-plus` (`pi-user-plus` pour une personne)                       | `primary`   | N1                                                | icône `pi-check`, `pi-file`                                                          |
| Enregistrer, Valider, Clôturer                           | « Enregistrer » / « Valider » / « Clôturer »                       | `pi-check` (`pi-save` pour enregistrer)                            | `primary`   | N1                                                | `success`, `info` en modale                                                          |
| Rechercher                                               | « Rechercher »                                                     | `pi-search`                                                        | `info`      | N1-F                                              | « Afficher »                                                                         |
| Exporter (PDF, Excel, CSV, Imprimer)                     | « Exporter ▾ » + entrées « PDF », « Excel », « CSV », « Imprimer » | `pi-download` ; entrées `pi-file-pdf`, `pi-file-excel`, `pi-print` | `secondary` | N2 contour                                        | « Exporter PDF », « Export PDF », « Exporter en PDF », `warn`/`help`/`danger`/`info` |
| Importer                                                 | « Importer » (« Importer … » si plusieurs)                         | `pi-upload`                                                        | `secondary` | N2 contour                                        | « Importation », `warn`, `info`                                                      |
| Actualiser                                               | « Actualiser »                                                     | `pi-refresh`                                                       | `info`      | N3 icône                                          | « Rafraîchir »                                                                       |
| Effacer les filtres                                      | « Effacer les filtres »                                            | `pi-filter-slash`                                                  | `secondary` | N3 texte                                          | « Effacer filtres », « Réinitialiser »                                               |
| Aide                                                     | « Aide »                                                           | `pi-question-circle`                                               | `secondary` | N3 icône                                          |                                                                                      |
| Retour                                                   | « Retour »                                                         | `pi-arrow-left`                                                    | `secondary` | N3 texte                                          | `pi-angle-double-left`, plein                                                        |
| Supprimer, annuler une vente, détruire                   | « Supprimer » / « Annuler la vente »                               | `pi-trash` / `pi-times`                                            | `danger`    | N4 contour + confirmation                         |                                                                                      |
| Paire réversible (veille / réactiver, exclure / inclure) | verbes opposés                                                     | `pi-pause` / `pi-play`, `pi-minus-circle` / `pi-plus-circle`       | `secondary` | N2 contour, sans confirmation sauf lot volumineux | `success` / `warn`                                                                   |

## 6. Garde-fous (mesurables, rejouables)

1. **Test de structure des gabarits** (script Node lancé en CI, même principe que le relevé de ce document) :
   par barre `app-toolbar`, ≤ 1 `primary` plein et ≤ 2 boutons pleins ; aucun `danger` ; aucun bouton sans `label` ni `ariaLabel` ;
   un libellé du registre a toujours sa sévérité, son icône et son rang ; les synonymes du §5 sont refusés.
   Le script produit la liste des écarts : on le passe d'abord en **rapport**, puis en **bloquant** une fois la migration faite.
2. **Garde-fou de thème existant** (`theme-contraste.spec.ts`) : inchangé, il couvre déjà les sept sévérités par thème.
3. Plus de campagne axe dédiée (§0).

## 7. Plan de mise en œuvre — **fait le 2026-12-06**

Toutes les phases sont livrées ; le détail est au §9. La colonne « Effort » est l'estimation d'origine.

| Phase     | Contenu                                                                                                                                                                                                                             | Livrable         | Effort                                                                                                  |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------- |
| **0**     | Valider le modèle et les décisions du §8 ; registre du §5 en TypeScript (`shared/ui/action-registry.ts`)                                                                                                                            | registre         | 0,25 j                                                                                                  |
| **1**     | Script de relevé (§6.1) en mode rapport                                                                                                                                                                                             | script + rapport | 0,5 j                                                                                                   |
| **2**     | Corrections ciblées sans débat : 6 icônes `pi-check` de « Nouveau », 3 `danger` non destructifs, synonymes (« Afficher », « Rafraîchir », « Exporter PDF »…), 9 boutons icône sans nom, faute « Enrégistrer »                       | ~30 gabarits     | 0,5 j                                                                                                   |
| **3**     | Rang : passer en contour / texte ce qui n'est pas N1 dans les 47 barres à plusieurs pleins ; principal au bord droit ; « Exporter ▾ » unique en `secondary` ; paires réversibles des barres de lot en `secondary` avec leurs icônes | ~55 gabarits     | 1,5 j                                                                                                   |
| **4**     | Migrer les 20 barres « à la main » vers `app-toolbar`, et les 8 barres de lot vers `app-bulk-action-bar`                                                                                                                            | ~28 gabarits     | 1 j                                                                                                     |
| **5**     | Script en mode bloquant ; page « Boutons d'action » dans `shared/ui/README.md`                                                                                                                                                      | CI + doc         | 0,25 j                                                                                                  |
| **Total** |                                                                                                                                                                                                                                     |                  | **≈ 4 jours** (6 dans la version d'octobre : la barre, la couleur et la navigation fléchée sont faites) |

Les emplacements nommés dans `app-toolbar` (`[toolbarPrimary]`, `[toolbarSecondary]`…) proposés en octobre ne sont **plus nécessaires** :
le script du §6 fait respecter l'ordre sans toucher aux 96 usages du composant.

## 8. Décisions

| #   | Question                             | État                                                                                                                                                                                                                                                                                                                                                                               |
| --- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Sévérité de « Rechercher »           | **Décidé (2026-10-04)** : `info` partout. **Décidé (2026-12-06)** : plein, au contact des filtres (rang N1-F) ; seul plein d'un écran sans création                                                                                                                                                                                                                                |
| 2   | Position du principal                | **Appliqué (2026-12-06)** : bord droit, dernier — déjà la règle de 64 modales sur 77 ; contrôlé par le garde-fou                                                                                                                                                                                                                                                                   |
| 3   | Rang par le style                    | **Décidé (2026-12-06)** : un seul plein par zone (Material 3, Carbon, Polaris, GOV.UK) ; au plus deux par barre d'outils, le principal de l'écran et « Rechercher » rattaché aux filtres. Tout le reste en contour ou en texte                                                                                                                                                     |
| 4   | Exports                              | **Décidé (2026-12-06)** : un seul bouton « Exporter », **`secondary` contour** (remplace `warn` du §10 : l'orange signale un risque, un export n'en présente aucun). **Précisé le même jour** : même apparence partout, barres d'outils, cartes et panneaux — `app-export-button` exporte directement s'il n'y a qu'un format (infobulle « PDF »), ouvre le menu des formats sinon |
| 5   | Paires réversibles des barres de lot | **Décidé (2026-12-06)** : `secondary` contour, sens porté par le verbe et l'icône (`pi-pause` / `pi-play`, `pi-minus-circle` / `pi-plus-circle`) ; jamais `danger`. Une action finale (« Appliquer ») reste le seul plein de la barre                                                                                                                                              |
| 6   | Navigation fléchée dans les barres   | **Fait** : généralisée par `app-toolbar`                                                                                                                                                                                                                                                                                                                                           |
| 7   | Cibles tactiles                      | 24 px partout ; 44 px dans l'espace de vente (inchangé)                                                                                                                                                                                                                                                                                                                            |

## 9. Déjà fait

**2026-12-06 — mise en œuvre du plan** (relevé avant : 270 écarts dans 81 gabarits ; après : 0)

- **Registre** `shared/ui/action-registry.ts` : actions du §5 (libellé, sévérité, rang, icônes, synonymes refusés), familles
  reconnues au préfixe (« Nouveau … », « Importer … »), sévérités admises par barre, plafond de 4.
- **Garde-fou** `shared/ui/verification-boutons.ts` : analyse les gabarits avec leurs blocs `@if/@else/@switch` (deux branches
  opposées ne comptent pas ensemble), contrôle nom, synonyme, sévérité, icône, rang, principal unique et au bord droit, export
  unique, plafond, barres faites à la main. Joué **en bloquant** par `verification-boutons.spec.ts` sur tous les gabarits, et en
  rapport par `npm run lint:boutons` (`scripts/verifier-boutons.ts`).
- **Corrections mécaniques** (68 gabarits) : sévérité et style alignés sur le registre (exports et imports en `secondary` contour,
  utilitaires en texte, plus de `warn`/`success`/`help`/`contrast`/`info` hors registre dans les barres), synonymes remplacés
  (« Exporter PDF » → « PDF », « Rafraîchir » → « Actualiser », « Afficher » → « Rechercher », « Importation » → « Importer »,
  « Effacer filtres » → « Effacer les filtres », « Enrégistrer » → « Enregistrer »), 6 icônes `pi-check` de « Nouveau » → `pi-plus`.
- **Réorganisations** : principal au bord droit sur 14 écrans ; « Nouvelle vente dépôt », « Cloner », « Ajouter une tuile » en contour
  à côté du principal ; menus d'export uniques (tableau de bord CA, historique des règlements, récapitulatif facturation), imports
  des rayons regroupés ; « Ouvrir » et « Nouveau » de l'éditeur de tableau de bord dans le menu d'« Enregistrer » ; commandes de
  filtre du récapitulatif produits dans la zone des filtres ; branches exclusives réécrites en `@else` (inventaire, ABC).
- **Composants** : les 20 barres d'outils écrites à la main passent à `app-toolbar` (titre `<h1>`, `role="toolbar"`, flèches) ; les 8
  barres de lot à `app-bulk-action-bar` (exporté par le barrel, thémé), destructif en dernier ; `app-split-button` gagne `loading`.
- **Noms** : 11 boutons icône reçoivent un `ariaLabel` (version mobile du journal des ventes, actualiser, désélectionner…).
- **Parcours Playwright** alignés sur les libellés et menus (`ach-64`, `ach-69`, `cli-18`, `fac-14`, `fac-41`, `rpt-17/20/21/34/37/38/45`,
  `ref-60/62/63`, `_journal-remises`).
- **Documentation** : section « Boutons d'action » de `shared/ui/README.md`.
- **Export unifié** (décision 4 précisée) : nouveau composant `app-export-button` (libellé, icône, couleur figés ; format unique
  en infobulle et dans le nom « Exporter (PDF) », menu sinon). 44 exports convertis dans 41 gabarits, y compris hors barres
  (cartes du pilotage, panneau des suggestions, compte fournisseur, cahier de recette) ; les deux boutons PDF et CSV des
  suggestions fusionnent. Le garde-fou refuse tout export écrit en `app-button`/`app-split-button` (règle `export-composant`),
  sauf en pied de modale, où « Exporter » valide la fenêtre ; « Imprimer » n'est un export que dans une barre d'outils.
- **Export unifié, second passage** : le garde-fou lit aussi les gabarits écrits dans les `.ts` (`template: `…``) et
  reconnaît un export icône seule à son infobulle ou à son nom (hors ligne de tableau, où il exporte un seul document).
  Convertis : boutons d'export de l'accueil et du pilotage (mode « ouvreur » sans format, qui ouvre la fenêtre de
  choix), onglets Achats, Ventes et Mouvements du produit, panneau de facture ; l'entrée « Exporter en PDF » du menu
  d'une facture quitte l'orange. Couleur mesurée dans le navigateur : un seul rendu sur 112 vues.
- **Hors périmètre du garde-fou** : formulaires, modales (le pied de modale suit déjà la règle à 64/77) et barres d'actions propres à
  un écran (`su-action-bar`, boutons `bulk-btn` des commandes).

**2026-10-04**

- 13 boutons de création des barres passés de `success` à `primary` (« Nouveau » de plusieurs écrans, « Nouveau rôle », « Nouvel ajustement », « Nouvel avoir »,
  « Nouveau Poste », « Ajouter » des lots périmés, « Pré-vente Comptant », « Vente Comptant », « Nouvelle vente » du journal).
- Boutons sémantiques nuancés par thème (`$pharma-chrome-buttons` de `_pharma-chrome-themes.scss`), avec garde-fou : contraste au repos, survol et actif,
  écart au primaire (ΔE ≥ 25) et d'un thème à l'autre (ΔE ≥ 12). **Limite connue** : la variante texte (`text-<sévérité>` avec `!important`) n'est pas nuancée.

**Entre octobre et décembre** (constaté dans le code le 2026-12-06)

- `app-toolbar` : titre en `<h1>`, `role="toolbar"` + `aria-label` sur la zone d'actions, navigation aux flèches / Début / Fin.
- `app-button` : `aria-label` de repli sur `label` (le libellé visible pouvait être réduit à une largeur nulle dans les barres étroites), affichage du raccourci clavier (`raccourci`).
- `app-split-button` disponible (menu rendu dans `<body>`) et employé 23 fois.

## 10. Sévérité de référence par action (appliquée le 2026-10-04)

« Les boutons qui font la même chose doivent avoir la même sévérité » (WCAG 3.2.4). 84 boutons alignés ; le relevé de décembre confirme que la règle tient
pour « Rechercher » (35/35) et « Nouveau » (12/12). Les écarts restants portent sur les menus « Exporter » et sur l'import (§1.2).

| Action (libellé)                                                                                                                                                         | Sévérité                                                | Avant (écarts corrigés)                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Enregistrer · Valider · Régler · Clôturer · Activer · Nouveau · Nouvelle vente · Modifier · Ajouter · Ajouter un ayant droit · Sélectionner · Cloner · Retour à la liste | `primary`                                               | `success` ×18, `info` ×3, `secondary` ×3, `warn` ×1                           |
| Rechercher · Actualiser · Rafraîchir                                                                                                                                     | `info`                                                  | `primary` ×24, `secondary` ×3                                                 |
| Annuler · Fermer · Aide · Importer · Importation                                                                                                                         | `secondary`                                             | `primary` ×4, `success` ×1, `danger` ×1, `help` ×5, `info` ×1                 |
| Exporter PDF · PDF · Imprimer · Excel                                                                                                                                    | `warn` → **`secondary`** (décision 4 du §8, 2026-12-06) | `danger` ×6, `primary` ×2, `secondary` ×2, `info` ×3, `success` ×1, `help` ×1 |

« Valider », « Régler », « Clôturer » et « Activer » sont `primary` (décision de l'utilisateur, 2026-10-04). Conservés en `danger` (réellement destructifs) :
« Annuler » dans `sale-actions` (annulation de la vente), « Confirmer » de l'annulation d'un avoir.
