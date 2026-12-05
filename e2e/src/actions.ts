/**
 * Gestes récurrents des parcours, factorisés ici plutôt que recopiés.
 *
 * Chacun encapsule une particularité d'un composant du Design System qui, sans cela, se
 * paierait dans chaque parcours — et se redécouvrirait à chaque fois par un échec.
 */
import { expect, type Locator, type Page } from '@playwright/test';
import { lire } from './base-de-donnees';

/**
 * Saisit une date dans un `pharma-date-picker`, au format attendu par l'application.
 *
 * Le composant posait le MÊME `id` sur son hôte et sur son `<input>` interne — deux éléments
 * pour un identifiant, invalide en HTML, et Playwright refusait d'agir (« strict mode
 * violation »). Corrigé dans `pharma-date-picker`, qui retire l'attribut de son hôte. Le
 * sélecteur reste précisé à la balise : c'est le champ de saisie qu'on veut, sans ambiguïté.
 */
export async function saisirDate(page: Page, inputId: string, date: Date): Promise<void> {
  const jj = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  await page.locator(`input#${inputId}`).fill(`${jj}/${mm}/${date.getFullYear()}`);
}

/**
 * Ouvre un onglet d'un écran à navigation verticale (facturation, comptabilité, différés…).
 *
 * ng-bootstrap donne bien `role="tab"` aux liens, mais leur texte se termine par un chevron
 * « › » et porte parfois un compteur (« Factures 37 »). D'où l'expression régulière plutôt
 * qu'une correspondance exacte, qui échouerait sur les deux.
 */
export async function ouvrirOnglet(page: Page, libelle: RegExp | string): Promise<void> {
  await page.getByRole('tab', { name: libelle }).first().click();
}

/**
 * Choisit une option dans un `app-select` (ng-select) par son LIBELLÉ visible.
 *
 * L'ouverture se fait au CLAVIER, pour deux raisons :
 *
 *  1. `inputId` pose bien l'identifiant sur un `<input>`, mais ng-select le rend
 *     **invisible** : cliquer dessus échoue sur « element is not visible » ;
 *  2. c'est le chemin d'un utilisateur qui navigue sans souris, donc celui qu'il vaut mieux
 *     éprouver.
 *
 * Le clic fonctionne aussi désormais : il ne le faisait pas quand une valeur était déjà
 * sélectionnée — ng-select refuse d'ouvrir si `searchable` est faux et que le clic tombe sur
 * la valeur, pour laisser copier le libellé. Corrigé dans `app-select`.
 */
/**
 * Choisir dans un `app-select-search` — la variante qui interroge le SERVEUR.
 *
 * Différence avec `choisirDansSelect`, et elle est décisive : ce composant ne détient aucune
 * option tant qu'on n'a pas tapé. Ouvrir la liste à la flèche du bas n'affiche donc rien, et
 * l'attente d'une option expire sur un composant pourtant sain. Il faut FRAPPER le terme, au
 * moins aussi long que `minSearchLength`, puis attendre la réponse.
 */
export async function chercherDansSelect(page: Page, inputId: string, terme: string, libelle = terme): Promise<void> {
  const select = page.locator('ng-select', { has: page.locator(`#${inputId}`) });
  const champ = page.locator(`#${inputId}`);

  await expect(select).toBeVisible();
  await champ.click();

  // `fill` plutôt que la frappe touche à touche : elle pose la valeur et émet l'évènement
  // d'entrée en une fois, sans dépendre du focus. Le clic qui ouvre la liste ne le donne pas
  // toujours au champ de recherche, et exiger le focus faisait échouer un parcours sur dix.
  await champ.fill(terme);
  const correspondantes = page.locator('.ng-option', { hasText: libelle });
  const vue = await correspondantes
    .first()
    .waitFor({ state: 'visible', timeout: 4000 })
    .then(() => true)
    .catch(() => false);
  if (!vue) {
    // Repli : certains champs n'écoutent que la frappe réelle (recherche serveur déclenchée
    // au `keyup`). On retape alors touche par touche.
    await champ.fill('');
    await champ.pressSequentially(terme, { delay: 60 });
    await expect(correspondantes.first()).toBeVisible();
  }

  // Le libellé demandé est souvent contenu dans d'autres : « PARACETAMOL » se retrouve dans
  // « aceclofenac+paracetamol », qui peut arriver en tête de liste. Prendre la première
  // correspondance rattachait alors la mauvaise substance, et l'assertion finale
  // `toContainText` le laissait passer — elle est vraie des deux. On retient donc l'option
  // dont le libellé est EXACTEMENT celui demandé, et on ne retombe sur la correspondance
  // partielle que s'il n'en existe aucune (cas des libellés volontairement abrégés).
  const exacte = page.locator('.ng-option').filter({ hasText: new RegExp(`^\\s*${echapperRegex(libelle)}\\s*$`, 'i') });
  const option = (await exacte.count()) > 0 ? exacte.first() : correspondantes.first();

  await expect(option).toBeVisible();
  await option.click();
  await expect(select).toContainText(libelle);
}

