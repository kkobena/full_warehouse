# Données de démonstration — Pharma-Smart

Scripts SQL autonomes générant un jeu de données de pharmacie cohérent.

**Ils ne sont pas des migrations Flyway** : ils ne s'exécutent jamais au démarrage de
l'application et se lancent à la demande, sur une base dédiée.

Conception détaillée : [`docs/PLAN-GENERATION-DONNEES-DEMO.md`](../../docs/PLAN-GENERATION-DONNEES-DEMO.md).

---

## Nomenclature

| | |
|---|---|
| Rôle PostgreSQL | `pharma_smart` |
| Base | `pharma_smart_demo` |
| Schéma | `pharma_smart` |

Le schéma est surchargeable (`-v schema=...`) pour les installations historiques qui en
utilisent un autre.

---

## Encodage

Les scripts sont en **UTF-8**. psql, lui, déduit son encodage client de la page de code de la
console : sous Windows, WIN1252. Le serveur tente alors une conversion WIN1252 → UTF8 qui
échoue sur tout octet indéfini en WIN1252 :

```
ERREUR : le caractère dont la séquence d'octets est 0x90 dans l'encodage « WIN1252 »
         n'a pas d'équivalent dans l'encodage « UTF8 »
```

Chaque script pose donc `\encoding UTF8` avant son premier caractère non ASCII — via
`_header.sql` pour ceux qui l'incluent, en tête de fichier pour `create_database.sql` et
`run_all.sql`. **Rien à faire côté appelant.**

À savoir si vous ajoutez du contenu : les accents français ne déclenchent pas cette erreur.
Ils sont valides en WIN1252 et se dégradent **silencieusement** en mojibake — un défaut plus
insidieux que l'arrêt franc ci-dessus, qui ne concerne que les caractères hors du jeu WIN1252
(flèches, tirets longs typographiques, symboles).

---

## Mise en route

### 1. Créer la base

Les étapes sont **volontairement distinctes** : elles n'ont ni les mêmes prérequis, ni
les mêmes droits, ni la même fréquence. Les enchaîner dans un seul script rendrait illisible
la cause d'un échec.

Avec un compte superutilisateur, depuis ce répertoire :

```bash
psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f create_database.sql
```

Crée le rôle `pharma_smart`, la base `pharma_smart_demo`, le schéma `pharma_smart`, et lui
accorde l'ensemble des droits — propriété de la base et du schéma, privilèges sur les objets
existants, `ALTER DEFAULT PRIVILEGES` pour ceux que Flyway créera ensuite, et l'attribut
`CREATEDB` pour que le rôle puisse refaire sa base sans superutilisateur.

Le script **s'arrête là** : ni migration, ni chargement de données. Il se termine par un
contrôle explicite des droits obtenus, et échoue s'ils manquent.

Idempotent, y compris relancé par `pharma_smart` lui-même une fois l'attribut `CREATEDB`
acquis : rien n'est détruit, les droits sont simplement réappliqués. C'est aussi la façon de
réparer une base dont le propriétaire ou les privilèges auraient dérivé.

Surcharges : `-v db=...`, `-v owner=...`, `-v pwd=...`

### 2. Créer les tables (Flyway)

Les scripts de démo **ne créent aucune table** : ils s'adossent au schéma et aux
référentiels posés par Flyway.

```bash
mvnw.cmd flyway:migrate ^
  -Dflyway.url=jdbc:postgresql://localhost:5432/pharma_smart_demo ^
  -Dflyway.user=pharma_smart -Dflyway.password=2802_pharma_smart
```

Le mot de passe est celui de `application-dev.yml`. Si `create_database.sql` a créé le rôle
avec un autre (`-v pwd=...`), utiliser celui-là.

### 2 bis. Charger le référentiel médicament (BDPM)

Flyway **crée** les tables `ref_*` (`V2.1.19`) mais ne les **remplit pas**. Sans ce chargement,
`03c_produits_bdpm.sql` s'arrête sur « 0 produit issu du référentiel », et `run_all.sql` avec lui.

```bash
cd scripts/sql
psql -U pharma_smart -d pharma_smart_demo -v ON_ERROR_STOP=1 -f run_all.sql
```

Une fois par base : `00_reset.sql` préserve ces tables, et le script est rejouable (upsert).

### 3. Charger les données

```bash
cd scripts/demo-data
psql -U pharma_smart -d pharma_smart_demo ^
     -v ON_ERROR_STOP=1 -v confirm_reset=1 -f run_all.sql
```

> `ON_ERROR_STOP=1` est **indispensable** : sans lui, psql poursuit après une erreur et
> laisse une base à moitié chargée.

### 3 bis. Figer un instantané de référence

Indispensable dès qu'on produit des **captures d'écran** pour le manuel utilisateur
([e2e/README.md](../../e2e/README.md)).

Les scripts datent tout par rapport au **jour d'exécution** : rejouer `run_all.sql` demain
décale toutes les colonnes de date, et une campagne de captures rejouée ne montre plus les
mêmes écrans. Le manuel se contredirait d'une édition à l'autre.

```powershell
pwsh scripts/demo-data/dump_reference.ps1              # figer
pwsh scripts/demo-data/dump_reference.ps1 -Restore     # restaurer avant campagne
```

L'instantané (~2 Mo, format personnalisé) n'est pas versionné. Deux campagnes espacées de six
mois produisent des captures identiques si elles partent toutes deux d'une restauration.

### 4. Redémarrer l'application

`01_config.sql` modifie des clés **mises en cache** par l'application
(`APP_GESTION_LOT`, `APP_GESTION_LOT_INVENTAIRE`). Un redémarrage — ou une purge du cache —
est nécessaire si l'instance tourne déjà.

---

## Trois ans d'historique

Tout est daté **à rebours du jour d'exécution**, sur `horizon` jours (1095 par défaut, soit trois
ans ; `-v horizon=730` pour deux ans). Deux zones, deux modèles de stock :

- les **180 derniers jours** portent le stock *vivant* (lots en rayon, périmés, en alerte,
  consommés en FEFO) — c'est le modèle historique, dont dépendent les parcours e2e ;
- **au-delà**, `09b_histo_achats.sql` *déduit* les achats des ventes : chaque mois d'achat couvre
  exactement la demande du mois suivant. Le stock ne passe jamais sous zéro, achats et ventes se
  recoupent produit par produit, et chaque ligne vendue pointe son lot (reçu avant la vente).
  `24_mouvements.sql` en tire le stock avant / après de chaque pièce.

Le stock d'ouverture de la fenêtre récente (lots `LOUV…`, posés par `06`) est rattaché par `09b`
aux achats du dernier mois de l'historique : pas de creux d'achats à la jointure.

Volume : ~21 000 ventes, ~62 000 lignes, ~640 commandes anciennes + 120 récentes, ~440 factures
tiers payant, 940 caisses. Légère croissance (80 % → 100 % sur trois ans) et saisonnalité
(pic de saison des pluies). `99_verification.sql` contrôle l'absence de décrochage du chiffre
d'affaires et du panier moyen d'un mois à l'autre.

Les écrans de réassort, les favoris, les retours et avoirs clients, le dossier de santé, la
caisse (sorties, règlements fournisseurs, billetage) et le référentiel médicament sont couverts
par les scripts `03c`, `14d`, `17c`, `20` à `23`.

### Référentiel médicament (BDPM) et DCI

Les tables `ref_*` sont **créées** par Flyway (`V2.1.19`) et **remplies** par
`scripts/sql/run_all.sql` (étape 2 bis) ; `00_reset.sql` les préserve. `03c` constitue les 1 000 médicaments du catalogue à partir de **vraies spécialités**
(avec leurs vrais CIP et EAN13), avec leur DCI ; `20` joue le rapprochement
produit/spécialité et pose des décisions (validées, rejetées, en attente).

Limites assumées : les retours clients sont tous *non restockables* (quarantaine), car
`validerRetour` crédite le stock sans toucher aux lots, ce qui briserait l'invariant ; les
suggestions de réassort et les inventaires anciens restent récents ; la dépôt-vente ne couvre que
la fenêtre récente.

---

## Scripts