/** Neutralise les caractères qu'une expression régulière interpréterait (`+`, `(`, `.`…). */
function echapperRegex(valeur: string): string {
  return valeur.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function choisirDansSelect(page: Page, inputId: string, libelle: string): Promise<void> {
  const select = page.locator('ng-select', { has: page.locator(`#${inputId}`) });
  const champ = page.locator(`#${inputId}`);

  await expect(select).toBeVisible();
  await champ.focus();
  await champ.press('ArrowDown');

  // Les options ne portent pas `role="option"` : on les cible par leur classe.
  await page.locator('.ng-option', { hasText: libelle }).first().click();

  // La valeur retenue s'affiche dans le select : on attend qu'elle y soit avant de rendre
  // la main, sinon une recherche lancée dans la foulée partirait sur l'ancien filtre.
  await expect(select).toContainText(libelle);
}

/**
 * Clique le bouton « Rechercher » d'une barre d'outils.
 *
 * A nécessité un temps un ancrage de repli : dans une barre étroite, le libellé visible est
 * réduit à une largeur nulle et sortait du nom accessible, rendant le bouton introuvable par
 * `getByRole` — et anonyme pour un lecteur d'écran. Le défaut a été corrigé dans
 * `app-button`, qui pose désormais systématiquement l'`aria-label` ; le repli n'a plus lieu
 * d'être.
 */
export async function rechercher(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Rechercher' }).click();
}

/**
 * Coche une option dans un `app-multi-select` (ng-select en mode multiple), par son LIBELLÉ.
 *
 * Deux différences avec `choisirDansSelect`, qui justifient une fonction distincte :
 *
 *  1. la liste **reste ouverte** après un clic — c'est le propre d'un choix multiple. Sans le
 *     `Escape`, la capture montrerait le menu déroulant déplié par-dessus le tableau qu'elle
 *     est censée illustrer ;
 *  2. la valeur retenue s'affiche en pastille dans le champ, pas en texte simple — l'attente
 *     porte donc sur le contenu du select une fois refermé.
 */
export async function cocherDansMultiSelect(page: Page, inputId: string, libelle: string): Promise<void> {
  const select = page.locator('ng-select', { has: page.locator(`#${inputId}`) });
  const champ = page.locator(`#${inputId}`);

  await expect(select).toBeVisible();
  await champ.focus();
  await champ.press('ArrowDown');
  await page.locator('.ng-option', { hasText: libelle }).first().click();
  await champ.press('Escape');

  await expect(select).toContainText(libelle);
}

/**
 * Renvoie la CARTE (`.card`) dont le titre est `titre`, et elle seule.
 *
 * `page.locator('.card').filter({ hasText: titre })` ne convient pas : les écrans de
 * tableau de bord imbriquent leurs cartes, et le filtre retourne alors aussi les cartes
 * ENGLOBANTES — dont celle qui contient toute la page. Une assertion ainsi mal cadrée passe
 * au vert en trouvant son texte n'importe où ailleurs dans l'écran ; c'est le même piège que
 * l'onglet masqué, en plus silencieux.
 *
 * On part donc du titre et on remonte à la première carte qui l'englobe.
 */
export function carte(page: Page, titre: RegExp | string): Locator {
  return page
    .getByRole('heading', { name: titre })
    .locator('xpath=ancestor::*[contains(concat(" ", normalize-space(@class), " "), " card ")][1]');
}

/**
 * Ouvre l'inventaire de démonstration qui a effectivement des lignes à compter.
 *
 * Prendre « la première ligne » de la liste n'est pas sûr : l'écran trie par date de création
 * décroissante, et un inventaire tournant créé par la rotation du planning peut porter sur un
 * rayon SANS PRODUIT — l'officine en garde toujours quelques-uns, vides ou de travail. Il
 * apparaît alors en tête, en statut « créé », donc satisfait l'assertion d'étape 1, mais sa
 * grille reste vide et le comptage n'a rien à afficher.
 *
 * On désigne donc l'inventaire par sa description, posée par `11_inventaires.sql` : huit
 * antibiotiques, tous multi-lots, ce qui convient au comptage par produit comme par lot.
 */
export const INVENTAIRE_A_COMPTER = /rayon ANTIBIOTIQUES/i;

export async function ouvrirInventaireACompter(page: Page): Promise<void> {
  await page.goto('/inventaire');
  const ligne = page.locator('tbody tr').filter({ visible: true }).filter({ hasText: INVENTAIRE_A_COMPTER }).first();
  await expect(
    ligne,
    "L'inventaire « rayon ANTIBIOTIQUES » de 11_inventaires.sql est absent : recharger le jeu de démonstration.",
  ).toContainText(/en cours|créé/i);
  await ligne.getByRole('button', { name: 'Ouvrir' }).click();
}

/**
 * Garantit que la caisse de l'utilisateur est OUVERTE, en l'ouvrant si besoin.
 *
 * Les parcours doivent rester indépendants de leur ordre d'exécution, or l'écran de vente
 * refuse d'encaisser sans caisse ouverte, tandis que d'autres parcours la referment. Chacun
 * pose donc l'état dont il a besoin, hors de ses étapes — la mise en scène ne se photographie
 * pas.
 */
export async function assurerCaisseOuverte(page: Page, fonds = '50000'): Promise<void> {
  // L'écran affiche le formulaire d'ouverture TANT QUE la liste des caisses n'est pas chargée,
  // même si une caisse est déjà ouverte : se fier au premier rendu, c'était écrire dans un champ
  // qui disparaît à l'arrivée de la réponse. On décide donc sur la réponse elle-même.
  const chargement = page.waitForResponse(
    reponse => reponse.request().method() === 'GET' && reponse.url().includes('/connected-user-non-closed-cash-registers'),
  );
  await page.goto('/my-cash-register');
  const caisses = (await (await chargement).json()) as unknown[];
  const formulaire = page.getByRole('button', { name: 'Ouvrir la caisse' });
  const enCours = page.getByText(/Ma caisse en cours/i);
  if (caisses.length > 0) {
    await expect(enCours).toBeVisible();
    return;
  }
  const montant = page.locator('#cashFundAmount');
  // Le champ prend le focus ~100 ms après l'affichage, en y écrivant le fonds proposé :
  // saisir avant, c'est se faire réécrire — voir `saisirQuantite` pour le même piège.
  //
  // On n'ATTEND plus ce focus : l'écran ne le donne pas toujours (il ne le fait pas quand la
  // page arrive déjà chargée), et l'attente échouait alors sur un formulaire parfaitement
  // utilisable. On écrit, puis on VÉRIFIE la valeur — ce qui couvre aussi le cas où
  // l'application la réécrit après coup.
  await expect(montant).toBeVisible();
  await montant.fill(fonds);
  if ((await montant.inputValue()) !== fonds) {
    await montant.fill(fonds);
  }
  await expect(montant).toHaveValue(fonds);
  await expect(formulaire).toBeEnabled();
  await formulaire.click();
  await expect(enCours).toBeVisible();
}

/**
 * Garantit que la caisse de l'utilisateur est FERMÉE, en la clôturant si besoin.
 *
 * La clôture passe obligatoirement par le billetage : c'est le comptage qui ferme la caisse,
 * il n'existe pas de fermeture sèche.
 */
export async function assurerCaisseFermee(page: Page): Promise<void> {
  await page.goto('/my-cash-register');
  const ouverture = page.getByRole('button', { name: 'Ouvrir la caisse' });
  const enCours = page.getByText(/Ma caisse en cours/i);
  await expect(ouverture.or(enCours).first()).toBeVisible();
  if (await ouverture.isVisible()) {
    return;
  }
  await page.getByRole('button', { name: /Fermer la caisse/i }).click();
  await page.locator('#numberOf10Thousand').fill('5');
  await page.getByRole('button', { name: /Valider le billetage/i }).click();
  const confirmation = page.locator('.modal-content');
  await expect(confirmation).toBeVisible();
  await confirmation.getByRole('button', { name: 'Oui' }).click();
  await expect(ouverture).toBeVisible();
}

/**
 * Saisit la quantité d'un produit sur l'écran de vente, une fois le produit choisi.
 *
 * L'écran donne le focus à ce champ ET y écrit `1` environ 200 ms APRÈS la sélection du
 * produit. Saisir avant, c'est se faire écraser sans le voir : la ligne part alors avec une
 * quantité de 1, et le total de la capture ne correspond plus à ce que la légende annonce.
 * Attendre le focus, c'est attendre que ce préremplissage ait eu lieu.
 */
export async function saisirQuantite(page: Page, quantite: string): Promise<void> {
  const champ = page.locator('#quantiteSaisie');
  // Deux attentes, et elles ne font pas double emploi : l'écran DONNE LE FOCUS au champ puis
  // y POSE la quantité par défaut. Saisir entre les deux, c'est écrire une valeur que la
  // seconde opération effacera — la ligne part alors avec la quantité par défaut, et le
  // total de la capture ne correspond plus à sa légende.
  await expect(champ).toBeFocused();
  await expect(champ).not.toHaveValue('');
  await champ.fill(quantite);
  await expect(champ).toHaveValue(quantite);
}

/**
 * Saisit la quantité PUIS ajoute la ligne au panier.
 *
 * Le bouton de validation plutôt que la touche `Entrée` : la frappe part parfois avant que le
 * champ ne soit prêt et se perd sans rien dire, alors qu'un bouton attend d'être actif. Le
 * geste illustré reste le même — c'est celui d'un comptoir à la souris.
 */
export async function ajouterAuPanier(page: Page, quantite: string): Promise<void> {
  const valider = page.getByRole('button', { name: 'Ajouter au panier' });
  await saisirQuantite(page, quantite);
  await expect(valider).toBeEnabled();
  await valider.click();
}

/**
 * Si l'écran demande « Stock insuffisant » (le produit n'a pas de stock dans la démonstration),
 * répond que le produit est bien en rayon : la ligne entre au panier et la vente se poursuit.
 *
 * Depuis que le serveur refuse l'ajout d'un produit sans stock, la mise en scène d'un parcours
 * qui vend un tel produit doit répondre à cette question. Sans effet si le stock suffit : la
 * fenêtre n'apparaît pas, et on ne l'attend pas plus de trois secondes.
 */
export async function accepterStockInsuffisant(page: Page): Promise<void> {
  const bouton = page.locator('.modal-content').getByRole('button', { name: /la machine se trompe/ });
  // `isVisible` ne patiente pas : on attend vraiment la fenêtre, brièvement.
  const apparue = await bouton.waitFor({ state: 'visible', timeout: 3000 }).then(
    () => true,
    () => false,
  );
  if (apparue) {
    await bouton.click();
    await expect(page.locator('.modal-content').filter({ hasText: 'Stock insuffisant' })).toBeHidden();
  }
}

/**
 * Garantit que l'écran de vente s'ouvre sur un panier VIDE.
 *
 * La vente en cours vit côté serveur : dès la première ligne, elle existe et l'écran la
 * rouvre au chargement suivant. Un parcours qui laisserait la sienne — parce qu'il a échoué,
 * ou parce qu'il l'a mise en attente — ferait donc démarrer le suivant avec le panier d'un
 * autre, et son assertion porterait sur la mauvaise ligne. Chacun repart d'un panier vide.
 */
export async function assurerPanierVide(page: Page): Promise<void> {
  await page.goto('/sales-home');
  // Attendre que l'écran soit prêt AVANT de conclure quoi que ce soit : la vente en cours
  // est rechargée depuis le serveur, et un panier peut donc apparaître après coup. Conclure
  // « panier vide » sur le premier rendu laisse passer la vente d'un autre parcours.
  await expect(page.locator('#produitbox')).toBeVisible();

  // Boucle, et non un simple `if` : les ventes en cours s'empilent — en abandonner une fait
  // remonter la suivante. Cinq tours suffisent largement ; au-delà, c'est que quelque chose
  // d'autre ne va pas, et il vaut mieux échouer que tourner.
  const annuler = page.getByRole('button', { name: 'Annuler' });
  for (let essai = 0; essai < 5; essai++) {
    const panierRepris = await annuler
      .waitFor({ state: 'visible', timeout: 3000 })
      .then(() => true)
      .catch(() => false);
    if (!panierRepris) {
      break;
    }
    await annuler.click();
    const confirmation = page.locator('.modal-content');
    await expect(confirmation).toBeVisible();
    await confirmation.getByRole('button', { name: 'Oui' }).click();
    await expect(confirmation).toBeHidden();
  }

  await abandonnerVentesEnAttente(page);

  // Retour sur l'onglet COMPTANT, qui est celui d'ouverture de l'écran.
  //
  // Un parcours qui a vendu en ASSURANCE laisse l'écran sur cet onglet, et le suivant compose
  // sans le savoir une vente assurance : le panneau client n'y porte pas les mêmes boutons, et
  // le parcours échoue sur une attente qui n'a rien à voir avec ce qu'il vérifie. La remise en
  // état doit rendre l'écran tel qu'on le trouve en arrivant, onglet compris.
  const comptant = page.locator('.sale-type-link', { hasText: 'Sans ordonnance' }).first();
  if (await comptant.isVisible().catch(() => false)) {
    await comptant.click();
    // L'onglet peut porter sa propre vente en cours : on la défait comme les autres.
    for (let essai = 0; essai < 3; essai++) {
      const repris = await annuler
        .waitFor({ state: 'visible', timeout: 2000 })
        .then(() => true)
        .catch(() => false);
      if (!repris) {
        break;
      }
      await annuler.click();
      const confirmation = page.locator('.modal-content');
      await expect(confirmation).toBeVisible();
      await confirmation.getByRole('button', { name: 'Oui' }).click();
      await expect(confirmation).toBeHidden();
    }
  }

  await expect(page.getByText(/Panier vide|Ajoutez des produits|Sélectionnez un client assuré/i).first()).toBeVisible();
}

/**
 * Met la vente en cours DE CÔTÉ (bouton « En attente » de la zone d'encaissement).
 *
 * Deux boutons portent ce nom à l'écran : celui-ci, qui gare la vente, et celui de la barre
 * d'outils, qui ouvre la liste des ventes garées. Les distinguer par leur position est un
 * piège — le second n'affiche son compteur que s'il y a quelque chose à compter, et son nom
 * change donc avec l'état de la journée. On vise donc la zone d'actions de la vente.
 */
export async function mettreEnAttente(page: Page): Promise<void> {
  await page.locator('app-sale-actions').getByRole('button', { name: 'En attente' }).click();
}

/** Ouvre le panneau des ventes garées (bouton de la barre d'outils). */
export async function ouvrirVentesEnAttente(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Voir les ventes en attente' }).click();
}

/**
 * Abandonne les ventes laissées EN ATTENTE par les parcours précédents.
 *
 * Vider le panier courant ne suffit pas : une vente mise en attente est garée côté serveur,
 * et l'écran de vente rouvre sur la liste de ces ventes garées. Le parcours suivant ouvre
 * alors un comptoir qui n'est pas neutre — panneau ouvert, parfois panier repris — et ses
 * captures montrent l'ardoise d'un autre. Elles s'empilent d'un parcours à l'autre : VTE-14
 * en gare une par construction, c'est ce qu'elle illustre.
 *
 * On les reprend donc une à une pour les annuler, ce que ferait le caissier qui trouve le
 * comptoir encombré au matin. Chaque tour repart d'un écran de vente neuf : reprendre une
 * vente laisse le panneau dans un état dont on ne veut rien présumer.
 */
export async function abandonnerVentesEnAttente(page: Page): Promise<void> {
  const liste = page.locator('app-pending-sales-list');

  for (let essai = 0; essai < 8; essai++) {
    await page.goto('/sales-home');
    await expect(page.locator('#produitbox')).toBeVisible();

    const bouton = page.getByRole('button', { name: 'Voir les ventes en attente' });
    if (!(await bouton.isVisible().catch(() => false))) {
      return;
    }
    await bouton.click();
    const ouverte = await liste
      .waitFor({ state: 'visible', timeout: 3000 })
      .then(() => true)
      .catch(() => false);
    if (!ouverte) {
      return;
    }

    // Viser le BOUTON plutôt que la ligne : le tableau imbrique le détail dépliable d'une
    // vente dans une ligne à lui, et la « première ligne » n'est donc pas toujours celle qui
    // porte les actions.
    const reprendre = liste.getByRole('button', { name: 'Reprendre la vente' }).first();
    const garee = await reprendre
      .waitFor({ state: 'visible', timeout: 3000 })
      .then(() => true)
      .catch(() => false);
    if (!garee) {
      // Plus rien à reprendre : on repart d'un écran neuf, le panneau ne survit pas au
      // rechargement.
      await page.goto('/sales-home');
      return;
    }

    await reprendre.click();
    const annuler = page.getByRole('button', { name: 'Annuler' });
    await expect(annuler).toBeVisible();
    await annuler.click();

    // Annuler une vente est un geste SOUMIS À PRIVILÈGE : joué sous un compte de caissier —
    // ce que font VTE-46 et VTE-47 — il ouvre une demande d'autorisation superviseur au lieu
    // de la confirmation habituelle. On renonce alors au ménage plutôt que de le forcer : ce
    // qui a été garé sous un autre compte se nettoiera sous ce compte-là.
    const confirmation = page.locator('.modal-content');
    const confirme = await confirmation
      .waitFor({ state: 'visible', timeout: 3000 })
      .then(() => true)
      .catch(() => false);
    const oui = confirmation.getByRole('button', { name: 'Oui' });
    if (!confirme || (await oui.count()) === 0) {
      await page.goto('/sales-home');
      return;
    }
    await oui.click();
    await expect(confirmation).toBeHidden();
  }
}

/**
 * Crée un produit jetable par le FORMULAIRE de l'application, et rend son libellé.
 *
 * Les parcours qui suppriment ou modifient un produit ont besoin d'une fiche dont personne
 * d'autre ne dépend : toucher à un produit du catalogue de démonstration déplacerait les
 * montants d'autres parcours, et supprimer un produit qui a des mouvements est de toute façon
 * refusé. On passe par l'écran plutôt que par la base : ce que le parcours crée, un
 * utilisateur pourrait le créer.
 *
 * Les huit champs renseignés sont exactement ceux que le formulaire exige (REF-01).
 */
export async function creerProduitJetable(page: Page, libelle: string, codeCip: string): Promise<void> {
  await page.goto('/produits/new');
  await expect(page.locator('#f_libelle')).toBeVisible();
  await page.locator('#f_codeCip').fill(codeCip);
  await chercherDansSelect(page, 'f_fournisseur', 'LABOREX', 'LABOREX');
  await page.locator('#f_libelle').fill(libelle);
  await page.locator('#f_costAmount').fill('1500');
  await page.locator('#f_regularUnitPrice').fill('2000');
  await choisirDansSelect(page, 'f_tva', '18');
  await chercherDansSelect(page, 'f_famille', 'HOMEO', 'HOMEOPATHIE');
  await chercherDansSelect(page, 'f_rayon', 'HOMEO', 'HOMEOPATHIE');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('heading', { name: 'Catalogue produits' })).toBeVisible();
}