| Fichier | Rôle |
|---|---|
| `create_database.sql` | Rôle, base, schéma et droits. **Hors `run_all`** : vise une autre base, et ne charge rien. |
| `_header.sql` | En-tête commun, pose le `search_path`. Inclus par chaque script. |
| `00_reset.sql` | Purge des données métier, préserve les référentiels Flyway. |
| `01_config.sql` | Active la gestion de lot. |
| `02_fournisseurs.sql` | 5 grossistes principaux + 12 agences. |
| `02b_dci.sql` | 59 substances actives (DCI), référentiel du catalogue. |
| `03_parapharmacie.sql` | Rayons et ~100 produits de parapharmacie fictifs (EAN13 internes valides). |
| `03c_produits_bdpm.sql` | 1 000 médicaments réels (CIP7 / EAN13 BDPM), DCI, déconditionnables. |
| `03b_substituts.sql` | Catalogue de substitution, tiré des groupes génériques du référentiel. |
| `04_clients.sql` | 320 clients, 12 organismes tiers-payants, 170 contrats. |
| `05_commandes.sql` | 120 commandes fournisseurs, ~2 000 lignes. |
| `06_lots.sql` | Lots, cohortes de péremption, sérials FMD. |
| `07_stock.sql` | Réceptions, emplacements par stockage, stock produit. |
| `08_caisses.sql` | Postes, vendeurs, ~154 caisses journalières. |
| `09_ventes.sql` | ~3 850 ventes, lignes, FEFO, règlements, ventilation TP. |
| `10_repartitions.sql` | Ventilation TVA de la part de chaque payeur. |
| `10b_ventes_depot.sql` | Magasin dépôt, transferts, retours. |
| `12_destruction.sql` | Produits périmés en attente ou détruits. |
| `13_consommations.sql` | Cumuls mensuels par contrat et par organisme. |
| `14_facturation.sql` | Factures tiers-payant mensuelles par organisme. |
| `15_reference.sql` | Compteurs de numérotation par jour et par type. |
| `23b_etats_parcours_vente.sql` | États de stock NOMMÉS par les parcours de vente (rayon et réserve de quelques produits précis : transfert proposé, avoir, forçage, déconditionnement, favori). Après tout ce qui touche au stock, avant `24`, pour que le journal retombe sur ces états. |
| `24_mouvements.sql` | Journal des mouvements (tous types), inventaires d'ouverture et annuel, photos de stock. En dernier. |
| `25_objectifs_pilotage.sql` | Objectifs mensuels du pilotage (CA TTC, marge, taux de marge, taux de remise), années N et N-1. |
| `26_agregats_pilotage.sql` | Agrégats du pilotage (ventes, achats, encaissements, stock mensuel) sur tout l'historique : sans lui, les onglets du pilotage ne voient que la dernière semaine. Après 24. |
| `27_codes_alias_datamatrix.sql` | Codes alternatifs des boîtes (`produit_code_alias`) : GTIN du fabricant, code interne de grossiste, EAN d'un reconditionnement. Nomme aussi les lots sur lesquels imprimer l'étiquette interne à DataMatrix. |
| `99_verification.sql` | Contrôles d'intégrité. Sort en erreur si un invariant est violé. |
| `run_all.sql` | Enchaîne le tout. |

**Les sept étapes sont écrites.** Les scripts n'ont pas encore été exécutés : voir
« Ce qui reste à faire » en fin de document.

---

## Le reset est destructeur

`00_reset.sql` vide **toutes** les tables métier du schéma. Il refuse de s'exécuter sans
confirmation explicite :

```bash
psql ... -v confirm_reset=1 -f 00_reset.sql
```

Il fonctionne par **liste blanche** : on énumère les tables à conserver — les référentiels
posés par Flyway — et tout le reste est tronqué. La liste des tables métier dépasse la
centaine et se périmerait à la première migration ; celle des référentiels est courte et
stable, et une nouvelle table métier est ainsi couverte automatiquement.

Il remet aussi à zéro les **séquences autonomes** (`id_sale_seq`, `id_commande_seq`…) que
`RESTART IDENTITY` ne touche pas : ce sont elles qui alimentent les identifiants assignés à
la main des entités à clé composite.

---

## Ce que produisent les scripts

### Fournisseurs

Le modèle est **auto-référençant** :

- `parent_id IS NULL` → fournisseur **principal**
- `parent_id IS NOT NULL` → **agence** rattachée à un principal

Deux règles à ne pas inverser :

1. Les `fournisseur_produit` (codes CIP, prix) sont **toujours** portés par le principal.
   `V1.7.1__fournisseur_groupe_to_principal.sql` *supprime* ceux rattachés à une agence :
   en créer produirait une base que la production nettoierait.
2. Les commandes se passent **chez l'agence** quand le principal en a.

| Principal | Agences |
|---|---|
| LABOREX-CI | Treichville, Cocody, Bouaké |
| DPCI | Marcory, Yopougon, Daloa |
| COPHARMED | Plateau, Adjamé, San-Pédro |
| UBIPHARM CI | Koumassi, Abobo, Yamoussoukro |
| DIVERS FOURNISSEURS | *aucune* — cas de repli |

Une partie des agences a un `delai_livraison_jours` nul : c'est le cas de repli sur le délai
du parent, et il doit être représenté.

### Produits

~1 100 produits, montants **entiers en FCFA**, deux sources :

**Médicaments — `03c_produits_bdpm.sql` : 1 000 vrais produits** de la BDPM, avec leur vrai nom,
leur **CIP7 et leur EAN13 réels** (`03c_data_cip_bdpm.sql`, extrait de `CIS_CIP_bdpm.txt`) et leur
molécule.

| Famille | Nombre | TVA | Contenu |
|---|---|---|---|
| Génériques (1030) | ~670 | 0 % | génériques de groupes génériques complets |
| Médicaments France (1050) | ~210 | 0 % | princeps de ces groupes, produits de tête |
| Spécialités publiques (1000) | ~90 | 0 % | spécialités sans groupe générique |
| Homéopathie (1040) | 60 | 18 % | dont un ARNICA |
| Déconditionnables | 25 `PACKAGE` + 25 `DETAIL` | 0 % | boîtes de comprimés ou gélules |

Une soixantaine d'associations à deux molécules, des stupéfiants (TRAMADOL) et psychotropes
(DIAZEPAM, BROMAZEPAM) pour le refus de retour. Seuls les prix sont fictifs.