/**
 * Filtre le catalogue produits sur un terme, et ATTEND que la liste ait suivi.
 *
 * La recherche part sur `Entrée`, mais la liste charge aussi d'elle-même à l'ouverture de
 * l'écran : une recherche lancée pendant ce premier chargement est écrasée par lui, et le
 * parcours travaille alors sur le catalogue entier en croyant l'avoir filtré — c'est ainsi
 * qu'on finit par éditer le premier produit venu. On relance donc jusqu'à ce que la première
 * ligne réponde au terme cherché.
 *
 * `attendu` sert quand on cherche par CODE : la ligne trouvée porte alors un libellé, pas le
 * code tapé.
 */
export async function chercherAuCatalogue(page: Page, terme: string, attendu = terme): Promise<void> {
  const champ = page.getByPlaceholder(/Rechercher \(CIP/);
  const premiere = page.locator('tbody tr').filter({ visible: true }).first();

  for (let essai = 0; essai < 4; essai++) {
    await champ.fill('');
    await champ.fill(terme);
    await champ.press('Enter');
    const trouve = await premiere
      .filter({ hasText: attendu })
      .waitFor({ state: 'visible', timeout: 3000 })
      .then(() => true)
      .catch(() => false);
    if (!trouve) {
      continue;
    }
    // Vérifier que le résultat TIENT : le chargement initial de la liste, parti avant la
    // recherche, revient parfois après elle et réaffiche le catalogue entier. Un parcours qui
    // enchaîne aussitôt travaille alors sur le premier produit venu, en croyant tenir le sien.
    // 1,2 s et non 400 ms : sous la charge d'une campagne, la réponse du chargement initial arrive
    // plus tard, et le parcours agissait alors sur le premier produit du catalogue entier.
    await page.waitForTimeout(1200);
    if (
      await premiere
        .filter({ hasText: attendu })
        .isVisible()
        .catch(() => false)
    ) {
      return;
    }
  }
  await expect(premiere).toContainText(attendu);
}

/**
 * Saisit un MONTANT dans un `app-input-number`, en remplaçant ce qu'il contenait.
 *
 * Le composant reformate à chaque frappe — espaces des milliers compris — et `fill` seul ne
 * remplace pas toujours la valeur : elle s'ajoute à celle déjà présente, et un champ
 * pré-rempli par un solde devient un montant à douze chiffres. On vide donc d'abord, on
 * vérifie que c'est vide, puis on frappe.
 */
export async function saisirMontant(page: Page, selecteur: string, montant: string): Promise<void> {
  const champ = page.locator(selecteur);
  await expect(champ).toBeVisible();
  await champ.click();
  await champ.fill('');
  await expect(champ).toHaveValue('');
  await champ.pressSequentially(montant, { delay: 40 });
}

/**
 * Cherche un produit sur l'écran de vente et retient la première suggestion.
 *
 * Deux précautions, chacune payée par un échec :
 *  1. **cliquer avant de saisir.** Le champ est un ng-select ; saisir sans l'avoir ouvert
 *     laisse la liste fermée et aucune suggestion n'apparaît jamais.
 *  2. **attendre la suggestion, pas un délai.** La recherche interroge le serveur ; cliquer
 *     sur `.ng-option` sans l'avoir vue arrive une fois sur trois sur une liste vide.
 */
/**
 * Lit le stock actuel d'un produit sur sa fiche, tel que le pharmacien le lit.
 *
 * <p>C'est la mesure qui permet de fermer la boucle d'un parcours : vendre, recevoir ou ajuster
 * doit se retrouver ici. Sans elle, un parcours ne peut affirmer que « l'écran est revenu au
 * panier vide » — ce qui reste vrai même si le stock n'a pas bougé.
 *
 * <p>La valeur est rendue par le pipe `number`, donc espacée par milliers et suivie de « u » :
 * on ne garde que les chiffres.
 */
export async function lireStockProduit(page: Page, libelle: string): Promise<number> {
  await page.goto('/produits');
  await chercherAuCatalogue(page, libelle);
  await page.locator('tbody tr').filter({ visible: true }).first().click();

  const valeur = page
    .locator('app-detail-field')
    .filter({ has: page.locator('.detail-field-label', { hasText: 'Stock actuel' }) })
    .locator('span')
    .last();
  await expect(valeur).toBeVisible();

  const texte = await valeur.innerText();
  const chiffres = texte.replace(/[^\d-]/g, '');
  expect(chiffres, `Stock illisible pour ${libelle} : « ${texte} »`).not.toBe('');
  return Number(chiffres);
}

/**
 * Ramène le stock RAYON d'un produit à `quantite` au moins, par un ajustement d'entrée passé comme l'écran
 * d'ajustement le passe (création puis validation, motif pris dans la liste) : le serveur tient ainsi les lots
 * et les mouvements, au lieu d'une écriture directe dans la base.
 *
 * <p>Les parcours de vente consomment le stock du jeu de démonstration d'une campagne à l'autre : sans ce
 * réassort, VTE-02 tombait sur la fenêtre « Stock en réserve » et VTE-49 sur un rayon vide (« 0/6 »).
 *
 * <p>Par défaut, ne descend jamais le stock : un rayon déjà assez fourni n'est pas touché. Avec `exactement`, le
 * rayon est ramené à `quantite` dans les deux sens — pour un parcours qui montre un manque précis (« 4/6 »).
 * Rend le stock rayon atteint.
 */
export async function assurerStockRayon(page: Page, libelle: string, quantite: number, exactement = false): Promise<number> {
  if (!page.url().startsWith('http')) {
    await page.goto('/');
  }
  const resultat = await page.evaluate(
    async ({ libelle, quantite, exactement }) => {
      const jeton = localStorage.getItem('pharma_smart_access_token');
      const entetes = { Authorization: `Bearer ${jeton}`, 'Content-Type': 'application/json' };
      const lireProduit = async (): Promise<{ id: number; totalQuantity: number } | undefined> => {
        const reponse = await fetch(`/api/produits/search?search=${encodeURIComponent(libelle)}&size=20&prixAchat=false`, {
          headers: entetes,
        });
        const produits: { id: number; libelle: string; totalQuantity: number }[] = await reponse.json();
        return produits.find(p => p.libelle.startsWith(libelle));
      };
      const produit = await lireProduit();
      if (!produit) {
        return { erreur: `produit introuvable : ${libelle}` };
      }
      const manque = quantite - (produit.totalQuantity ?? 0);
      if (manque === 0 || (manque < 0 && !exactement)) {
        return { stock: produit.totalQuantity };
      }
      const motifs: { id: number }[] = await (await fetch('/api/motif-ajsutements?size=50', { headers: entetes })).json();
      if (!motifs.length) {
        return { erreur: "aucun motif d'ajustement" };
      }
      const creation = await fetch('/api/ajustements', {
        method: 'POST',
        headers: entetes,
        body: JSON.stringify({ ajustements: [{ produitId: produit.id, qtyMvt: manque, motifAjustementId: motifs[0].id }] }),
      });
      if (!creation.ok) {
        return { erreur: `création de l'ajustement : HTTP ${creation.status} ${await creation.text()}` };
      }
      const ajustement = await creation.json();
      const validation = await fetch('/api/ajustements/save', {
        method: 'POST',
        headers: entetes,
        body: JSON.stringify({ ...ajustement, commentaire: 'Réassort de parcours e2e' }),
      });
      if (!validation.ok) {
        return { erreur: `validation de l'ajustement : HTTP ${validation.status} ${await validation.text()}` };
      }
      return { stock: (await lireProduit())?.totalQuantity ?? 0 };
    },
    { libelle, quantite, exactement },
  );
  expect(resultat.erreur, `réassort de ${libelle}`).toBeUndefined();
  if (exactement) {
    expect(resultat.stock, `stock rayon de ${libelle} après ajustement`).toBe(quantite);
  } else {
    expect(resultat.stock, `stock rayon de ${libelle} après réassort`).toBeGreaterThanOrEqual(quantite);
  }
  return resultat.stock!;
}

/**
 * Première journée vendue en remontant à partir de `depuis` (comprise), avec au moins `minimum` ventes au CA,
 * dans la limite de `jours` jours. Lue par l'indicateur de CA de l'accueil, qui compte les ventes elles-mêmes.
 *
 * <p>Viser « il y a sept jours » supposait une journée vendue : le jeu de démonstration a des trous (fermeture
 * du lundi, mais aussi des journées sans vente), et le journal s'ouvrait alors vide, à juste titre.
 */
export async function journeeVendue(page: Page, depuis: Date, minimum = 1, jours = 30): Promise<Date> {
  if (!page.url().startsWith('http')) {
    await page.goto('/');
  }
  const iso = (d: Date): string =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  for (let i = 0; i < jours; i++) {
    const jour = new Date(depuis.getFullYear(), depuis.getMonth(), depuis.getDate() - i);
    const ventes = await page.evaluate(async date => {
      const jeton = localStorage.getItem('pharma_smart_access_token');
      const reponse = await fetch(`/api/dashboard/ca?fromDate=${date}&toDate=${date}&categorieChiffreAffaire=CA`, {
        headers: { Authorization: `Bearer ${jeton}` },
      });
      const corps: { close?: { saleCount?: number } } = await reponse.json();
      return corps.close?.saleCount ?? 0;
    }, iso(jour));
    if (ventes >= minimum) {
      return jour;
    }
  }
  throw new Error(`aucune journée avec ${minimum} ventes dans les ${jours} jours précédant le ${iso(depuis)}`);
}

export async function chercherProduit(page: Page, libelle: string, choix = libelle): Promise<void> {
  const champ = page.locator('#produitbox');
  // Le critère est l'OUVERTURE de la liste, pas le focus. L'écran de vente donne lui-même le
  // focus au champ après la saisie d'un numéro de bon, mais sans ouvrir le ng-select : y
  // écrire alors ne déclenche aucune recherche, et la liste affiche « Aucun résultat » —
  // symptôme trompeur, qui fait croire à un catalogue vide. À l'inverse, cliquer une liste
  // déjà ouverte la referme. On regarde donc l'état réel du composant.
  const selecteur = page.locator('ng-select').filter({ has: champ }).first();
  const ouvrir = async () => {
    if (!(await selecteur.evaluate(element => element.classList.contains('ng-select-opened')))) {
      await champ.click();
    }
  };
  await ouvrir();
  await champ.fill(libelle);
  // `choix` désigne l'option à retenir quand le terme tapé en ramène plusieurs (boîte et unité) : la
  // recherche ne tolère ni la virgule ni le tiret d'un libellé complet.
  const suggestion = choix === libelle ? page.locator('.ng-option').first() : page.locator('.ng-option').filter({ hasText: choix }).first();
  // Une seconde chance : si la frappe n'a rien déclenché, on rouvre et on ressaisit plutôt
  // que d'échouer sur un composant qui n'a simplement pas reçu l'événement.
  try {
    await expect(suggestion).toContainText(choix, { timeout: 6000 });
  } catch {
    await champ.fill('');
    await ouvrir();
    await champ.fill(libelle);
    await expect(suggestion).toContainText(choix);
  }
  await suggestion.click();

  // Attendre le PANNEAU DE DÉTAIL du produit (prix, rayon, stock) : c'est son arrivée qui
  // réinitialise le champ quantité. Enchaîner sans l'attendre, c'est écrire une quantité que
  // l'écran effacera un instant plus tard — sans rien signaler.
  await expect(page.locator('#main-content')).toContainText(/Prix\s*:\s*[\d\s]*\d/);
}

/**
 * Ouvrir la session d'un AUTRE utilisateur que celui du `storageState`.
 *
 * Presque tous les parcours jouent avec le compte administrateur, chargé une fois pour toute
 * la campagne. Quelques-uns doivent pourtant montrer ce que voit — ou ce que ne peut pas
 * faire — un utilisateur ordinaire : c'est le cas des autorisations par clé de sécurité, qui
 * ne se déclenchent QUE pour un compte dépourvu du privilège. Les jouer en administrateur ne
 * montrerait rien du tout.
 *
 * Le jeton vit dans `localStorage` : le vider suffit à déconnecter, sans passer par le menu.
 * Le contexte du navigateur est propre à chaque test, le fichier de session partagé n'est
 * donc pas altéré pour les parcours suivants.
 */
export async function seConnecterEnTantQue(page: Page, login: string, motDePasse: string): Promise<void> {
  await page.goto('/login');
  await page.evaluate(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });
  await page.goto('/login');
  // Le formulaire est renvoyé une seconde fois si l'on est TOUJOURS sur la page de connexion
  // sans message d'erreur : le serveur de développement recompile parfois entre deux
  // parcours, la première soumission part alors dans le vide et la page se recharge, vide.
  // Un identifiant réellement refusé, lui, affiche son message et échoue tout de suite.
  for (let essai = 0; essai < 2; essai++) {
    await page.locator('[data-cy="username"]').fill(login);
    await page.locator('[data-cy="password"] input').fill(motDePasse);
    await page.locator('[data-cy="submit"]').click();
    await expect(page.locator('[data-cy="loginError"]'), `Connexion refusée pour « ${login} ».`).toBeHidden();
    const entre = await page
      .waitForURL(url => !/\/login/.test(url.toString()), { timeout: 15000 })
      .then(() => true)
      .catch(() => false);
    if (entre) {
      return;
    }
  }
  await expect(page, `Connexion sans effet pour « ${login} ».`).not.toHaveURL(/\/login/);
}

/**
 * Ouvre le JOURNAL DES VENTES sur la journée du jour.
 *
 * Le filtre de dates du journal est porté par un service partagé : un parcours qui remonte
 * dans le passé — pour montrer une vente ancienne — le laisse dans cet état pour tous les
 * suivants. Ceux qui viennent d'enregistrer une vente et la cherchent en tête de liste ne la
 * trouvent alors pas, et échouent sur un journal pourtant correct.
 *
 * On repose donc explicitement la journée courante avant de lire la première ligne.
 */
export async function ouvrirJournalDuJour(page: Page): Promise<void> {
  await page.goto('/sales-home/gestion');
  const aujourdhui = new Date();
  await saisirDate(page, 'fromDate', aujourdhui);
  await saisirDate(page, 'toDate', aujourdhui);
  await page.getByRole('button', { name: 'Rechercher' }).click();
  await expect(page.locator('tbody tr').filter({ visible: true }).first()).toBeVisible();
}

/**
 * Change le nombre de lignes par page d'un tableau.
 *
 * Le sélecteur du pied de tableau n'a pas d'identifiant — et ne peut pas en avoir : plusieurs
 * tableaux cohabitent sur certains écrans, et un même `id` répété rendrait le document
 * invalide. Il porte en revanche un nom accessible, qui suffit à le désigner.
 *
 * Utile aux parcours qui cherchent une ligne dans une liste longue : ouvrir la page en grand
 * vaut mieux que la parcourir page à page, où la ligne visée dépend du jeu de données.
 */