**Parapharmacie — `03_parapharmacie.sql` : ~100 produits fictifs**, noms réalistes sans marque
réelle (savons, pommades, préservatifs, laits infantiles, compléments, pansements, petit
matériel). EAN13 **valides** dans la plage interne `299…` ; le « CIP » (7 chiffres au plus pour
l'application) est un code interne en `9…`. La parfumerie (3000) et les accessoires (8000) sont
hors gestion de lot : le chemin mixte est exercé, et ces produits se vendent comme les autres.

Chaque médicament porte sa substance active (`dci_id`, `produit_dci` avec dosage). Les DCI du
référentiel absentes du catalogue sont créées (`BDPM…`) comme le fait l'application.

Le **catalogue de substitution** (`substitut`) vient des groupes génériques du référentiel :
`GENERIQUE` apparie un princeps à chacun de ses génériques (même molécule et dosage), jamais deux
génériques entre eux ; `THERAPEUTIQUE` apparie des molécules différentes d'un même rayon. Un seul
sens par paire, la table étant lue dans les deux.

Points de modèle exercés volontairement :

- **le CIP vit sur `fournisseur_produit`**, pas sur `produit` ;
- les couples `PACKAGE` / `DETAIL` portent le **déconditionnement** : c'est la boîte qui est
  `deconditionnable`, et l'unité qui porte `parent_id`.

### Clients et tiers-payants

| | Nombre | |
|---|---|---|
| Clients comptant | 150 | `UninsuredCustomer` |
| Assurés principaux | 120 | `AssuredCustomer`, `type_assure = PRINCIPAL` |
| Ayants droit | 50 | `assure_principal_id` renseigné |
| Comptes carnet | ~37 | `customer_account`, pour les ventes différées |
| Organismes | 12 | 11 assurances + 1 carnet, répartis en 3 groupes |
| Contrats | 170 | 80 assurés à 1 payeur, 30 à 2, 10 à 3 |

Les contrats sont portés par les **assurés principaux** : un ayant droit est couvert par le
contrat de son principal, via `ThirdPartySales.ayant_droit_id`.

Les priorités `R0` / `R1` / `R2` ordonnent les payeurs (70 % / 20 % / 10 %). Cet ordre gouverne
la répartition — `TiersPayantCalculationService` trie par priorité croissante et borne chaque
part par ce que les précédents ont laissé. Le cumul ne dépasse jamais 100 %, sans quoi la part
patient deviendrait négative et le clamp à zéro masquerait l'incohérence.

Deux pièges du modèle, vérifiés sur une base réelle et documentés dans le script :

- **la colonne est `tierspayant_id`**, pas `tiers_payant_id` — l'entité déclare le champ sans
  `@JoinColumn`, Hibernate n'a pas séparé les deux mots ;
- **les `@UniqueConstraint` de `ClientTiersPayant` n'existent pas en base.** Elles ne sont
  honorées que si Hibernate génère le schéma ; ici Flyway le possède et ne les a jamais créées.
  La table n'a que sa clé primaire comme index unique. L'unicité reste donc une règle métier,
  garantie par construction et **contrôlée explicitement** par `99_verification.sql` — puisque
  la base ne la protège pas.

### Commandes fournisseurs

| | Nombre | |
|---|---|---|
| Commandes | 120 | sur 180 jours |
| dont soldées | 75 | `CLOSED` |
| dont réceptionnées | 25 | `RECEIVED` |
| dont en attente | 20 | `REQUESTED` |
| Lignes | ~2 000 | 10 à 25 par commande |

La commande est passée **chez l'agence** quand le grossiste en a, mais ses lignes pointent un
`fournisseur_produit` du **principal** : la jointure commande → ligne traverse le lien parent.
C'est le piège central du modèle fournisseur, et `99_verification.sql` le contrôle.

Une commande sur cinq est **partiellement servie** — les reliquats sont un cas réel du métier.

Trois particularités du modèle, vérifiées dans le code :

- **`order_line.order_amount` et `gross_amount` n'existent pas** comme colonnes : ce sont des
  `@Formula`, calculées à la lecture. Seul l'en-tête porte des totaux.
- **La base de calcul des totaux change à la réception** : quantité *commandée* tant que la
  commande est `REQUESTED`, quantité *reçue* ensuite
  (`CommandServiceImpl.computeCommandeAmount`). Une commande partiellement servie a donc un
  `gross_amount` inférieur à la somme de ses lignes commandées — c'est correct.
- **`ht_amount` n'est pas un montant hors taxe.** Malgré son nom, `buildDeliveryReceipt` lui
  affecte le montant du bon de livraison, égal à `gross_amount`. Il vaut zéro tant que la
  commande n'est pas réceptionnée.

### Lots, péremptions et stock

Les lots naissent des lignes réceptionnées, pour les seuls produits suivis par lot. La somme
des quantités d'une ligne égale sa quantité reçue : le stock ne sort pas de nulle part.

**Les péremptions sont tirées d'une cohorte, puis bornées à `receipt_date + 15 jours`** — on ne
réceptionne pas une marchandise déjà périmée. Le statut est ensuite **dérivé** de la date
obtenue, jamais posé indépendamment : ils ne peuvent donc pas se contredire.

| Statut | Part | Rôle |
|---|---|---|
| `AVAILABLE` | ~85 % | dont ~10 % à moins de 90 jours (alertes) |
| `EXPIRED` | ~14 % | écran « Lots périmés » |
| `DESTROYED` | ~4 % | écran « Lots à détruire » |

Des **lots historiques** (`order_line_id` nul) complètent le tableau : 180 jours de commandes ne
peuvent pas produire de marchandise périmée depuis longtemps. La colonne étant nullable, c'est un
état que l'application sait représenter — ces lots n'ont simplement pas de `lot_reception`.

**Sérials FMD** sur les lots « scannés » : petite quantité (1 à 3 unités), et uniquement sur des
produits sur ordonnance. Un sérial identifie **une boîte**, pas un lot de fabrication — en poser
un sur un lot de 200 unités passerait en base mais serait sémantiquement faux.

Trois particularités du modèle :

- **`lot.prixachat` et `lot.prixunit` s'écrivent sans underscore**, alors que
  `lot_reception.prix_achat` en a un. `Lot` déclare ses champs sans `@Column`, `LotReception`
  avec. Même piège que `tierspayant_id`.
- **La réception fait trois choses ensemble** (`StockEntryServiceImpl.mergeLots`) :
  `IN_PROGRESS → AVAILABLE`, création du `lot_reception`, crédit du `lot_stock_location` sur le
  stockage **principal**. Elles doivent être présentes ou absentes ensemble.
- **`stock_produit.qty_stock` est un stock PHYSIQUE.** Les lots périmés y sont comptés : rien
  dans l'application ne décrémente le stock quand un lot périme, la marchandise reste en rayon
  jusqu'à destruction ou ajustement. Une part du stock est donc invendable — c'est ce qui donne
  matière aux écrans de péremption.

La réserve se remplit par **transfert** depuis le rayon, jamais directement : les lots entrent
toujours par le stockage principal.

### Codes alternatifs et étiquette interne à DataMatrix

En Côte d'Ivoire les grossistes n'intègrent pas les codes du DataMatrix du fabricant : **le code
encodé sur la boîte n'est pas celui du catalogue**. `produit_code_alias` mémorise cet écart, et
l'étiquette interne réencode le code du catalogue — avec le lot et la péremption — dans un GS1
DataMatrix que l'application sait relire (voir
[docs/PLAN-DATAMATRIX-MARCHE-CI-V2.md](../../docs/PLAN-DATAMATRIX-MARCHE-CI-V2.md)).

**Unicité `(produit_id, code)`, pas `(code)`.** Deux produits peuvent porter le même code, et
c'est voulu : deux conditionnements d'une même molécule se partagent parfois un EAN chez le
grossiste. L'écran demande alors lequel est le bon.

Environ 330 codes, sur trois fractions disjointes du catalogue suivi par lot, plus sept **cas
nommés** ancrés sur des libellés de produits de tête — jamais sur des identifiants, qui ne sont
pas stables d'un chargement à l'autre :

| Produit | Code | Type | Ce qu'il démontre |
|---|---|---|---|
| DOLIPRANE ADULTES 1000 mg | `17353163006038` | `GTIN_14` | chiffre indicateur non nul : aucun EAN-13 ne s'en extrait, seul l'alias résout le scan |
| EFFERALGAN 500 mg | `6181234567898` | `EAN_13` | boîte conditionnée en CI (préfixe GS1 **618** — `611` est le Maroc) |
| TRAMADOL ARROW L.P. 150 mg | `GROS/A-7788` | `CUSTOM` | code interne de grossiste, hors nomenclature : remonté en code brut |
| METFORMINE VIATRIS 1000 mg | `3400933399931` | `CIP_13` | CIP français d'un produit d'import, repris d'un fichier fournisseur (`source = IMPORT`) |
| AMOXICILLINE TEVA 1 g **et** ZENTIVA LAB 1 g | `6189876543218` | `EAN_13` | **un code, deux produits** : la modale de résolution propose les deux |
| AUGMENTIN 1 g/125 mg | `96385074` | `EAN_8` | code court d'une boîte d'échantillon |

**Les clés de contrôle sont calculées, pas écrites à la main** : les scripts posent le corps du
code et `pg_temp.cle_gs1()` ajoute la clé. Un EAN à clé fausse serait rejeté par le parser avant
toute recherche, et le cas nommé ne démontrerait rien — c'est l'erreur qu'avait faite la v1 du
plan. `99_verification.sql` recalcule chaque clé.

#### Imprimer l'étiquette interne

Les deux types d'étiquette se choisissent **à la génération**, dans la modale d'impression.
L'étiquette standard (Code 39, code article seul) est inchangée ; le type « Lot » porte le
DataMatrix.

| Où | Comment | Planche |
|---|---|---|
| Fiche produit → « Imprimer étiquettes » | type « Lot (DataMatrix) », puis choisir le lot | courte, maîtrisée — **à préférer** |
| Bon de livraison clôturé → « Impression des étiquettes » | type « Lot (DataMatrix) » | une étiquette par lot reçu, donc longue sur un gros bon |

`27_codes_alias_datamatrix.sql` termine en **nommant les cibles calculées sur les données
réellement chargées** : les lots imprimables de METFORMINE VIATRIS 1000 mg, et les bons de
livraison dont la planche tient en 2 à 12 étiquettes. Les dates étant relatives au jour du
chargement, ces valeurs changent d'une exécution à l'autre : lire la sortie du script plutôt que
de recopier un numéro de lot d'hier.

> **Le code imprimé est `fournisseur_produit.code_cip`, un `varchar(10)`.** C'est pourquoi la
> trame emploie l'**AI 240** (identification additionnelle du fabricant) et non l'AI 01 : un
> GTIN-14 n'accepte que quatorze chiffres, et bourrer un CIP-7 de zéros donnerait un code
> introuvable au scan.

### Ventes, tiers-payant et dépôt

| | Volume |
|---|---|
| Ventes | ~3 850 sur 154 jours ouverts (fermeture le lundi) |
| Répartition | 50 % comptant, 50 % tiers-payant |
| Affluence | samedi 40, semaine 25, dimanche de garde 10 |
| Ventes dépôt | ~50 transferts, en sus |