export async function choisirTaillePage(page: Page, taille: string): Promise<void> {
  // Le nom accessible est porté par le `ng-select` LUI-MÊME, pas par un descendant : un
  // filtre `has:` ne le trouve donc pas.
  const select = page.locator('ng-select[aria-label="Nombre de lignes par page"]').first();
  await expect(select).toBeVisible();
  await select.locator('input').first().focus();
  await select.locator('input').first().press('ArrowDown');
  await page.locator('.ng-option', { hasText: taille }).first().click();
  await expect(select).toContainText(taille);
}

/**
 * Saisit le montant remis en espèces, et VÉRIFIE qu'il est bien arrivé.
 *
 * Le champ est formaté au fil de la frappe : `fill()` sur un champ déjà renseigné concatène
 * la nouvelle valeur à l'ancienne, et un clic qui manque sa cible laisse le champ vide. Dans
 * les deux cas la vente part de travers — montant absurde d'un côté, proposition de vente
 * différée de l'autre, puisqu'un montant nul est inférieur au dû. Rien n'échoue franchement :
 * le parcours attend un écran vide qui ne vient jamais.
 */
export async function payerEnEspeces(page: Page, montant: string): Promise<void> {
  const champ = page.locator('#CASH');
  // `\\s?` et non `\s?` : dans un littéral de chaîne, `\s` se réduit à `s`, et le motif
  // attendait « 5s?000 » — il acceptait « 5000 » et « 5s000 », mais refusait « 5 000 », la
  // seule forme que le champ affiche une fois reformaté.
  const attendu = new RegExp(montant.replace(/(.)(?=(\d{3})+$)/g, '$1\\s?'));
  await expect(champ).toBeVisible();

  // Le champ se reformate à CHAQUE frappe et, sous la charge d'une campagne entière, il en
  // PERD : « 5000 » est arrivé « 5 » une fois, « 50 » une autre. Le montant tronqué reste un
  // montant valide — rien n'échoue franchement, la vente part simplement en différé faute de
  // couverture, et le parcours attend un écran qui ne viendra pas. On retape donc jusqu'à ce
  // que le champ porte bien la somme voulue, en ralentissant à chaque essai.
  for (let essai = 0; essai < 3; essai++) {
    await champ.click();
    // Vider par `fill('')` plutôt que par `Ctrl+A` puis `Suppr` : le champ se reformate à
    // chaque frappe, ce qui défait la sélection — la nouvelle valeur venait alors s'ajouter à
    // l'ancienne, et l'écran affichait des centaines de millions.
    await champ.fill('');
    await expect(champ).toHaveValue('');
    await champ.pressSequentially(montant, { delay: 40 + essai * 40 });
    const pose = await champ
      .inputValue()
      .then(valeur => attendu.test(valeur))
      .catch(() => false);
    if (pose) {
      return;
    }
  }
  await expect(champ).toHaveValue(attendu);
}

/**
 * Ouvre une cellule éditable d'un tableau et rend son champ de saisie.
 *
 * `app-editable-cell` bascule en saisie sur `(click)` et se referme sur `(focusout)`, `Entrée`
 * ou `Échap`. Un clic dont le focus est repris aussitôt par un autre élément laisse donc la
 * cellule sur sa valeur affichée, sans rien signaler : la saisie qui suit attend un champ qui
 * n'existe pas, jusqu'à l'expiration du test — 90 s perdues sur ce qui ressemble à un écran
 * bloqué. C'est ce qui faisait tomber VTE-49 au milieu d'une campagne alors qu'il passe seul.
 *
 * On réessaie donc le clic tant que l'éditeur ne s'ouvre pas, au lieu de tenir la première
 * tentative pour acquise.
 */
export async function ouvrirCelluleEditable(ligne: Locator, rang: number): Promise<Locator> {
  const champ = ligne.locator('input[type="number"]').first();
  for (let essai = 0; essai < 3; essai++) {
    await ligne.locator('app-editable-cell').nth(rang).click();
    const ouvert = await champ
      .waitFor({ state: 'visible', timeout: 2000 })
      .then(() => true)
      .catch(() => false);
    if (ouvert) {
      return champ;
    }
  }
  await expect(champ).toBeVisible();
  return champ;
}

/**
 * Traverse l'enchaînement de confirmations d'une entrée en stock.
 *
 * Finaliser une réception n'est pas un clic mais une SUITE de questions, dont la plupart ne se
 * posent que dans certains cas : écarts de prix au-delà du seuil (ACH-43), lignes jamais
 * saisies, rangement rayon → réserve à prévisualiser (ACH-46, ACH-75), reliquat des articles
 * non servis (ACH-08), impression des étiquettes (ACH-76). Un parcours qui attendrait une
 * boîte précise échouerait chez le voisin, dont le bon n'a ni écart ni manquant.
 *
 * D'où cette traversée par TITRE : on répond à ce qui se présente, dans l'ordre où ça se
 * présente, et on s'arrête quand plus rien ne s'affiche. `refus` nomme les titres auxquels
 * répondre « Non » — c'est ainsi qu'un parcours décline le reliquat quand un autre l'accepte.
 * `sarreterAvant` laisse au contraire une question OUVERTE : le parcours qui vient la
 * montrer la trouve à l'écran au lieu de la voir déjà refermée.
 */
export async function traverserConfirmations(
  page: Page,
  options: { refus?: RegExp[]; limite?: number; sarreterAvant?: RegExp } = {},
): Promise<string[]> {
  const refus = options.refus ?? [];
  const vus: string[] = [];
  // Deux formes de question se succèdent dans une finalisation : les confirmations
  // Oui / Non, et la proposition de rangement rayon → réserve, qui répond « Transférer vers
  // réserve » ou « Ignorer ». Ne reconnaître que la première laissait la traversée s'arrêter
  // devant la seconde, sans rien dire — et le reliquat qui la suit n'arrivait jamais.
  //
  // `:visible` est indispensable : une boîte refermée reste dans le DOM le temps de son
  // animation, et `.first()` la retrouvait au tour suivant — la traversée croyait alors
  // avoir déjà répondu à la question qui s'affichait.
  const boites = page.locator('.modal-content:visible').filter({
    has: page.getByRole('button', { name: /Oui|Ignorer/ }),
  });

  // L'impression des étiquettes s'ouvre désormais comme un FORMULAIRE (position de départ sur la
  // planche, boutons Annuler / Enregistrer) et non comme une question Oui / Non. Si le parcours
  // ne vient pas la montrer, on décline : annuler l'impression ne retient pas la réception.
  const etiquettes = page.locator('.modal-content:visible').filter({ hasText: /IMPRIMER LES ETIQUETTES/i });

  for (let i = 0; i < (options.limite ?? 6); i++) {
    if (
      await etiquettes
        .first()
        .isVisible()
        .catch(() => false)
    ) {
      if (options.sarreterAvant?.test('étiquettes')) {
        break;
      }
      await etiquettes.first().getByRole('button', { name: 'Annuler' }).click();
      await etiquettes
        .first()
        .waitFor({ state: 'hidden', timeout: 10000 })
        .catch(() => undefined);
    }
    const visible = await boites
      .first()
      .waitFor({ state: 'visible', timeout: 8000 })
      .then(() => true)
      .catch(() => false);
    if (!visible) {
      break;
    }
    const titre = (await boites.first().innerText()).replace(/\s+/g, ' ').trim();
    if (vus.includes(titre)) {
      // La même question deux fois de suite : le clic n'a pas porté, insister ne servirait
      // qu'à tourner en rond.
      break;
    }
    if (options.sarreterAvant?.test(titre)) {
      // La question attendue est là : on la laisse ouverte pour le parcours, qui a quelque
      // chose à en montrer.
      break;
    }
    vus.push(titre);
    // Le libellé du bouton porte son icône devant : « Oui » y devient " Oui". La
    // correspondance par sous-chaîne (le défaut de `getByRole`) le retrouve, un `exact` non.
    const accepte = !refus.some(r => r.test(titre));
    const rangement = await boites.first().getByRole('button', { name: 'Ignorer' }).count();
    const bouton = rangement ? (accepte ? /Transférer vers réserve/ : /Ignorer/) : accepte ? 'Oui' : 'Non';
    await boites.first().getByRole('button', { name: bouton }).click();
    // Ne pas attendre que CETTE boîte disparaisse : la suivante s'ouvre au même endroit et
    // le sélecteur la retrouverait aussitôt. On attend que le TEXTE change — ou que plus
    // aucune boîte ne reste.
    await page
      .waitForFunction(
        (precedent: string) => {
          const boite = Array.from(document.querySelectorAll('.modal-content')).find(el => (el as HTMLElement).innerText.includes('Oui'));
          if (!boite) {
            return true;
          }
          return (boite as HTMLElement).innerText.replace(/\s+/g, ' ').trim() !== precedent;
        },
        titre,
        { timeout: 20000 },
      )
      .catch(() => undefined);
  }
  return vus;
}