**Consommation FEFO sans boucle.** Les lots sont ordonnés par péremption croissante et cumulés,
les lignes de vente cumulées chronologiquement ; une ligne consomme un lot quand leurs
intervalles se chevauchent. C'est l'équivalent ensembliste d'une boucle chronologique.

**La règle des 90 jours est satisfaite par construction** : seuls les lots dont la péremption
dépasse *aujourd'hui + 90* sont éligibles. Toute vente de l'historique étant antérieure à
aujourd'hui, `expiry > date_vente + 90` est vrai mécaniquement.

**Les prix étant des multiples de 5 F**, l'arrondi caisse est neutre sur les ventes comptant :
`amount_to_be_paid = net_amount` exactement, et le contrôle V2b de l'audit CA (« l'encaissement
déclaré ne dépasse pas le CA déclaré ») passe avec égalité.

Une vente tiers-payant couverte à 100 % a `part_assure = 0` : elle est réglée **sans
encaissement**. Ce n'est pas un oubli.

**La vente dépôt n'est pas une vente, c'est un transfert facturé** : le stock sort de l'officine
et entre au dépôt. Elle porte `ca = CA_DEPOT`, un montant déclarable nul *au niveau de la vente*
alors que ses lignes gardent le leur, reste `IMPAYE` par construction et n'a aucun règlement. Le
stock du dépôt est **sans lot**.

Une bizarrerie est reproduite fidèlement : `SaleDepotExtensionImpl` pose
`nature_vente = ASSURANCE` sur une vente dépôt, avec un `//TODO a supprimer`. Sémantiquement
faux, mais c'est ce que produit l'application.

---

## Vérification

`99_verification.sql` est la **spécification exécutable** des invariants du plan. Il affiche
un tableau `section / nom / statut / detail` et **sort en erreur** dès qu'un contrôle échoue,
ce qui interrompt `run_all.sql`.

Il se lance aussi seul, pour contrôler une base déjà chargée :

```bash
psql -U pharma_smart -d pharma_smart_demo -f 99_verification.sql
```

Contrôles couverts à ce stade : configuration, fournisseurs (hiérarchie à deux niveaux, cas
de repli), produits (colonnes obligatoires, marge positive, unicité, enums, déconditionnement),
`fournisseur_produit` (**jamais rattaché à une agence**, unicité du CIP, principal désigné),
rayons, et intégrité des référentiels après reset.

La liste des contrôles à activer aux étapes suivantes figure en fin de fichier.

---

## Réinitialiser

Rejouer `run_all.sql` : le reset est en tête d'enchaînement, les scripts sont donc
rejouables sans accumulation.

Pour repartir d'une base entièrement vierge, supprimer la base et reprendre à l'étape 1 :

```bash
psql -U postgres -d postgres -c "DROP DATABASE pharma_smart_demo"
```

---

## Ce qui reste à faire

**Les scripts de chargement n'ont jamais été exécutés.** Le blocage initial est levé : la base
`pharma_smart_demo` existe, le rôle `pharma_smart` détient `CREATEDB`, et `create_database.sql`
a été exécuté avec succès de bout en bout — droits contrôlés, propriété de la base et du schéma
confirmées.

Restent donc l'étape 2 (Flyway) et l'étape 3 (`run_all.sql`). Rappel : les lancer sur
`pharma_smart_demo`, jamais sur `pharma_smart` — la base de développement contient de vraies
données que `00_reset.sql` effacerait.

Les logiques les plus risquées ont été validées à blanc, en lecture seule :

| Vérifié | Résultat |
|---|---|
| Unicité des 550 libellés produits générés | 0 doublon |
| Étalement des prix par famille | chaque famille couvre sa fourchette |
| Répartition des contrats tiers-payant | 170 contrats, cumul de taux ≤ 100 % |
| Allocation FEFO par recouvrement d'intervalles | chaque ligne couverte, ordre respecté |
| Cohortes de péremption | 0 lot périmé avant sa réception |
| Concordance des calendriers ventes / caisses | 0 jour de vente sans caisse |

Ce qui n'est **pas** vérifié : les `INSERT` eux-mêmes, les contraintes réelles, et les
218 contrôles de `99_verification.sql`, qui ne se déclenchent qu'à l'exécution.

Prochaine étape : Flyway sur `pharma_smart_demo` (§2), puis `run_all.sql` (§3).