/**
 * Ouvre un bon de réception choisi sur son ÉTAT DE SAISIE, et rend sa référence.
 *
 * Les bons ne se valent pas, et la liste ne le dit pas : elle n'affiche que « En attente de
 * saisie » ou « Clôturé ». C'est le taux de service de l'entête, une fois le bon ouvert, qui
 * distingue les trois cas dont les parcours ont besoin :
 *
 *   - `'aucun'`   (0 %)          — rien n'a été compté : le bon sur lequel s'exercent la
 *                                  saisie ligne à ligne et « Tout valider » ;
 *   - `'partiel'` (entre 1 et 99) — compté, et le grossiste n'a pas tout servi : celui qui
 *                                  donne un reliquat à la finalisation ;
 *   - `'complet'` (100 %)         — compté et servi en entier : finalisable sans discussion.
 *
 * Les références sont relevées AVANT d'ouvrir quoi que ce soit : revenir à la liste la
 * recharge, et un rang ne désigne plus le même bon d'un passage à l'autre.
 */
/**
 * Références des bons de réception ouverts dont la finalisation DÉBORDERA le rayon, du plus
 * récent au plus ancien.
 *
 * La prévisualisation du rangement (modale « Répartition rayon ») n'apparaît que si au moins un
 * produit du bon a, dans le rayon, un stock supérieur à son `stock_maxi` — et un stock en
 * réserve, sans quoi il n'y a nulle part où ranger l'excédent. C'est exactement ce que calcule
 * `StockEntryServiceImpl.getPutawayPreview`, reproduit ici.
 *
 * Pourquoi la base, et non le premier bon de la liste : deux parcours réclament ce décor —
 * ACH-46 prévisualise puis IGNORE, ACH-75 prévisualise puis TRANSFÈRE — et tous deux
 * finalisaient le premier bon complet venu. Le premier passé clôturait donc celui qui
 * débordait, et le suivant héritait d'un bon ordinaire : sa modale ne s'ouvrait jamais, pour
 * une raison invisible dans son propre rapport. En demandant à la base, chacun prend un bon
 * qui porte le décor, et le bon clôturé par l'un ne peut plus être rendu à l'autre.
 *
 * Le TAUX DE SERVICE est reproduit lui aussi, et il ne se déduit pas des seules quantités : un
 * bon dont les seize lignes sont reçues en entier s'affiche à 6 %. L'écran ne compte une ligne
 * comme servie que si elle porte `is_updated` — la saisie a été faite — en plus d'une quantité
 * reçue au moins égale à la quantité commandée, et d'une quantité commandée non nulle
 * (`commande-received.component.ts`, `get tauxService`). Sans ce drapeau, la liste des candidats
 * ne contenait que des bons que l'écran refusait, et le helper les parcourait tous pour rien.
 *
 * Le helper revérifie malgré tout le taux à l'écran : c'est lui qui fait foi, la base ne sert
 * qu'à ne pas ouvrir vingt bons pour en trouver un.
 *
 * La fenêtre de CINQ MOIS n'est pas un ornement : faute de dates explicites, la liste des bons
 * s'en impose une (`buildSpecification` : `between(now − 5 mois, now)`). Un bon plus ancien est
 * donc absent de la liste ET introuvable par sa référence, sans un mot qui l'explique — la
 * recherche répond simplement « Aucun bon de livraison ».
 */
export function referencesBonsAvecExcedent(): string[] {
  const brut = lire(`
    WITH deborde AS (
      SELECT DISTINCT ol.commande_id
        FROM order_line ol
        JOIN fournisseur_produit fp ON fp.id = ol.fournisseur_produit_id
        JOIN stock_produit rayon ON rayon.produit_id = fp.produit_id AND rayon.storage_id =
             (SELECT id FROM storage WHERE storage_type = 'PRINCIPAL' AND magasin_id = 1 ORDER BY id LIMIT 1)
        JOIN stock_produit reserve ON reserve.produit_id = fp.produit_id AND reserve.storage_id =
             (SELECT id FROM storage WHERE storage_type = 'SAFETY_STOCK' AND magasin_id = 1 ORDER BY id LIMIT 1)
       WHERE rayon.stock_maxi > 0
         AND (COALESCE(rayon.qty_stock, 0) + COALESCE(rayon.qty_ug, 0)) > rayon.stock_maxi),
    taux AS (
      SELECT ol.commande_id,
             count(*) AS lignes,
             sum(CASE WHEN ol.is_updated
                       AND ol.quantity_requested > 0
                       AND COALESCE(ol.quantity_received, 0) >= ol.quantity_requested
                      THEN 1 ELSE 0 END) AS servies
        FROM order_line ol
       GROUP BY ol.commande_id)
    SELECT string_agg(r, ',' ORDER BY d DESC) FROM (
      SELECT c.receipt_reference AS r, c.order_date AS d
        FROM commande c
        JOIN deborde dd ON dd.commande_id = c.id
        JOIN taux t ON t.commande_id = c.id
       WHERE c.order_status = 'RECEIVED'
         AND c.receipt_reference IS NOT NULL
         AND c.order_date >= CURRENT_DATE - INTERVAL '5 months'
         AND t.servies = t.lignes) AS candidats`);
  return brut
    .split(',')
    .map(r => r.trim())
    .filter(r => /^BL\d+$/.test(r));
}

export async function ouvrirBonDeReception(page: Page, attendu: 'aucun' | 'partiel' | 'complet', candidats?: string[]): Promise<string> {
  const liste = page.locator('app-list-bons');
  const ecran = page.locator('app-commande-received');
  await expect(liste.locator('tbody tr').first()).toBeVisible();

  /** Le taux de service annoncé par l'écran, ou −1 s'il ne l'annonce pas. */
  const tauxAffiche = async (): Promise<number> => Number((await ecran.innerText()).match(/Taux service\s*:\s*(\d+)/)?.[1] ?? '-1');

  const convientAuTaux = (taux: number): boolean =>
    attendu === 'aucun' ? taux === 0 : attendu === 'complet' ? taux === 100 : taux > 0 && taux < 100;

  // Des bons DÉSIGNÉS sont cherchés un à un : c'est le cas quand le parcours a besoin d'un
  // décor que le taux de service ne dit pas, et qu'il est allé le chercher en base.
  //
  // Passer par la recherche et non par la liste visible : celle-ci est paginée et triée côté
  // serveur, et un bon ancien n'est pas sur la première page. Le cliquer à l'aveugle attendait
  // une ligne qui ne viendrait jamais, et le parcours mourait sur un dépassement de délai
  // dont rien ne disait qu'il s'agissait d'une question de pagination.
  if (candidats?.length) {
    const recherche = liste.getByPlaceholder('Référence, fournisseur…');
    for (const candidat of candidats) {
      await recherche.fill(candidat);
      await recherche.press('Enter');
      const ligne = liste.locator('tbody tr').filter({ hasText: candidat }).first();
      // `waitFor` et non `isVisible` : ce dernier ne patiente PAS — il photographie l'état
      // courant, et le délai qu'on lui passe est sans effet. Interrogé juste après la frappe,
      // il répondait « absente » sur une ligne qui paraissait un instant plus tard, et tous
      // les candidats étaient écartés d'affilée.
      const trouve = await ligne
        .waitFor({ state: 'visible', timeout: 10_000 })
        .then(() => true)
        .catch(() => false);
      if (!trouve) {
        continue;
      }
      await ligne.click();
      await expect(ecran).toBeVisible();
      if (convientAuTaux(await tauxAffiche())) {
        return candidat;
      }
      await page.getByRole('button', { name: 'Retour à la liste' }).click();
      await expect(liste.locator('tbody tr').first()).toBeVisible();
    }
    throw new Error(`Aucun des ${candidats.length} bon(s) désigné(s) n'est « ${attendu} » : ${candidats.join(', ')}.`);
  }

  const ouverts = await liste.locator('tbody tr').filter({ hasNotText: 'Clôturé' }).allInnerTexts();
  const references = ouverts.map(t => t.match(/BL\d+/)?.[0]).filter((r): r is string => !!r);
  expect(references.length, 'aucun bon de réception ouvert').toBeGreaterThan(0);

  for (const reference of references) {
    await liste.locator('tbody tr').filter({ hasText: reference }).first().click();
    await expect(ecran).toBeVisible();
    if (convientAuTaux(await tauxAffiche())) {
      return reference;
    }
    await page.getByRole('button', { name: 'Retour à la liste' }).click();
    await expect(liste.locator('tbody tr').first()).toBeVisible();
  }
  throw new Error(`Aucun bon de réception « ${attendu} » dans la liste : jeu de démonstration incomplet.`);
}

/**
 * Ajoute une ligne à la commande ouverte : produit, quantité, validation.
 *
 * Le geste tient en trois frappes à l'écran, mais il enchaîne deux composants qui ne
 * s'accordent pas d'eux-mêmes : la sélection du produit déclenche un déplacement du focus
 * vers le champ de quantité, quelques dizaines de millisecondes plus tard. Une quantité
 * saisie avant ce déplacement est effacée par lui, et l'entrée qui suit valide une ligne
 * vide — sans erreur, sans ligne, et sans rien qui l'explique dans le rapport.
 */
export async function ajouterLigneCommande(page: Page, produit: string, quantite: string): Promise<void> {
  await chercherDansSelect(page, 'produitbox', produit, produit);
  const qte = page.locator('input[placeholder="Qté"]');
  await expect(qte).toBeVisible();
  // Laisser le composant reprendre le focus AVANT de saisir : c'est lui qui décide quand.
  await expect(qte).toBeFocused({ timeout: 5000 });
  await qte.fill(quantite);
  await expect(qte).toHaveValue(quantite);
  await qte.press('Enter');
}

/**
 * Ouvre, dans le rapprochement, le détail d'un organisme dont au moins une facture reste à
 * régler — et rend le bouton « Régler » de cette facture.
 *
 * Les organismes ne se valent pas : celui qui vient en tête peut n'avoir que des factures
 * soldées, et le sien change au fil des campagnes comme des parcours qui règlent avant. Sans
 * cette recherche, un parcours de règlement tombait sur un organisme sans rien à régler, et
 * échouait sur l'absence d'un bouton — en laissant croire à un défaut de l'écran.
 */
export async function ouvrirFactureARegler(page: Page): Promise<Locator> {
  const lignes = page.locator('tbody tr').filter({ visible: true });
  const organismes = await lignes.count();

  for (let rang = 0; rang < Math.min(organismes, 8); rang++) {
    const detail = lignes.nth(rang).locator('button:has(.pi-eye)').first();
    if ((await detail.count()) === 0) {
      continue;
    }
    await detail.click();
    const regler = page.getByRole('button', { name: 'Régler' }).first();
    const present = await regler
      .waitFor({ state: 'visible', timeout: 4000 })
      .then(() => true)
      .catch(() => false);
    if (present) {
      return regler;
    }
  }
  throw new Error('Aucune facture à régler dans le rapprochement : jeu de démonstration incomplet.');
}

/** Rattache un client à la vente en cours (le panneau client n'apparaît qu'une fois la vente commencée). */
export async function rattacherUnClient(page: Page, recherche = 'KOUASSI'): Promise<void> {
  await page
    .locator('app-customer-overlay-panel')
    .filter({ visible: true })
    .first()
    .getByRole('button', { name: /Choisir un client|Changer le client/ })
    .click();
  await page.getByPlaceholder('Rechercher un client (nom, prénom)...').fill(recherche);
  const ligne = page.locator('app-customer-search-table tbody tr').filter({ visible: true }).first();
  await expect(ligne).toBeVisible();
  await ligne.click();
  await expect(page.getByRole('button', { name: 'Changer le client' }).first()).toBeVisible();
}

/**
 * Clôt la fenêtre « Ordonnance requise » quand elle s'ouvre à la finalisation : produit des
 * listes ou stupéfiant. Sans effet pour une vente qui n'en a pas besoin. Le prescripteur est créé
 * à la volée, sous un nom unique.
 */
export async function renseignerPrescripteurSiDemande(page: Page): Promise<void> {
  const modale = page.locator('.modal-content');
  const demande = await modale
    .filter({ hasText: 'Ordonnance requise' })
    .waitFor({ state: 'visible', timeout: 3000 })
    .then(() => true)
    .catch(() => false);
  if (!demande) {
    return;
  }
  await modale.locator('input[placeholder*="nouveau prescripteur"]').fill('ESSAI E2E ' + Date.now().toString().slice(-6));
  await modale.getByRole('button', { name: 'Créer' }).click();
  await modale.getByRole('button', { name: 'Valider' }).click();
  await expect(modale).toBeHidden();
}

/**
 * Ouvre le menu « Actions » (⋮) d'une ligne de tableau et rend le menu ouvert. Les actions de ligne des
 * factures et des avoirs n'y sont plus des boutons isolés : elles se lisent dans ce menu, rattaché au
 * `<body>`, donc hors de la ligne.
 */
export async function ouvrirMenuActions(page: Page, ligne: Locator): Promise<Locator> {
  await ligne.getByRole('button', { name: 'Actions' }).click();
  const menu = page.locator('.dropdown-menu.show');
  await expect(menu).toBeVisible();
  return menu;
}

/**
 * Première ligne dont le menu « Actions » propose `libelle`. Le menu ne propose que les actions permises à
 * la ligne (certifier, annuler…) : on ne peut plus filtrer les lignes sur la présence d'un bouton, il faut
 * ouvrir le menu pour le savoir. Au plus `max` lignes sont examinées.
 */
export async function trouverLigneAvecAction(page: Page, lignes: Locator, libelle: string | RegExp, max = 20): Promise<Locator> {
  const total = Math.min(await lignes.count(), max);
  for (let i = 0; i < total; i++) {
    const ligne = lignes.nth(i);
    if ((await ligne.getByRole('button', { name: 'Actions' }).count()) === 0) {
      continue;
    }
    const menu = await ouvrirMenuActions(page, ligne);
    const propose = await menu.getByRole('button', { name: libelle }).isVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    if (propose) {
      return ligne;
    }
  }
  throw new Error(`Aucune des ${total} premières lignes ne propose l'action « ${libelle} »`);
}

/**
 * Ouvre la fenêtre d'impression des étiquettes d'un article, depuis le catalogue, et rend la
 * modale.
 *
 * Le chemin n'est pas évident : l'action vit dans le menu « Actions » de la ligne, et non dans
 * la fiche. Quatre parcours la prennent — étiquette standard, étiquette de lot, réglette,
 * préparation magistrale — et le type se choisit DANS la fenêtre, pas avant de l'ouvrir.
 */
export async function ouvrirEtiquettesProduit(page: Page, libelle: string): Promise<Locator> {
  await page.goto('/produits');
  await chercherAuCatalogue(page, libelle);
  await page.locator('tbody tr').filter({ visible: true }).first().getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('button', { name: 'Imprimer étiquette' }).click();
  const modale = page.locator('.modal-content');
  await expect(modale).toContainText(/Imprimer étiquettes/i);
  return modale;
}
