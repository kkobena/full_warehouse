/**
 * Modèle de données du "Guide des fonctionnalités" (ex cahier de recette).
 *
 * Le document est entièrement piloté par le tableau `CAHIER_RECETTE` ci-dessous : ajouter un
 * module, une fonctionnalité (menu) ou un scénario ne demande aucune modification du composant
 * ni du template — c'est ce qui rend le document "évolutif". La hiérarchie affichée dans le menu
 * de gauche reprend directement `module -> fonctionnalite (menu) -> scénarios (sous-menu)`.
 *
 * L'inventaire ne se limite pas aux routes de premier niveau : plusieurs écrans regroupent
 * plusieurs fonctionnalités distinctes derrière des onglets (ex. `sales-management-home`,
 * `facturation-layout`, `finances-layout`, `comptabilite-layout`, `inventory-home`) ou des vues
 * maître-détail (ex. fiche produit, fiche client, fiche facture). Chaque onglet/panneau
 * significatif est listé comme une fonctionnalité à part pour ne pas les faire disparaître
 * derrière le seul écran conteneur.
 *
 * Ce document est orienté "mode d'emploi" : chaque scénario explique le besoin métier auquel il
 * répond, comment la fonctionnalité fonctionne concrètement, les étapes à suivre et le résultat
 * attendu — il ne porte plus de suivi de recette (pas de statut ni de commentaire de test).
 */

/**
 * Copie d'écran illustrant une étape, produite par la campagne Playwright.
 *
 * **Champ généré, jamais saisi à la main.** Les captures vivent dans
 * `e2e/captures/captures.json`, que `generate-cahier-recette-json.ts` fusionne dans le JSON
 * livré au backend. Les écrire ici condamnerait ce fichier — édité par les développeurs — à
 * recevoir un diff machine à chaque exécution de la campagne.
 *
 * Voir docs/PLAN-PLAYWRIGHT-E2E-ET-CAPTURES.md et e2e/README.md.
 */
export interface CaptureEcran {
  /** Numéro de l'étape illustrée, à partir de 1. */
  ordre: number;
  /** Chemin servi par l'application, ex. "content/captures/VTE-01/etape-1.jpg". */
  fichier: string;
  /** Reprise du texte de l'étape : la légende ne peut donc pas contredire le parcours joué. */
  legende: string;
  /** Empreinte SHA-256 générée, utilisée pour mutualiser uniquement les images identiques. */
  empreinte?: string;
}

export interface ScenarioRecette {
  /** Référence stable, ex. "VTE-01". */
  id: string;
  titre: string;
  /** Le besoin métier / problème auquel cette fonctionnalité répond. */
  besoin: string;
  /** Explication de fonctionnement : logique, règles, impacts (stock, caisse, comptabilité...). */
  fonctionnement: string;
  prerequis?: string;
  etapes: string[];
  resultatAttendu?: string;
  /** Masque ce scénario de l'affichage sans le supprimer du document. Défaut : false. */
  hidden?: boolean;
  /** Captures d'écran, injectées à la génération. Absent tant qu'aucune campagne n'a tourné. */
  captures?: CaptureEcran[];
}

export interface FonctionnaliteRecette {
  nom: string;
  description?: string;
  /**
   * Point d'entrée hors menu, écrit tel quel : « Écran de vente ▸ bouton « Voir les ventes en
   * attente » ». Pour tout ce qui est atteignable par la barre de navigation, préférer
   * `accesCode` — un libellé recopié ici ne suit pas les renommages.
   */
  acces?: string;

  /**
   * Code `nav_item` de l'entrée de menu, ex. « ventes.devis ». Le chemin complet
   * (« Barre de navigation ▸ Gestion Courante ▸ Ventes ▸ Proformas ») est reconstruit à
   * l'affichage depuis la base, via GET /api/nav/paths.
   *
   * C'est le code, et lui seul, qui est stable : les libellés se renomment depuis l'écran
   * d'administration et les entrées se déplacent. Un chemin recopié en dur devenait faux sans
   * que rien ne le signale — le lecteur cherchait alors un menu qui n'existait plus.
   *
   * ⚠ « Nouvelle Vente » et « Nouvelle Prévente » ne sont plus affichées (V1.9.5 les a
   * désactivées, V1.9.7 les a converties en actions masquées) : l'écran de vente s'ouvre par
   * le bouton « Nouvelle vente » des onglets de `ventes`.
   */
  accesCode?: string;

  /**
   * Suite du chemin à l'intérieur de l'écran, une fois le menu atteint : « bouton « Nouvelle
   * vente » ▸ onglet « Assurance » ». Ces éléments ne sont pas des entrées de menu, ils
   * restent donc littéraux.
   */
  accesSuffixe?: string;
  scenarios: ScenarioRecette[];
  /** Masque cette fonctionnalité (et tous ses scénarios) de l'affichage. Défaut : false. */
  hidden?: boolean;
  /**
   * Version du projet dans laquelle cette fonctionnalité a été livrée, ex. `"1.7.8"` —
   * alignée sur les migrations Flyway `V{version}__...sql` qui l'ont introduite.
   * Absente pour les fonctionnalités historiques, déjà présentes avant la mise en place
   * de ce suivi : ce n'est pas une garantie d'ancienneté, seulement l'absence
   * d'information.
   *
   * Permet de distinguer, dans l'affichage :
   * - une fonctionnalité **récente** : `version` renseignée, proche de la version
   *   courante de l'application ;
   * - une fonctionnalité **roadmap** : `roadmap: true`, pas encore livrée — `version`
   *   indique alors, si elle est connue, la version cible de livraison.
   */
  version?: string;
  /**
   * Fonctionnalité planifiée mais pas encore disponible dans l'application — à afficher
   * dans une section « Roadmap » distincte plutôt que comme fonctionnalité utilisable.
   * Défaut : false.
   */
  roadmap?: boolean;
}

export interface ModuleRecette {
  id: string;
  nom: string;
  icone: string;
  description: string;
  fonctionnalites: FonctionnaliteRecette[];
}

export const CAHIER_RECETTE: ModuleRecette[] = [
  {
    id: 'VTE',
    nom: 'Ventes & Point de vente',
    icone: 'fa-solid fa-cart-shopping',
    description:
      "Un point de vente rapide, sécurisé et connecté au stock : PharmaSmart fluidifie l'encaissement, prend en charge les ventes comptant, assurance et à crédit, protège les opérations sensibles et offre une traçabilité complète jusqu'aux retours, avoirs et clôtures de caisse.",
    fonctionnalites: [
      {
        nom: 'Vente au comptoir — construction du panier',
        accesCode: 'ventes',
        accesSuffixe: 'bouton « Nouvelle vente »',
        description:
          'Un parcours conçu pour réduire le temps d’attente au comptoir : recherche ou scan, tarification automatique, contrôle du stock, prise en charge tiers payant et encaissement dans un même écran.',
        scenarios: [
          {
            id: 'VTE-01',
            titre: 'Rechercher et ajouter un produit à la vente en cours',
            besoin: 'Retrouver un produit rapidement (nom, code-barres) et l’ajouter à la vente sans ressaisie.',
            fonctionnement:
              'La recherche interroge le référentiel produit par désignation ou code-barres/scanner, et propose une liste déroulante : on retient un produit en cliquant la suggestion, ou en la choisissant aux flèches puis en appuyant sur Entrée. Le produit retenu s’affiche avec son prix, et le curseur passe alors tout seul au champ « Quantité », déjà rempli à 1. La quantité se valide par la touche Entrée ou par le bouton « Ajouter au panier » — c’est ce geste, et lui seul, qui crée la ligne. Le prix net (après remise éventuelle) est calculé et figé sur la ligne dès l’ajout. Deux touches font gagner du temps : F2 ramène le curseur à la recherche produit, F3 au champ quantité.',
            prerequis:
              'Aucun. Un stock insuffisant n’interdit pas la vente : PharmaSmart propose alors, selon le cas, un transfert depuis la réserve, un déconditionnement, ou un forçage réservé aux utilisateurs habilités (voir les fiches correspondantes).',
            etapes: [
              'Rechercher le produit par nom ou scanner son code-barres',
              'Retenir la suggestion voulue (clic, ou flèches puis Entrée) : le prix s’affiche et le curseur passe à la quantité',
              'Saisir la quantité par-dessus la valeur proposée',
              'Valider par Entrée ou par le bouton « Ajouter au panier »',
            ],
            resultatAttendu:
              'La ligne apparaît dans le panier avec son prix net, sa quantité et son total, et le curseur revient à la recherche produit pour l’article suivant.',
          },
          {
            id: 'VTE-74',
            titre: 'Retrouver un article au comptoir par un code mémorisé',
            besoin:
              'Scanner la boîte telle qu’elle arrive — avec le code du fabricant ou celui du grossiste — et trouver l’article, sans avoir à le chercher par son nom.',
            fonctionnement:
              'La recherche du comptoir interroge les codes de la fiche fournisseur et l’EAN laboratoire, puis les codes alternatifs mémorisés sur l’article. Un code alternatif compte autant qu’un code de la fiche : l’article remonte en tête, comme s’il avait toujours porté ce code. C’est l’apprentissage fait à la réception qui sert ici — un code retenu une fois sur un carton sert à toutes les ventes suivantes.',
            prerequis: 'Un code alternatif a déjà été mémorisé pour l’article.',
            etapes: ['Ouvrir l’écran de vente', 'Saisir le code de la boîte dans la recherche produit', 'Retenir l’article proposé'],
            resultatAttendu: 'L’article est trouvé par son code alternatif et son prix s’affiche, sans aucune recherche par le nom.',
          },
          {
            id: 'VTE-02',
            titre: 'Modifier la quantité ou supprimer une ligne du panier',
            besoin: 'Corriger une erreur de saisie avant l’encaissement (mauvaise quantité, produit ajouté par erreur).',
            fonctionnement:
              'Tant que la vente n’est pas validée, chaque ligne du panier reste modifiable ou supprimable individuellement. La cellule « Quantité » est éditable AU CLIC — rien ne l’annonce à l’écran : un clic dessus la transforme en champ de saisie. La nouvelle quantité se valide par la touche Entrée ; c’est ce geste, et lui seul, qui recalcule le total de la ligne et le net à encaisser. Quitter la cellule sans appuyer sur Entrée laisse la ligne inchangée — la valeur affichée dans un champ non validé ne veut rien dire. La quantité est refusée si elle dépasse le stock disponible, sauf forçage par un utilisateur habilité. La suppression, elle, passe par le bouton « Supprimer » de la ligne, suivi d’une confirmation ; si le caissier connecté n’a pas le privilège « Suppression de produit », une demande d’autorisation superviseur s’intercale et rien n’est supprimé tant qu’elle n’est pas accordée.',
            etapes: [
              'Cliquer la cellule « Quantité » de la ligne à corriger : elle bascule en champ de saisie',
              'Saisir la nouvelle quantité et la valider par la touche Entrée — le total de la ligne et le net à encaisser se recalculent',
              'Pour retirer l’article, cliquer le bouton « Supprimer » de sa ligne, puis confirmer',
            ],
            resultatAttendu:
              'Le panier et le total reflètent la correction — quantité validée par Entrée, ou ligne retirée après confirmation — sans impact sur le stock avant validation de la vente.',
          },
          {
            id: 'VTE-03',
            titre: 'Vente avec remise sur grille produit',
            besoin: 'Appliquer la politique commerciale de l’officine sans calcul manuel, source d’erreur.',
            fonctionnement:
              'La remise est choisie par le caissier sur la vente en cours : le bouton « Remise », en haut du panier, ouvre la liste des grilles disponibles avec leur taux (les touches F8 ou Alt+R l’ouvrent sans la souris). Le produit porte un code remise, et la grille associe à ce code deux taux — l’un pour les ventes hors ordonnance, l’autre pour les ordonnancées. Deux produits d’une même vente peuvent donc être remisés différemment. Le prix net de la ligne est recalculé à partir du prix catalogue et du taux applicable. Une fois posée, la remise s’affiche en pastille « Remise : … » au-dessus du panier, avec un crayon pour la remplacer et une croix pour la retirer.',
            prerequis: 'Une grille de remise est configurée et les produits portent un code remise.',
            etapes: [
              'Ajouter au panier un produit portant un code remise',
              'Appliquer la grille de remise à la vente',
              'Contrôler le montant remisé avant d’encaisser',
            ],
            resultatAttendu: 'Le montant remisé est déduit du total, affiché distinctement, et le net à encaisser en tient compte.',
          },
          {
            id: 'VTE-62',
            titre: 'Retirer la remise appliquée à la vente en cours',
            besoin:
              'Revenir sur une remise accordée par erreur, ou à laquelle le client n’a finalement pas droit, sans défaire le panier ni recommencer la vente.',
            fonctionnement:
              'Tant que la vente n’est pas encaissée, la remise reste réversible. La pastille « Remise : … », au-dessus du panier, porte deux boutons : le crayon remplace la grille par une autre, la croix retire la remise. Le retrait demande confirmation — « Voulez-vous vraiment supprimer la remise appliquée ? » — puis chaque ligne reprend son prix catalogue et le net à encaisser remonte d’autant. Le geste existe aussi au clavier : Alt+Maj+R. Si le caissier connecté n’a pas le privilège de remise, une demande d’autorisation superviseur s’intercale (voir la fiche correspondante).',
            prerequis: 'Une remise est appliquée à la vente en cours, qui n’est pas encore encaissée.',
            etapes: [
              'Repérer la pastille « Remise » au-dessus du panier',
              'Cliquer la croix « Supprimer la remise » (ou Alt+Maj+R)',
              'Confirmer la suppression',
            ],
            resultatAttendu:
              'La pastille de remise disparaît, les lignes retrouvent leur prix catalogue et le montant à encaisser est recalculé sans remise.',
          },
          {
            id: 'VTE-04',
            titre: 'Vente avec prise en charge assurance / tiers payant',
            besoin: 'Vendre à un patient assuré en ne lui facturant que sa part, le solde étant à récupérer auprès du tiers payant.',
            fonctionnement:
              'Recherchez l’assuré dans l’onglet Assurance puis appuyez sur Entrée. Selon le résultat, l’assuré est soit sélectionné automatiquement,si plusieurs résultats existent, choisissez le bon assuré dans la liste. Si aucun assuré n’est trouvé, l’application propose de créer le client. Une fois l’assuré sélectionné, son matricule ainsi que le taux de prise en charge de son organisme s’affichent dans le bandeau',
            prerequis: 'Client affilié à un tiers payant, produits éligibles à la prise en charge.',
            etapes: [
              'Ouvrir l’onglet « Assurance » et saisir le nom ou le matricule dans le champ « Rechercher un client assuré »',
              'Valider la recherche par la touche Entrée : un seul assuré trouvé est retenu automatiquement ; s’ils sont plusieurs, désigner le bon au matricule dans la fenêtre « CLIENTS ASSURÉS » (double-clic sur sa ligne)',
              'Saisir le numéro de bon de l’organisme et valider par Entrée : le curseur revient à la recherche produit',
              'Ajouter les produits : la part assurance et la part patient s’affichent à côté du total',
              'Encaisser la seule part patient',
            ],
            resultatAttendu:
              'Le ticket distingue la part prise en charge et la part patient ; la créance tiers payant est constituée pour la facturation.',
          },
          {
            id: 'VTE-50',
            titre: 'Plafonner la prise en charge au droit restant du bénéficiaire',
            besoin:
              'Empêcher qu’un bénéficiaire consomme au-delà du droit que son tiers payant lui accorde, plutôt que de facturer une part qui serait ensuite rejetée.',
            fonctionnement:
              'Deux plafonds s’appliquent dans l’ordre. Le plafond mensuel du bénéficiaire est confronté à ce qu’il a déjà consommé dans le mois, et la prise en charge est ramenée au reliquat ; le plafond journalier borne ensuite ce qui reste. La vente n’est pas bloquée : la part qui dépasse revient au bénéficiaire, qui la règle immédiatement au comptoir, et un avertissement nomme l’organisme et le montant pris en charge.',
            prerequis: 'Bénéficiaire dont la consommation du mois approche le plafond accordé par son tiers payant.',
            etapes: [
              'Sélectionner un bénéficiaire dont le droit du mois est presque épuisé',
              'Constituer une vente qui dépasse son reliquat',
              'Constater que la prise en charge vaut le reliquat, et non un pourcentage de la vente',
              'Lire l’avertissement : il nomme l’organisme et le montant pris en charge',
            ],
            resultatAttendu:
              'La prise en charge vaut exactement le droit restant du bénéficiaire, la différence passe à sa charge et se règle au comptoir, et un avertissement nommant l’organisme et le montant pris en charge l’explique au caissier.',
          },
          {
            id: 'VTE-53',
            titre: 'Appliquer le tarif négocié d’un produit pour le tiers payant du client',
            besoin:
              'Calculer la prise en charge sur la base du tarif réellement négocié avec le tiers payant pour ce produit, plutôt que sur le prix catalogue standard, quand un tel tarif existe.',
            fonctionnement:
              'Quand un ou plusieurs prix de référence sont définis pour le produit vendu et le tiers payant du client, le plus bas des montants fixes (hors pourcentage) sert de base de calcul à la place du prix catalogue ; un prix de référence peut aussi porter un taux de remboursement propre qui remplace le taux habituel du tiers payant pour ce produit précis.',
            prerequis: 'Un prix de référence est défini pour ce produit et ce tiers payant.',
            etapes: [
              'Vendre à un client dont le tiers payant a un tarif négocié sur un produit de la vente',
              'Vérifier la base de calcul et le taux appliqués sur la ligne',
            ],
            resultatAttendu:
              'La part assurance de la ligne est calculée sur le tarif négocié (et son taux propre s’il en porte un) plutôt que sur le prix catalogue et le taux standard du tiers payant.',
          },
          {
            id: 'VTE-05',
            titre: 'Sélectionner le mode de paiement et encaisser',
            besoin:
              'Clôturer la vente avec le moyen de paiement réellement utilisé par le client, y compris lorsqu’il partage son règlement entre deux moyens.',
            fonctionnement:
              'Le panier terminé, on passe au règlement sans la souris : lorsque le curseur est dans le champ de recherche, appuyer sur Entrée amène le curseur au premier mode de règlement (la touche F7 fait la même chose à tout moment). La vente peut être réglée avec un seul mode parmi ceux configurés (espèces, carte bancaire, chèque, virement ou mobile money : Orange Money, Wave, Moov Money, MTN Mobile Money), ou combiner au maximum deux modes différents. Lors d’un paiement mixte, le reste à payer est recalculé et proposé sur le second mode. L’encaissement se valide de trois façons équivalentes : Entrée depuis le champ du montant, clic sur le bouton « Finaliser », ou touche F9. La validation fige la vente : montant, lignes et règlements ne sont plus modifiables ensuite ; seuls une annulation ou un retour peuvent la corriger a posteriori. Le stock n’est décrémenté qu’à cet instant ; s’il est devenu insuffisant entre-temps, l’encaissement est rejeté.',
            prerequis: 'Caisse ouverte.',
            etapes: [
              'Quitter la recherche produit pour le règlement : Entrée sur un champ de recherche vide, ou touche F7',
              'Saisir le montant reçu sur le mode de règlement utilisé (deux modes au maximum)',
              'Valider par Entrée, par le bouton « Finaliser » ou par la touche F9',
            ],
            resultatAttendu:
              'La vente est enregistrée, le stock décrémenté, le panier se vide pour le client suivant et un ticket de caisse est imprimable.',
          },
          {
            id: 'VTE-60',
            titre: 'Laisser le solde d’une vente comptant en différé',
            besoin:
              'Servir un client qui ne peut pas — ou ne veut pas — tout régler au comptoir, sans lui refuser ses médicaments ni perdre la trace de ce qu’il doit.',
            fonctionnement:
              'Le différé ne se choisit pas : il se propose. Dès que le montant versé est inférieur au dû — y compris zéro —, la validation ouvre une fenêtre qui rappelle le montant dû, le montant versé et le reste à payer, et demande si ce reste part en différé. Accepter ouvre la fenêtre « SÉLECTION CLIENT — Vente différée » : le curseur est déjà dans le champ de recherche, la liste se met à jour dès le deuxième caractère saisi — il n’y a pas de touche à presser ni de bouton « Rechercher » —, et l’on désigne le client en cliquant sa ligne (ou le bouton vert en bout de ligne). Un bouton « Nouveau client » permet de le créer sur place s’il est inconnu. Reste à motiver le différé : le commentaire est obligatoire. La vente est alors enregistrée, le stock décrémenté, et le reste vient grossir le compte différé du client, où il sera réglé plus tard.',
            prerequis: 'Caisse ouverte.',
            etapes: [
              'Constituer la vente et saisir un règlement inférieur au montant dû',
              'Valider : l’écran annonce le reste à payer et propose le différé',
              'Désigner le client qui portera la créance',
              'Motiver le différé et valider',
            ],
            resultatAttendu:
              'La vente est enregistrée avec son règlement partiel, et le reste à payer alimente le compte différé du client désigné.',
          },
          {
            id: 'VTE-55',
            titre: 'Calculer automatiquement le reste à payer et la monnaie à rendre',
            besoin: 'Accélérer l’encaissement en espèces ou mixte et éviter les erreurs de calcul de rendu de monnaie au comptoir.',
            fonctionnement:
              'À chaque montant saisi, PharmaSmart recalcule le total payé et le reste à couvrir. Pour les espèces, le montant remis par le client est conservé séparément du montant encaissé et la monnaie exacte est calculée automatiquement ; la monnaie affichée applique la règle d’arrondi de caisse configurée dans l’écran de paiement.',
            etapes: [
              'Ouvrir l’encaissement d’une vente',
              'Saisir le montant remis en espèces',
              'Ajouter si besoin un second mode pour le solde',
              'Vérifier la monnaie proposée',
            ],
            resultatAttendu:
              'Le reste à payer, la répartition entre les modes et la monnaie à rendre sont recalculés sans addition manuelle.',
          },
          {
            id: 'VTE-56',
            titre: 'Sécuriser et justifier les règlements non espèces',
            besoin: 'Retrouver la preuve d’un paiement par carte, chèque ou virement en cas de contrôle ou de réclamation.',
            fonctionnement:
              'Le mode de règlement se change sur la ligne de paiement elle-même : un bouton dédié remplace le mode en place par un autre, sans défaire la vente. Dès que le règlement utilise la carte bancaire, le chèque ou le virement, un bloc « Informations complémentaires » s’ouvre et la RÉFÉRENCE devient obligatoire — la validation est refusée sans elle, panier intact. La banque et le lieu, facultatifs, complètent la preuve de paiement.',
            prerequis: 'Le règlement contient un mode carte bancaire, chèque ou virement.',
            etapes: [
              'Changer le mode de règlement pour un mode non espèces',
              'Tenter de valider sans référence : la vente est refusée',
              'Renseigner la référence bancaire et, si utile, la banque et le lieu',
              'Valider',
            ],
            resultatAttendu:
              'Un règlement non espèces sans référence est refusé, la vente restant en l’état ; une fois la référence saisie, la vente est enregistrée avec ses informations de paiement.',
          },
          {
            id: 'VTE-06',
            titre: 'Réimprimer un ticket de caisse',
            besoin: 'Redonner un ticket à un client qui l’a perdu, ou en conserver un second exemplaire.',
            fonctionnement:
              'Le ticket est régénéré à l’identique depuis la vente déjà enregistrée (numéro de transaction), sans recréer ni modifier la vente.',
            prerequis: 'La vente existe et est retrouvable par son numéro de transaction.',
            etapes: ['Rechercher la vente', 'Lancer la réimpression du ticket'],
            resultatAttendu: 'Le ticket réimprimé est identique à l’original.',
          },
          {
            id: 'VTE-41',
            titre: 'Forcer une vente malgré un stock insuffisant',
            besoin:
              'Ne pas renvoyer un client parce que le rayon est vide : il paie aujourd’hui ce qu’il emportera après le prochain réapprovisionnement, et l’officine garde trace de ce qu’elle lui doit.',
            fonctionnement:
              'Quand la quantité saisie dépasse le stock, l’application demande ce qui se passe au comptoir. Avec « Le client sera livré plus tard », la quantité servie reste bornée au stock disponible et le manquant part en avoir client à la clôture, ce qui exige un client identifié. Le stock descend de toute la quantité demandée et peut devenir négatif : c’est la marchandise que l’officine doit au client.',
            prerequis:
              'L’utilisateur dispose du privilège de forçage de stock ; le stock du produit ne couvre pas la quantité demandée, réserve comprise.',
            etapes: [
              'Ajouter un produit en quantité supérieure au stock disponible',
              'Choisir « Le client sera livré plus tard » dans la question posée',
            ],
            resultatAttendu:
              'La quantité servie reste bornée au stock réel, l’écart part en avoir client à la clôture, et l’encaissement exige un client identifié.',
          },
          {
            id: 'VTE-63',
            titre: 'Vendre un produit présent en rayon malgré un stock affiché insuffisant',
            besoin:
              'Servir le client quand les boîtes sont bien en rayon mais que le stock affiché l’ignore (réception mal saisie, retour non enregistré), sans créer d’avoir fictif ni exiger de client.',
            fonctionnement:
              'Quand la quantité saisie dépasse le stock, l’utilisateur choisit « Le produit est en rayon, la machine se trompe ». Toute la quantité est servie, sans avoir, comme une vente ordinaire. À l’encaissement, un ajustement d’entrée au motif « Régularisation constatée à la vente » corrige le stock ; il est daté, attribué et visible dans l’historique des ajustements. L’option n’est proposée qu’aux utilisateurs disposant du privilège de régularisation.',
            prerequis:
              'L’utilisateur dispose du privilège de régularisation du stock à la vente ; le stock affiché du produit est inférieur à la quantité demandée.',
            etapes: [
              'Ajouter un produit en quantité supérieure au stock affiché',
              'Choisir « Le produit est en rayon, la machine se trompe »',
              'Encaisser la vente',
              'Ouvrir l’historique des ajustements',
            ],
            resultatAttendu:
              'Le client repart servi, sans avoir ni client obligatoire ; l’historique des ajustements montre une entrée au motif « Régularisation constatée à la vente ».',
          },
          {
            id: 'VTE-42',
            titre: 'Transférer du stock réserve vers le rayon pendant la vente',
            besoin:
              'Vendre un produit dont le rayon est vide mais dont la réserve est approvisionnée, sans interrompre la vente pour aller réassortir manuellement.',
            fonctionnement:
              'Si le stock rayon est insuffisant mais que la réserve dispose de la quantité manquante, un transfert réserve → rayon est proposé avant de poursuivre l’ajout du produit à la vente.',
            prerequis: 'Le stock rayon est insuffisant ; le stock réserve couvre le manque.',
            etapes: ['Ajouter un produit dont le stock rayon est insuffisant', 'Accepter le transfert proposé depuis la réserve'],
            resultatAttendu:
              'La quantité manquante est transférée de la réserve au rayon, puis le produit est ajouté normalement à la vente.',
          },
          {
            id: 'VTE-43',
            titre: 'Déconditionner automatiquement un produit en rupture d’unités pendant la vente',
            besoin:
              'Vendre à l’unité un produit dont le stock "unité" est épuisé mais dont le carton/la boîte parente est disponible, sans interrompre la vente pour aller déconditionner manuellement.',
            fonctionnement:
              'Si le stock du produit unitaire est insuffisant mais que le produit conditionné parent (carton/boîte) a du stock, un déconditionnement automatique est proposé ; une fois accepté, l’ajout du produit à la vente reprend.',
            prerequis: 'Le stock du produit unitaire est insuffisant ; le produit conditionné parent a du stock.',
            etapes: ['Ajouter un produit unitaire en rupture', 'Accepter le déconditionnement automatique proposé'],
            resultatAttendu:
              'Le produit conditionné parent est déconditionné pour couvrir le manque, puis le produit est ajouté à la vente.',
          },
          {
            id: 'VTE-44',
            titre: 'Ajouter ou retirer un tiers payant complémentaire sur une vente',
            besoin:
              'Prendre en compte un client couvert par deux organismes à la fois (assurance principale + mutuelle complémentaire), la seconde prenant en charge tout ou partie du reste à charge de la première.',
            fonctionnement:
              "Les organismes d'un assuré viennent de sa fiche client : le sélectionner au comptoir les charge tous, chacun avec son rang (RO, RC1) et son taux, et chacun réclame son propre numéro de bon. La vente reste modifiable : un complémentaire peut en être retiré — le client ne présente pas sa mutuelle, sa carte est expirée — et rajouté ensuite parmi ceux de sa fiche. Chaque organisme prend son pourcentage du TOTAL de la vente : les taux ne se cascadent pas, et la part patient est le complément de leur somme.",
            prerequis: 'Le client est affilié à au moins deux tiers payants (principal et complémentaire).',
            etapes: [
              "Sélectionner l'assuré : ses deux organismes se chargent avec leurs taux",
              'Constituer la vente et lire la répartition entre les deux organismes et le patient',
              'Retirer le complémentaire et constater la part patient qui augmente',
              'Rajouter le complémentaire depuis la liste des organismes du client',
            ],
            resultatAttendu:
              'La vente porte une créance par organisme retenu, et la part patient suit immédiatement chaque ajout ou retrait.',
          },
          {
            id: 'VTE-59',
            titre: 'Vendre à un assuré couvert à 100 % par trois organismes',
            besoin: "Servir un assuré dont les organismes couvrent l'intégralité de l'achat, sans rien lui faire payer au comptoir.",
            fonctionnement:
              "Le cumul des taux d'un assuré ne peut dépasser 100 %. Lorsqu'il les atteint, la totalité de la vente se répartit entre les organismes, chacun selon son taux, et « À ENCAISSER » tombe à zéro : la caisse n'est pas sollicitée, mais l'officine porte trois créances distinctes jusqu'à leur facturation.",
            prerequis: 'Le client est affilié à trois tiers payants dont les taux cumulent 100 %.',
            etapes: [
              "Sélectionner l'assuré : ses trois organismes se chargent avec leurs taux",
              'Saisir un numéro de bon par organisme, puis constituer la vente',
              'Vérifier que les trois parts couvrent le total et que rien ne reste à encaisser',
            ],
            resultatAttendu:
              'Les trois parts se répartissent le total de la vente, le montant à encaisser est nul, et la vente est finalisée sans mouvement de caisse.',
          },
          {
            id: 'VTE-61',
            titre: 'Créer un assuré sans quitter la vente',
            besoin:
              'Servir un assuré qui se présente pour la première fois, sans le renvoyer au fichier client ni abandonner la vente en cours.',
            fonctionnement:
              "Le bouton de création jouxte la recherche d'assuré, sur les écrans de vente assurance et carnet : on cherche le client, on ne le trouve pas, on le crée. Le formulaire demande l'identité, l'organisme, le numéro d'adhérent et le taux ; à l'enregistrement, le client est immédiatement rattaché à la vente avec sa couverture, et la saisie reprend au numéro de bon.",
            prerequis: 'Caisse ouverte.',
            etapes: [
              "Chercher l'assuré, constater qu'il est inconnu, ouvrir la création",
              'Renseigner son identité, son organisme, son matricule et son taux',
              'Enregistrer et vérifier que la vente porte le nouvel assuré et sa couverture',
            ],
            resultatAttendu:
              'Le client est créé, rattaché à la vente en cours avec son organisme et son taux, et reste disponible pour les ventes suivantes.',
          },
          {
            id: 'VTE-45',
            titre: 'Afficher le total à payer sur l’écran client',
            besoin:
              'Permettre au client de suivre en temps réel le montant de sa vente et le rendu de monnaie, sans avoir à se pencher sur l’écran du caissier.',
            fonctionnement:
              'Un second écran orienté client affiche le montant total à payer pendant la saisie du paiement, et se réinitialise automatiquement au début de chaque nouvelle vente.',
            prerequis: 'Un écran client (afficheur secondaire) est connecté au poste de caisse.',
            etapes: ['Saisir le paiement d’une vente', 'Vérifier l’affichage du montant sur l’écran client'],
            resultatAttendu:
              'Le montant affiché sur l’écran client correspond exactement au total de la vente en cours, et se réinitialise à la vente suivante.',
            // Masqué : l'écran client est un SECOND AFFICHEUR physique, branché au poste de
            // caisse. Rien ne s'en voit dans le navigateur du poste principal — une capture
            // montrerait l'écran du pharmacien, pas celui du client.
            hidden: true,
          },
          {
            id: 'VTE-77',
            titre: 'Vendre dans une unité de gestion sur le stock de l’unité',
            besoin:
              'Encaisser à la parapharmacie sans jamais engager le stock de l’officine, et sans que le vendeur ait à se demander lequel il consulte.',
            fonctionnement:
              'Chaque magasin tient son stock. Au comptoir, la recherche montre les quantités du magasin où l’on est connecté : le même article peut afficher trente unités à la parapharmacie et quatre à l’officine. Ce qui est encaissé sort du stock de l’unité.',
            prerequis: 'Un compte affecté à une unité de gestion, et un article tenu dans les deux magasins.',
            etapes: [
              'Ouvrir une session avec un compte de l’unité de gestion',
              'Ouvrir l’écran de vente',
              'Rechercher un article de parapharmacie et lire son stock',
            ],
            resultatAttendu: 'La quantité affichée est celle de l’unité de gestion, et non celle de l’officine.',
          },
        ],
      },
      {
        nom: 'Sécurité et autorisations de caisse',
        accesCode: 'ventes',
        accesSuffixe: 'bouton « Nouvelle vente » (contrôles déclenchés depuis l’écran de vente)',
        description:
          'Des contrôles ciblés protègent les opérations les plus exposées à la fraude, sans ralentir les utilisateurs habilités. Ils s’appliquent aux ventes comptant, assurance et carnet.',
        scenarios: [
          {
            id: 'VTE-46',
            titre: 'Demander une autorisation superviseur pour supprimer une ligne de vente',
            besoin:
              'Empêcher un caissier non habilité de faire disparaître une ligne de vente sans contrôle, un point sensible pour la fraude en caisse.',
            fonctionnement:
              'Si le caissier connecté n’a pas le privilège de suppression de ligne, une demande d’autorisation s’affiche : la suppression n’est exécutée qu’après saisie d’un code valide par un utilisateur habilité.',
            prerequis: 'L’utilisateur connecté n’a pas le privilège de suppression de ligne.',
            etapes: [
              'Tenter de supprimer une ligne de la vente en cours',
              'Saisir le code d’un utilisateur habilité dans la demande d’autorisation',
            ],
            resultatAttendu:
              'La ligne n’est supprimée qu’après validation du code d’un utilisateur habilité ; sans autorisation valide, la suppression est refusée.',
          },
          {
            id: 'VTE-47',
            titre: 'Demander une autorisation superviseur pour appliquer ou retirer une remise',
            besoin:
              'Empêcher un caissier non habilité d’accorder ou de retirer librement une remise, un autre point sensible pour la fraude en caisse.',
            fonctionnement:
              'Si le caissier connecté n’a pas le privilège de remise, une demande d’autorisation s’affiche avant d’appliquer ou de retirer la remise ; l’action n’est exécutée qu’après saisie d’un code valide.',
            prerequis: 'L’utilisateur connecté n’a pas le privilège de remise.',
            etapes: [
              'Tenter d’appliquer ou de retirer une remise sur la vente en cours',
              'Saisir le code d’un utilisateur habilité dans la demande d’autorisation',
            ],
            resultatAttendu: 'La remise n’est appliquée ou retirée qu’après validation du code d’un utilisateur habilité.',
          },
        ],
      },
      {
        nom: 'Vente assurance — assuré et ayant droit',
        accesCode: 'ventes',
        accesSuffixe: 'bouton « Nouvelle vente » ▸ onglet « Assurance »',
        description:
          'Le dossier de prise en charge reste fidèle au bénéficiaire réel tout en conservant le lien avec l’assuré principal et ses organismes payeurs.',
        scenarios: [
          {
            id: 'VTE-57',
            titre: 'Rechercher rapidement un client assuré et charger ses tiers payants',
            besoin: 'Identifier le bon assuré au comptoir et récupérer ses couvertures sans ressaisir ses organismes ni leurs taux.',
            fonctionnement:
              'Dans l’onglet Assurance, saisissez le nom ou le matricule du client assuré puis appuyez sur Entrée pour lancer la recherche. Si un seul assuré est trouvé, il est sélectionné automatiquement. Si plusieurs résultats existent, choisissez le bon assuré dans la fenêtre « CLIENTS ASSURÉS », de préférence à l’aide du matricule. Si aucun résultat n’est trouvé, l’application propose de créer le client. La touche F4 ou Alt+C permet de revenir rapidement à ce champ. Les tiers payants liés au client sont ensuite chargés automatiquement dans la vente avec leurs taux et leurs références de bon. La saisie des bons se poursuit au clavier : dans un champ « Numéro de bon », Entrée valide la référence et passe au bon de l’organisme suivant ; sur le dernier, elle rend le focus au champ de recherche produit, d’où la vente se poursuit sans toucher la souris.',
            etapes: [
              'Choisir la vente assurance',
              'Saisir l’identité ou le matricule de l’assuré dans le champ de recherche',
              'Valider par la touche Entrée : un seul résultat est retenu automatiquement, sinon désigner le bon assuré au matricule dans la liste proposée',
              'Renseigner les références de bons des organismes, en validant chacune par Entrée : le focus passe au bon suivant, puis au champ de recherche produit',
            ],
            resultatAttendu: 'L’assuré et ses tiers payants sont rattachés à la vente sans ressaisie de leurs informations de couverture.',
          },
          {
            id: 'VTE-58',
            titre: 'Vendre pour un ayant droit de l’assuré',
            besoin:
              'Prendre en charge un conjoint, un enfant ou un autre bénéficiaire tout en facturant les organismes liés à l’assuré principal.',
            fonctionnement:
              'Depuis la vente assurance, l’utilisateur consulte les ayants droit existants, sélectionne le bénéficiaire réel ou en crée un nouveau sans quitter le parcours. L’assuré, l’ayant droit et les tiers payants restent visibles séparément et l’ayant droit sélectionné est enregistré sur la vente.',
            prerequis: 'Un assuré principal est sélectionné.',
            etapes: [
              'Ouvrir la liste des ayants droit de l’assuré',
              'Sélectionner un bénéficiaire ou en créer un',
              'Vérifier son identité et son matricule',
              'Poursuivre la vente',
              'Revenir à l’assuré comme bénéficiaire si besoin',
            ],
            resultatAttendu:
              'La vente identifie sans ambiguïté l’assuré principal et le bénéficiaire réel, tout en conservant les couvertures applicables.',
          },
        ],
      },
      {
        nom: 'Raccourcis clavier de l’écran de vente',
        accesCode: 'ventes',
        accesSuffixe: 'bouton « Nouvelle vente », puis touche F1 pour la liste des raccourcis',
        description: 'Les actions courantes restent accessibles au clavier pour servir plus de clients avec moins de manipulations.',
        scenarios: [
          {
            id: 'VTE-48',
            titre: 'Utiliser les raccourcis clavier pour accélérer la vente au comptoir',
            besoin:
              'Réduire le temps passé par vente en évitant les allers-retours souris pour les actions les plus fréquentes (recherche produit, quantité, client, encaissement).',
            fonctionnement:
              'L’écran de vente répond à des raccourcis clavier dédiés pour donner le focus à la recherche produit, à la quantité, au client, ainsi que pour ajouter rapidement une ligne, finaliser la vente, la mettre en attente, l’annuler, donner le focus au paiement ou la sauvegarder en pré-vente/devis. F1 ouvre à tout moment une fenêtre d’aide récapitulant tous les raccourcis disponibles, regroupés par catégorie. Les touches F1 à F10 et les combinaisons Alt+lettre fonctionnent aussi bien dans le navigateur web que dans l’application de bureau; les combinaisons Ctrl+lettre (ex. Ctrl+S, Ctrl+Entrée, Ctrl+P), réservées par le navigateur, ne sont actives que dans l’application de bureau. La fenêtre d’aide affiche un badge "Mode Web" ou "Mode Desktop" et n’y liste que les raccourcis réellement disponibles dans l’environnement courant.',
            etapes: [
              'Ouvrir l’écran de vente',
              'Utiliser les raccourcis clavier pour naviguer et finaliser la vente sans la souris',
              'Appuyer sur F1 pour afficher l’aide des raccourcis et vérifier ceux disponibles selon le mode (Web ou Desktop)',
            ],
            resultatAttendu:
              'Chaque raccourci déclenche l’action attendue (focus ou opération) sans nécessiter la souris. F1 affiche l’aide avec la distinction claire entre raccourcis communs (F-keys, Alt+lettre) et raccourcis exclusifs à l’application de bureau (Ctrl+lettre).',
          },
        ],
      },
      {
        nom: 'Favoris du comptoir',
        accesCode: 'ventes',
        accesSuffixe: 'bouton « Nouvelle vente », grille « Favoris » sous la recherche de produit',
        description: 'Les produits les plus vendus du comptoir s’ajoutent au panier d’un clic, sans recherche ni saisie de quantité.',
        scenarios: [
          {
            id: 'VTE-64',
            titre: 'Épingler un produit aux favoris du comptoir',
            besoin: 'Mettre à portée de clic les produits que le comptoir vend toute la journée, sans les rechercher à chaque fois.',
            fonctionnement:
              'Chaque ligne du panier porte une étoile : un clic épingle le produit à la grille des favoris, un second le retire. Seuls les utilisateurs habilités à gérer les favoris voient l’étoile.',
            prerequis: 'Un produit est au panier.',
            etapes: [
              'Ajouter le produit au panier',
              'Cliquer sur l’étoile de sa ligne pour l’épingler',
              'Retrouver le produit dans la grille des favoris',
            ],
            resultatAttendu: 'Le produit figure dans la grille des favoris, dont le compteur augmente d’une unité.',
          },
          {
            id: 'VTE-65',
            titre: 'Ajouter un produit au panier en un clic depuis les favoris',
            besoin: 'Servir plus vite les produits de comptoir courants.',
            fonctionnement:
              'Chaque favori est une tuile avec son prix. Un clic ajoute une unité au panier ; un produit en rupture reste visible et signalé.',
            etapes: ['Repérer le produit dans la grille des favoris', 'Cliquer sur sa tuile', 'Vérifier la ligne ajoutée au panier'],
            resultatAttendu: 'Le produit est au panier pour une unité, au prix de la tuile.',
          },
        ],
      },
      {
        nom: 'Actions sur une ligne du panier',
        accesCode: 'ventes',
        accesSuffixe: 'bouton « Nouvelle vente », menu « ⋮ » en bout de ligne du panier',
        description:
          'Chaque ligne du panier offre, sous un menu, les gestes qui évitent de ressaisir : une unité de plus, le détail du prix, un équivalent.',
        scenarios: [
          {
            id: 'VTE-66',
            titre: 'Ajouter une unité à une ligne du panier',
            besoin: 'Passer d’une à deux boîtes sans repasser par la recherche de produit.',
            fonctionnement:
              'Le menu de la ligne propose « Ajouter une unité », aussi accessible par le raccourci Ctrl+D lorsque la ligne est sélectionnée. La quantité et le total de la ligne suivent aussitôt.',
            prerequis: 'Un produit est au panier.',
            etapes: ['Ouvrir le menu des autres actions de la ligne', 'Choisir « Ajouter une unité »'],
            resultatAttendu: 'La quantité de la ligne augmente d’une unité et son total est recalculé.',
          },
          {
            id: 'VTE-67',
            titre: 'Consulter le détail du prix d’une ligne',
            besoin: 'Expliquer au client d’où vient le prix d’une ligne, remise ou prix négocié compris.',
            fonctionnement:
              'Le menu de la ligne ouvre un détail du prix : prix public, remise éventuelle et prix net unitaire. Le raccourci Espace fait de même sur la ligne sélectionnée.',
            prerequis: 'Un produit est au panier.',
            etapes: ['Ouvrir le menu des autres actions de la ligne', 'Choisir « Détail du prix »'],
            resultatAttendu: 'Le détail s’affiche avec le prix public et le prix net unitaire de la ligne.',
          },
          {
            id: 'VTE-68',
            titre: 'Proposer un équivalent depuis une ligne du panier',
            besoin: 'Offrir au client un générique moins cher, ou disponible, sans quitter la vente.',
            fonctionnement:
              'Le menu de la ligne ouvre la liste des équivalents du produit, avec leur prix, l’écart avec le produit demandé et leur stock. Choisir un équivalent remplace le produit sur la ligne.',
            prerequis: 'Un produit qui a des génériques est au panier.',
            etapes: ['Ouvrir le menu de la ligne et choisir « Équivalents… »', 'Choisir l’équivalent proposé'],
            resultatAttendu: 'La ligne porte désormais l’équivalent choisi, au prix annoncé.',
          },
        ],
      },
      {
        nom: 'Fiche client à la vente',
        accesCode: 'ventes',
        accesSuffixe: 'bouton « Nouvelle vente » ▸ onglet « Assurance » ▸ bouton « Voir la fiche client » (Alt+V)',
        description:
          'Le dossier du client s’ouvre sans quitter la vente : ce qu’il faut savoir avant de délivrer, et ce qu’il prend d’habitude.',
        scenarios: [
          {
            id: 'VTE-69',
            titre: 'Consulter la fiche du client pendant la vente',
            besoin:
              'Connaître les alertes, la couverture et les habitudes d’un client avant de le servir, sans ouvrir son dossier complet.',
            fonctionnement:
              'La fiche s’ouvre en panneau latéral : alertes (allergies, grossesse, carte expirée, encours, avoirs disponibles), organismes avec leur consommation, traitements à renouveler et dernières délivrances.',
            prerequis: 'Un client est sélectionné sur la vente.',
            etapes: ['Sélectionner l’assuré', 'Ouvrir la fiche client', 'Lire les alertes, la couverture et les dernières délivrances'],
            resultatAttendu: 'Le panneau affiche la fiche du client sans que la vente en cours soit modifiée.',
          },
          {
            id: 'VTE-70',
            titre: 'Re-délivrer un produit habituel depuis la fiche client',
            besoin: 'Servir un client qui revient pour le même produit, sans le rechercher.',
            fonctionnement:
              'Chaque produit des dernières délivrances porte un bouton « Re-délivrer » : le panneau se referme et le produit est présélectionné dans la recherche, avec son prix et son stock, prêt à être ajouté au panier.',
            prerequis: 'Un client ayant déjà été servi est sélectionné.',
            etapes: ['Ouvrir la fiche client', 'Choisir « Re-délivrer » sur un produit', 'Ajouter le produit au panier'],
            resultatAttendu: 'Le produit du client est au panier.',
          },
        ],
      },
      {
        nom: 'Ordonnances au comptoir',
        accesCode: 'ventes',
        accesSuffixe: 'bouton « Nouvelle vente » ▸ client sélectionné ▸ bouton « Ordonnances du client »',
        description:
          'Le suivi des ordonnances se fait pendant la vente : saisie, reprise des produits prescrits, rattachement, et contrôles avant de délivrer.',
        scenarios: [
          {
            id: 'VTE-71',
            titre: 'Saisir une ordonnance au comptoir et la rattacher à la vente',
            besoin:
              'Suivre ce qui a été prescrit, ce qui reste à délivrer et les renouvellements, sans ressaisir l’ordonnance à chaque passage.',
            fonctionnement:
              'Le panneau des ordonnances du client permet de saisir une ordonnance (prescripteur, renouvellements, produits et quantités), de reprendre un produit prescrit dans la vente, puis de rattacher la vente à l’ordonnance : les lignes concernées sont liées et le reste à délivrer est tenu à jour.',
            prerequis: 'Un client est sélectionné sur la vente.',
            etapes: [
              'Ouvrir les ordonnances du client et choisir « Nouvelle ordonnance »',
              'Renseigner le prescripteur, le renouvellement et les produits prescrits, puis enregistrer',
              'Reprendre un produit prescrit dans la vente',
              'Rattacher la vente à l’ordonnance',
            ],
            resultatAttendu:
              'L’ordonnance est suivie : la vente lui est rattachée et le client voit le nombre d’ordonnances en cours sur son bouton.',
          },
          {
            id: 'VTE-72',
            titre: 'Exiger une ordonnance ou un prescripteur pour un produit sur ordonnance',
            besoin: 'Ne pas clore une vente de médicament listé sans savoir qui l’a prescrit.',
            fonctionnement:
              'À la finalisation, un produit sur ordonnance ouvre une fenêtre : on associe une ordonnance en cours du client, ou à défaut on indique le prescripteur, au besoin en le créant. La vente ne se clôt qu’ensuite.',
            prerequis: 'Un produit sur ordonnance est au panier et la vente est prête à être finalisée.',
            etapes: [
              'Finaliser une vente qui contient un produit sur ordonnance',
              'Revenir à la vente depuis la fenêtre « Ordonnance requise »',
              'Finaliser de nouveau et indiquer le prescripteur',
            ],
            resultatAttendu: 'La vente est clôturée avec son prescripteur enregistré.',
          },
          {
            id: 'VTE-73',
            titre: 'Contrôler les contre-indications du panier',
            besoin: 'Éviter de délivrer ensemble deux produits qui ne se combinent pas.',
            fonctionnement:
              'À l’ajout d’un produit, l’application le compare à ceux déjà au panier. Une contre-indication ouvre une fenêtre qui nomme le risque : on renonce à l’ajout, ou on le maintient en motivant la décision, qui est alors tracée.',
            prerequis: 'Un client est sélectionné et un premier produit est au panier.',
            etapes: [
              'Ajouter un second produit contre-indiqué avec le premier',
              'Refuser l’ajout depuis la fenêtre de contrôle',
              'Ajouter de nouveau le produit et le maintenir en indiquant un motif',
            ],
            resultatAttendu: 'Le refus laisse le panier inchangé ; le maintien ajoute la ligne et conserve le motif de la décision.',
          },
          {
            id: 'VTE-75',
            titre: 'Imprimer les étiquettes de posologie d’une ordonnance',
            besoin:
              'Remettre au patient une boîte qui porte ce qu’il doit en faire : combien, combien de fois, pendant combien de jours — et de qui vient la prescription.',
            fonctionnement:
              'Les étiquettes se demandent depuis l’ordonnance elle-même : patient, prescripteur, instructions et durée en sont tirés, rien n’est à ressaisir et rien ne peut donc différer de ce qui a été délivré. Une étiquette par ligne prescrite par défaut, ou une seule quand on n’étiquette qu’une boîte. Une étiquette de posologie ne porte jamais de prix.',
            prerequis: 'Le client a une ordonnance en cours, dont les lignes portent leur posologie.',
            etapes: [
              'Ouvrir les ordonnances du client depuis l’écran de vente',
              'Demander les étiquettes de l’ordonnance',
              'Choisir la ligne à étiqueter, ou les laisser toutes, puis lancer l’impression',
            ],
            resultatAttendu:
              'Les étiquettes produites reprennent le patient, le prescripteur, la posologie et la durée de l’ordonnance, sans aucun prix.',
          },
        ],
      },
      {
        nom: 'Pré-ventes',
        accesCode: 'ventes.presales',
        accesSuffixe: 'bouton « Nouvelle pré-vente »',
        scenarios: [
          {
            id: 'VTE-07',
            titre: 'Créer une pré-vente',
            besoin: 'Mettre de côté des produits pour un client sans engager le stock ni la caisse tant que la vente n’est pas confirmée.',
            fonctionnement:
              'La pré-vente est un panier persistant, non décompté du stock, consultable et modifiable depuis la liste des pré-ventes.',
            etapes: ['Créer une pré-vente avec les produits souhaités', 'Enregistrer'],
            resultatAttendu: 'La pré-vente apparaît dans la liste, sans impact sur le stock.',
          },
          {
            id: 'VTE-08',
            titre: 'Modifier ou supprimer une pré-vente',
            besoin: 'Ajuster ou annuler une mise de côté avant que le client ne vienne la chercher.',
            fonctionnement:
              'Tant qu’elle n’est pas transformée en vente, la pré-vente reste modifiable ou supprimable sans effet sur le stock.',
            etapes: ['Ouvrir la pré-vente dans la liste', 'Modifier ses lignes ou la supprimer'],
            resultatAttendu: 'La pré-vente reflète la modification, ou disparaît si supprimée.',
          },
          {
            id: 'VTE-09',
            titre: 'Transformer une pré-vente en vente',
            besoin: 'Finaliser la vente lorsque le client vient récupérer les produits mis de côté.',
            fonctionnement:
              'La transformation réutilise exactement les lignes de la pré-vente et déclenche alors la décrémentation de stock et l’encaissement.',
            prerequis: 'Une pré-vente existe.',
            etapes: ['Retrouver la pré-vente dans la liste', 'La transformer en vente', 'Encaisser'],
            resultatAttendu: 'Une vente est créée avec exactement les lignes de la pré-vente ; celle-ci disparaît de la liste.',
          },
        ],
      },
      {
        nom: 'Devis / Proformas',
        accesCode: 'ventes.devis',
        scenarios: [
          {
            id: 'VTE-10',
            titre: 'Établir un devis (proforma) pour un client',
            besoin: 'Fournir une estimation de prix engageante à un client (ex. gros volume, tiers payant) avant décision d’achat.',
            fonctionnement: 'Le devis calcule les prix/remises comme une vente mais ne touche ni le stock ni la caisse.',
            etapes: ['Créer un devis avec produits et quantités', 'Enregistrer'],
            resultatAttendu: 'Le devis est créé et consultable dans la liste des devis.',
          },
          {
            id: 'VTE-11',
            titre: 'Modifier ou supprimer un devis',
            besoin: 'Ajuster un devis avant sa transmission au client, ou l’annuler s’il n’est plus pertinent.',
            fonctionnement: 'Le devis reste modifiable ou supprimable tant qu’il n’a pas été converti en vente.',
            etapes: ['Ouvrir le devis', 'Modifier ses lignes ou le supprimer'],
            resultatAttendu: 'Le devis reflète la modification, ou disparaît de la liste s’il est supprimé.',
          },
          {
            id: 'VTE-12',
            titre: 'Imprimer / exporter un devis',
            besoin: 'Remettre un document formel au client pour qu’il valide son achat.',
            fonctionnement: 'Le document généré reprend fidèlement les lignes, prix et remises du devis tel qu’enregistré.',
            etapes: ['Ouvrir le devis', 'Lancer l’impression ou l’export'],
            resultatAttendu: 'Le document produit est fidèle aux lignes du devis.',
          },
          {
            id: 'VTE-13',
            titre: 'Convertir un devis accepté en vente',
            besoin: 'Finaliser l’achat une fois le devis accepté par le client, sans ressaisir les lignes.',
            fonctionnement:
              'La conversion reprend exactement les lignes du devis pour constituer la vente, qui suit alors le circuit normal d’encaissement.',
            prerequis: 'Le devis est accepté par le client.',
            etapes: ['Ouvrir le devis', 'Lancer "Convertir en vente"', 'Encaisser'],
            resultatAttendu: 'La vente créée reprend exactement les lignes du devis d’origine.',
          },
        ],
      },
      {
        nom: 'Ventes en cours',
        // Deux portes d'entrée : l'une n'est pas un menu et reste donc littérale.
        acces: 'Écran de vente ▸ bouton « Voir les ventes en attente »',
        accesCode: 'ventes.en-cours',
        description:
          'Une vente mise de côté ne bloque ni le comptoir, ni la caisse : elle attend son client pendant que les suivants sont servis.',
        scenarios: [
          {
            id: 'VTE-14',
            titre: 'Mettre une vente en attente',
            besoin:
              'Gérer une interruption au comptoir (client qui va chercher un moyen de paiement) sans perdre le panier ni bloquer la caisse pour les clients suivants.',
            fonctionnement:
              'Le bouton « En attente », à côté de « Finaliser », gare la vente en cours et rend l’écran disponible pour le client suivant. Les touches F10 et Alt+S font la même chose sans la souris. La vente doit porter au moins une ligne : sur un panier vide, un message le rappelle et rien n’est garé. Rien n’est décompté du stock ni encaissé — une vente en attente n’a encore rien engagé. Le bouton « Voir les ventes en attente », en haut de l’écran de vente, affiche alors un compteur : c’est le nombre de ventes garées par le caissier connecté.',
            etapes: ['Constituer une vente avec au moins un produit', 'Cliquer sur « En attente » (ou touche F10)'],
            resultatAttendu:
              'Le panier se vide, l’écran est prêt pour le client suivant, et la vente garée est comptée sur le bouton « Voir les ventes en attente ».',
          },
          {
            id: 'VTE-15',
            titre: 'Reprendre une vente en attente',
            besoin: 'Finaliser une vente mise en pause plus tôt, sans perte de données.',
            fonctionnement:
              'Le bouton « Voir les ventes en attente » ouvre la liste des ventes garées : date, vendeur, montant et nombre de lignes. La liste s’ouvre filtrée sur le caissier connecté — c’est ce qui explique l’écart avec le compteur quand on encaisse pour un autre — et le filtre par vendeur reste modifiable au-dessus. « Reprendre la vente » recharge exactement les lignes dans l’écran de vente, qui reprend là où il s’était arrêté : la vente peut alors être complétée, encaissée ou annulée comme n’importe quelle autre.',
            prerequis: 'Une vente en attente existe.',
            etapes: [
              'Ouvrir la liste par le bouton « Voir les ventes en attente »',
              'Repérer la vente du client et cliquer « Reprendre la vente »',
              'Vérifier que le panier est rechargé à l’identique, puis encaisser',
            ],
            resultatAttendu: 'La vente est finalisée avec exactement les lignes qu’elle portait à sa mise en attente.',
          },
          {
            id: 'VTE-16',
            titre: 'Abandonner une vente en attente',
            besoin: 'Se débarrasser d’une vente mise de côté que le client ne viendra pas honorer.',
            fonctionnement:
              'La liste des ventes en attente ne propose PAS de suppression directe : on reprend la vente, puis on l’annule depuis l’écran de vente par le bouton « Annuler », qui demande confirmation. Elle n’a jamais touché ni le stock ni la caisse, son abandon ne laisse donc rien à rattraper. L’annulation étant un geste soumis à privilège, un caissier non habilité se verra demander une autorisation superviseur.',
            etapes: [
              'Ouvrir la liste des ventes en attente',
              'Reprendre la vente à abandonner',
              'L’annuler depuis l’écran de vente et confirmer',
            ],
            resultatAttendu: 'La vente disparaît de la liste des ventes en attente et le compteur de la barre supérieure diminue d’autant.',
          },
        ],
      },
      {
        nom: 'Journal des ventes',
        accesCode: 'ventes.journal',
        description: 'Onglet "Journal des ventes" dans "Gestion courante"',
        scenarios: [
          {
            id: 'VTE-17',
            titre: 'Consulter et filtrer le journal des ventes',
            besoin: 'Retrouver rapidement une vente passée (litige client, contrôle de caisse) sans avoir à rejouer la caisse.',
            fonctionnement:
              'Le journal liste toutes les ventes validées ; chaque vente est identifiée par un numéro de transaction unique, la clé utilisée pour la retrouver depuis les écrans de retour ou de réclamation.',
            etapes: ['Ouvrir l’onglet "Journal des ventes"', 'Filtrer par période, caissier ou mode de paiement'],
            resultatAttendu: 'La liste correspond exactement aux critères saisis.',
          },
          {
            id: 'VTE-18',
            titre: 'Vérifier la cohérence des totaux du journal',
            besoin: 'S’assurer que les totaux affichés en tête de journal ne divergent jamais du détail des lignes.',
            fonctionnement:
              'Les totaux affichés sont recalculés à partir du détail réel des lignes de vente correspondant aux filtres actifs, jamais mis en cache indépendamment.',
            etapes: ['Filtrer le journal sur une période connue', 'Comparer le total affiché à la somme manuelle du détail'],
            resultatAttendu: 'Le total affiché correspond exactement à la somme des lignes filtrées.',
          },
        ],
      },
      {
        nom: 'Annulation de vente',
        accesCode: 'ventes.annulations',
        description: 'Onglet "Annulations" dans "Gestion courante"',
        scenarios: [
          {
            id: 'VTE-19',
            titre: 'Annuler une vente',
            besoin:
              'Corriger une vente erronée (erreur de saisie, de paiement) en conservant une traçabilité complète pour le contrôle de caisse.',
            fonctionnement:
              'L’annulation réintègre le stock des produits vendus et marque la vente comme annulée avec le motif et l’auteur, sans supprimer l’enregistrement d’origine. Son montant est exclu du chiffre d’affaires théorique de la caisse à la clôture, mais reste visible en tant que "montant annulé" distinct sur le ticket Z, pour que l’écart de caisse reste explicable.',
            prerequis: 'Une vente validée existe.',
            etapes: ['Rechercher la vente à annuler', 'Sélectionner le motif d’annulation', 'Valider l’annulation'],
            resultatAttendu:
              'Le stock est réajusté et la vente apparaît dans l’onglet "Annulations" avec traçabilité du motif et de l’auteur.',
          },
        ],
      },
      {
        nom: 'Retours client',
        accesCode: 'ventes.retours-client',
        description: 'Onglet "Retours client" dans "Gestion courante".',
        scenarios: [
          {
            id: 'VTE-20',
            titre: 'Sélectionner les lignes et quantités à retourner',
            besoin: 'Reprendre un ou plusieurs produits vendus (erreur, insatisfaction) sans annuler l’intégralité de la vente.',
            fonctionnement:
              'Le retour se fait ligne par ligne, avec une quantité au plus égale à la quantité vendue restante sur cette ligne.',
            prerequis: 'Une vente validée existe (retrouvée par numéro de transaction).',
            etapes: [
              'Ouvrir "Retour client"',
              'Rechercher la vente d’origine',
              'Sélectionner les lignes et quantités à retourner et le motif',
            ],
            resultatAttendu: 'Les lignes sélectionnées sont proposées au retour avec leur quantité maximale retournable.',
          },
          {
            id: 'VTE-21',
            titre: 'Refuser un retour interdit par le statut légal du produit',
            besoin: 'Respecter la réglementation qui interdit la reprise de certains produits (stupéfiants, listes I/II).',
            fonctionnement:
              'Le statut légal du produit est vérifié avant toute reprise ; s’il interdit le retour, la ligne est rejetée et orientée vers le circuit de destruction réglementaire au lieu d’être remise en stock.',
            prerequis: 'Le produit retourné a un statut légal interdisant le retour.',
            etapes: ['Tenter de retourner un produit à statut légal restrictif'],
            resultatAttendu:
              'La ligne est rejetée avec un motif explicite renvoyant vers la destruction réglementaire, sans remise en stock.',
          },
          {
            id: 'VTE-22',
            titre: 'Écarter un produit thermosensible ou non conforme du restock',
            besoin: 'Ne jamais remettre en vente un produit dont la conservation ou l’état ne peut plus être garanti.',
            fonctionnement:
              'Un produit thermosensible n’est jamais remis en stock (il part en destruction) ; un produit dont l’état déclaré est défaillant (emballage non intact, lot illisible, péremption invalide) est mis en quarantaine sans réintégration.',
            etapes: [
              'Retourner un produit thermosensible ou déclaré non conforme',
              'Renseigner l’état du produit (emballage, lot, péremption)',
            ],
            resultatAttendu:
              'Le produit est écarté du stock vendable avec un motif explicite (destruction ou quarantaine), même si le retour lui-même est validé.',
          },
          {
            id: 'VTE-23',
            titre: 'Répartir le remboursement entre part patient et part tiers payant',
            besoin:
              'Ne jamais rembourser au patient une part qui avait été prise en charge par un tiers payant lors de la vente d’origine.',
            fonctionnement:
              'Le remboursement est réparti au même taux de part patient/tiers payant que celui appliqué lors de la vente d’origine.',
            prerequis: 'La vente d’origine impliquait un tiers payant.',
            etapes: ['Retourner une ligne d’une vente avec tiers payant', 'Vérifier la répartition du montant remboursé'],
            resultatAttendu:
              'Le montant remboursé au patient et le montant réduit sur la créance tiers payant respectent le taux d’origine.',
          },
          {
            id: 'VTE-24',
            titre: 'Signaler un retour hors délai',
            besoin: 'Attirer l’attention sur un retour tardif sans nécessairement l’interdire.',
            fonctionnement:
              'Un délai maximal de retour (paramétrable) est comparé à l’ancienneté de la vente d’origine ; un dépassement est signalé sans bloquer nécessairement la saisie.',
            prerequis: 'La vente d’origine dépasse le délai de retour configuré.',
            etapes: ['Tenter un retour sur une vente ancienne'],
            resultatAttendu: 'Un avertissement de délai dépassé est affiché.',
          },
          {
            id: 'VTE-25',
            titre: 'Valider un retour et choisir son mode de règlement',
            besoin: 'Finaliser le retour et décider comment le patient est remboursé (espèces ou avoir).',
            fonctionnement:
              'Un retour réglé "en avoir" génère un avoir par ligne retournée ; un retour réglé en espèces rembourse directement sans créer d’avoir.',
            etapes: ['Choisir le mode de règlement du retour', 'Valider'],
            resultatAttendu: 'Le stock des produits restockables est réintégré, et un avoir est généré uniquement si ce mode a été choisi.',
          },
          {
            id: 'VTE-26',
            titre: 'Effectuer un retour avec échange immédiat',
            besoin:
              'Rembourser un client sous forme d’avoir directement consommé sur un produit de remplacement, en une seule opération plutôt qu’en deux visites.',
            fonctionnement:
              'Si le retour est déclaré "avec échange", l’avoir généré est immédiatement rattaché à la nouvelle vente de remplacement dès que sa référence est renseignée, sans recherche manuelle de l’avoir.',
            etapes: ['Effectuer le retour en cochant "avec échange"', 'Renseigner la référence de la nouvelle vente de remplacement'],
            resultatAttendu: 'L’avoir du retour est automatiquement rattaché à la vente d’échange, sans étape de recherche manuelle.',
          },
          {
            id: 'VTE-49',
            titre: 'Détecter automatiquement un écart entre quantité demandée et quantité servie',
            besoin:
              'Distinguer une vente normale d’une vente où le patient a finalement reçu moins que demandé, pour l’enregistrer correctement plutôt que de créer un décalage silencieux avec le stock décrémenté.',
            fonctionnement:
              'Si la quantité effectivement servie au moment de l’encaissement diffère de la quantité demandée initialement, une confirmation avertit que la vente sera enregistrée comme "avoir" plutôt qu’une vente classique.',
            prerequis: 'Le stock du produit ne couvre pas la quantité demandée par le client.',
            etapes: [
              'Demander plus que le stock disponible et choisir « Le client sera livré plus tard »',
              'Encaisser la vente et confirmer l’enregistrement en avoir',
            ],
            resultatAttendu: 'La vente est enregistrée comme avoir pour l’écart constaté, et non comme une vente standard.',
          },
        ],
      },
      {
        nom: 'Avoirs clients',
        accesCode: 'ventes.avoirs',
        description: 'Onglet "Avoirs clients" dans "Gestion courante"',
        scenarios: [
          {
            id: 'VTE-27',
            titre: 'Consulter les avoirs ouverts d’un client',
            besoin: 'Savoir combien de crédit un client a encore à consommer avant sa prochaine visite.',
            fonctionnement:
              'La liste ne retient que les avoirs au statut "ouvert" et non expirés ; chaque avoir porte une date d’expiration calculée automatiquement (délai de validité paramétrable).',
            etapes: ['Ouvrir "Avoirs clients"', 'Rechercher le client'],
            resultatAttendu: 'Seuls les avoirs ouverts et non expirés du client apparaissent, avec leur date d’expiration.',
          },
          {
            id: 'VTE-28',
            titre: 'Clôturer un avoir en servant le client',
            besoin: 'Permettre à un client de consommer un avoir sur un achat futur, plutôt que de lui rembourser en espèces.',
            fonctionnement:
              "L'avoir ne s'impute pas sur un ticket : il se CLÔTURE, depuis l'onglet « Avoirs clients », au moment où le client repart avec ce qu'on lui devait. Quand le produit est remis, l'écran vérifie que le stock couvre ce qui est dû ; quand l'avoir est remboursé, la quantité due revient en stock. Il enregistre ensuite le montant utilisé : l'avoir passe à « soldé » s'il est consommé en totalité, ou conserve son reste s'il ne l'est qu'en partie.",
            prerequis: 'Un avoir client ouvert existe, non expiré.',
            etapes: [
              "Retrouver l'avoir ouvert du client",
              'Lancer sa clôture et vérifier le détail (produit, quantité, montant)',
              'Confirmer : l’avoir est soldé ou conserve son reste',
            ],
            resultatAttendu:
              'Le montant de l’avoir est déduit du total et son solde restant est mis à jour ; un avoir expiré n’est plus proposable.',
          },
          {
            id: 'VTE-54',
            titre: 'Notifier le client par email ou SMS quand ses produits en avoir sont disponibles',
            besoin:
              'Informer automatiquement le client dès que les produits mis de côté suite à un retour sont prêts à être récupérés au comptoir, sans avoir à l’appeler manuellement.',
            fonctionnement:
              'La notification part automatiquement à la clôture d’un retour en mode "produits disponibles au comptoir", par email si le client a une adresse renseignée et la notification email activée, et/ou par SMS si un numéro est renseigné et la notification SMS activée ; l’envoi ne bloque jamais la clôture du retour.',
            prerequis:
              'Le client a un email ou un numéro de téléphone renseigné ; les notifications email et/ou SMS des avoirs sont activées dans les paramètres.',
            etapes: [
              'Clôturer un retour en mode "produits disponibles au comptoir" pour un client identifié',
              'Vérifier la réception de la notification par le client',
            ],
            resultatAttendu:
              'Le client reçoit une notification (email et/ou SMS selon la configuration et ses coordonnées) l’informant que ses produits sont disponibles.',
            // Masqué : la vérification demande l'envoi RÉEL d'un courriel ou d'un SMS à un
            // client. Le jeu de démonstration porte des adresses fictives, et une campagne de
            // captures ne doit pas déclencher d'envois — ni chez un client réel, ni chez un
            // fournisseur de SMS facturé au message.
            hidden: true,
          },
        ],
      },
      {
        nom: 'Ventes dépôt',
        accesCode: 'ventes.vente-depot',
        description: 'Onglet "Ventes dépôt" dans "Gestion courante"',
        scenarios: [
          {
            id: 'VTE-29',
            titre: 'Transférer du stock vers un dépôt',
            besoin:
              'Permettre à l’officine de transférer du stock vers un dépôt , avec enregistrement de l’opération et mise à jour correcte des stocks.',
            fonctionnement:
              'L’opération est rattachée au dépôt destinataire. Les quantités transférées sont déduites du stock de l’officine source et tracées comme une sortie de stock à destination de ce dépôt. La validation se fait sans lâcher le clavier : le champ de recherche produit étant VIDE, la touche Entrée y demande la finalisation du transfert et une confirmation « Voulez-vous vraiment finaliser la vente ? » s’affiche. Le champ garde ainsi le focus d’un produit au suivant, puis sert de déclencheur une fois le panier constitué.',
            etapes: [
              'Ouvrir l’onglet "Ventes dépôt"',
              'Constituer la vente pour le dépôt concerné',
              'Le champ de recherche produit étant vide, appuyer sur Entrée pour demander la finalisation, puis confirmer',
            ],
            resultatAttendu:
              'Le transfert est enregistré sur le bon dépôt destinataire et le stock de l’officine source est décrémenté correctement.',
          },
        ],
      },
      {
        nom: 'Vente à crédit',
        accesCode: 'ventes',
        accesSuffixe: 'bouton « Nouvelle vente » ▸ onglet « Carnet »',
        scenarios: [
          {
            id: 'VTE-30',
            titre: 'Vendre au carnet',
            besoin:
              'Servir un client de confiance — souvent le personnel d’une entreprise partenaire — sans qu’il règle la totalité au comptoir.',
            fonctionnement:
              'La vente carnet se conduit comme une vente assurance : le client est rattaché à un carnet, qui joue le rôle d’organisme. Le carnet couvre en général la TOTALITÉ de l’achat — l’employeur ou la société partenaire règle tout, le porteur rembourse ensuite : « À ENCAISSER » tombe alors à zéro et la caisse n’est pas sollicitée. Le stock, lui, est décrémenté normalement. C’est ce zéro qui commande le geste de finalisation : le champ de recherche produit étant vide, la touche Entrée demande directement la finalisation, avec confirmation, sans passer par le pavé de règlement. Restait-il quelque chose à encaisser, la même touche enverrait le focus dans le champ du règlement, où Entrée validerait alors le paiement.',
            prerequis: 'Client rattaché à un carnet actif.',
            etapes: [
              'Choisir la vente carnet et sélectionner le porteur',
              'Constituer la vente',
              'Vérifier que le carnet prend la totalité — « À ENCAISSER » à zéro —, puis, le champ de recherche produit étant vide, appuyer sur Entrée et confirmer la finalisation',
            ],
            resultatAttendu: 'Le montant de la vente vient augmenter le compte différé du porteur, sans aucun encaissement au comptoir.',
          },
        ],
      },
      {
        nom: 'Tableau de bord des ventes',
        accesCode: 'ventes.kpi',
        scenarios: [
          {
            id: 'VTE-31',
            titre: 'Consulter le chiffre d’affaires validé vs annulé de la période',
            besoin:
              'Distinguer le chiffre d’affaires réellement encaissé de celui perdu en annulations, pour juger la performance réelle du point de vente.',
            fonctionnement:
              'Le tableau de bord calcule deux montants sur la même période et les mêmes filtres : le chiffre d’affaires des ventes clôturées, et celui des ventes annulées. Les ventes importées (reprises d’un autre système) sont exclues du calcul pour ne pas fausser la comparaison, et un filtre "différé uniquement" permet d’isoler les ventes à crédit.',
            etapes: ['Ouvrir le tableau de bord des ventes', 'Sélectionner une période', 'Comparer le CA validé et le CA annulé affichés'],
            resultatAttendu:
              'Les deux montants (validé, annulé) correspondent exactement aux ventes clôturées et annulées de la période, hors ventes importées.',
          },
          {
            id: 'VTE-32',
            titre: 'Consulter la répartition du CA par période, par type de vente et par mode de paiement',
            besoin:
              'Comprendre la composition du chiffre d’affaires (quand il a été fait, sous quelle forme de vente, avec quel moyen de paiement) plutôt qu’un seul chiffre agrégé.',
            fonctionnement:
              'Le CA de la période est décliné selon trois axes indépendants : regroupement par sous-période (jour/semaine/mois), par type de vente (comptant, tiers payant, différé, dépôt...) et par mode de paiement (espèces, carte, mixte...).',
            etapes: [
              'Ouvrir le tableau de bord des ventes et lire l’évolution du CA dans le temps',
              'Consulter la répartition par mode de paiement',
              'Passer à la synthèse des ventes, ventilée par type de vente',
            ],
            resultatAttendu:
              'Chaque vue reflète une décomposition différente du même chiffre d’affaires total, cohérente entre les trois axes.',
          },
        ],
      },
      {
        nom: 'Gestion de caisse — ouverture',
        accesCode: 'mvt-caisse.gestion-caisse',
        scenarios: [
          {
            id: 'VTE-33',
            titre: 'Ouvrir la caisse avec un fond manuel',
            besoin: 'Fixer un montant de départ connu pour pouvoir contrôler les écarts de caisse en fin de journée.',
            fonctionnement: 'Le fond de caisse saisi par le caissier est validé immédiatement ; la caisse passe en statut "ouvert".',
            etapes: ['Saisir le fond de caisse initial', 'Valider l’ouverture'],
            resultatAttendu: 'La caisse passe en statut ouvert et les ventes peuvent être encaissées.',
          },
          {
            id: 'VTE-34',
            titre: 'Empêcher l’ouverture d’une seconde caisse pour le même utilisateur',
            besoin: 'Éviter qu’un même caissier ouvre deux caisses en parallèle, ce qui rendrait le contrôle de caisse incohérent.',
            fonctionnement:
              'Un utilisateur ne peut avoir qu’une seule caisse au statut "ouvert" à la fois ; toute tentative d’en ouvrir une seconde est bloquée tant que la précédente n’est pas clôturée.',
            prerequis: 'L’utilisateur a déjà une caisse ouverte.',
            etapes: ['Tenter d’ouvrir une nouvelle caisse alors qu’une est déjà ouverte pour cet utilisateur'],
            resultatAttendu: 'L’ouverture est refusée tant que la caisse déjà ouverte n’est pas clôturée.',
          },
          {
            id: 'VTE-35',
            titre: 'Ouvrir automatiquement la caisse via allocation de fond par un responsable',
            besoin: 'Éviter qu’un caissier doive lui-même détenir et compter le fond de caisse initial ; un responsable l’alloue pour lui.',
            fonctionnement:
              'Si l’option d’allocation automatique du fond de caisse est activée, un responsable alloue un montant par défaut configuré pour le compte du caissier ; la caisse peut même s’ouvrir automatiquement dès la première vente si le caissier n’en a pas encore ouvert une lui-même.',
            prerequis: 'L’allocation automatique du fond de caisse est activée dans les paramètres.',
            etapes: [
              'Le caissier démarre une vente sans caisse ouverte',
              'Vérifier l’ouverture automatique avec le fond alloué par le responsable',
            ],
            resultatAttendu: 'La caisse s’ouvre avec le fond alloué automatiquement, sans saisie manuelle du caissier.',
            // Masqué : la fonctionnalité existe côté serveur — `APP_CASH_FUND` avec son
            // montant, `checkAutomaticFundAllocation`, `openCashRegister(user, owner)` et le
            // type de fonds AUTO — mais elle est INATTEIGNABLE depuis l'interface. Avant de
            // finaliser une vente, l'écran vérifie seulement si l'utilisateur a une caisse
            // ouverte (`getConnectedUserHasOpenCashRegister`) et, sinon, réclame le fonds dans
            // une boîte de dialogue. Il ne consulte jamais le réglage d'allocation
            // automatique — qui n'est d'ailleurs exposé par aucun endpoint —, si bien que le
            // chemin automatique du serveur n'est jamais emprunté.
            hidden: true,
          },
          {
            id: 'VTE-51',
            titre: 'Ouvrir la caisse depuis l’écran de vente sans perdre le panier en cours',
            besoin:
              'Ne pas obliger un caissier à quitter une vente déjà commencée pour aller ouvrir sa caisse ailleurs, au risque de perdre le panier en cours.',
            fonctionnement:
              'Si la caisse n’est pas ouverte au moment d’encaisser, la modale d’ouverture de caisse s’affiche directement depuis l’écran de vente ; une fois la caisse ouverte, la vente en cours se finalise automatiquement sans avoir été perdue.',
            prerequis: 'La caisse du caissier n’est pas ouverte au moment de l’encaissement.',
            etapes: ['Constituer une vente sans caisse ouverte', 'Lancer l’encaissement', 'Ouvrir la caisse depuis la modale proposée'],
            resultatAttendu:
              'La caisse s’ouvre sans quitter l’écran de vente, et la vente en cours se finalise automatiquement une fois la caisse ouverte.',
          },
          {
            id: 'VTE-76',
            titre: 'Suivre les caisses des magasins rattachés sans s’y connecter',
            besoin: 'Savoir ce qu’a fait la caisse de la parapharmacie sans quitter l’officine ni demander ses chiffres à son vendeur.',
            fonctionnement:
              'Le titulaire lit les sessions de caisse de son officine et de ce qui lui est rattaché. Une colonne « Magasin » et un filtre n’apparaissent que s’il y a plus d’un magasin à lire : une officine seule n’en voit ni l’un ni l’autre. Le droit n’élargit que la lecture — une caisse ne s’ouvre et ne se clôture que dans son propre magasin.',
            prerequis: 'Le privilège « Superviser les autres magasins », et une unité rattachée qui a tenu caisse.',
            etapes: ['Ouvrir « Gestion de caisse »', 'Lire la colonne « Magasin »', 'Filtrer sur l’unité de gestion'],
            resultatAttendu:
              'Les sessions de caisse de l’unité s’affichent avec leur caissier, leur fond de caisse et leur état, sans quitter l’officine.',
          },
        ],
      },
      {
        nom: 'Journal des remises, promotions et UG',
        accesCode: 'journal-remises',
        description:
          'Ce que les remises ont coûté et à qui on les doit — promotion ou grille du produit —, et ce que les unités gratuites du fournisseur ont rapporté : une synthèse et trois journaux, ligne à ligne.',
        scenarios: [
          {
            id: 'VTE-78',
            titre: 'Lire la synthèse des remises de la période',
            besoin:
              'Savoir, pour un mois ou une opération, combien les remises ont coûté, ce qui revient aux promotions et ce qui revient aux grilles de remise, sans additionner les tickets.',
            fonctionnement:
              'La synthèse porte sur les ventes clôturées et non annulées du magasin, datées de la période ; une vente dépôt, qui est un transfert, n’entre pas. Le total des remises réunit les promotions et les remises produit : une ligne qui cumule les deux compte une fois, chaque part dans sa colonne. Les unités gratuites du fournisseur (UG) ne sont pas une remise : elles sont présentées à part, avec leur valeur et leur marge. Le détail par promotion donne ses tickets, ses unités remisées, les unités offertes d’une offre N+M et sa remise ; le détail par grille, la remise de chaque taux.',
            prerequis: 'Des ventes clôturées portant une promotion, une remise produit ou des UG sur la période.',
            etapes: [
              'Ouvrir le journal des remises',
              'Choisir la période',
              'Lire les remises par nature, les UG et le détail par promotion',
            ],
            resultatAttendu:
              'Les remises accordées égalent la part des promotions plus celle des remises produit ; chaque promotion de la période a sa ligne.',
          },
          {
            id: 'VTE-79',
            titre: 'Répartir la remise d’une ligne cumulée',
            besoin:
              'Une ligne remisée à la fois par une promotion et par la grille du produit : savoir ce que chacune a coûté, pour juger l’opération sans lui imputer la remise habituelle du client.',
            fonctionnement:
              'Le journal des promotions liste chaque ligne vendue avec une promotion : le ticket, l’article, la promotion, le montant brut, la part de la remise qui revient à la promotion et l’origine. L’origine dit qui a remisé la ligne : la promotion seule (« Promotion »), la grille seule (« Remise produit », au journal des remises produit), ou les deux (« Promotion et remise produit ») quand une promotion cumulable s’est ajoutée à la remise produit (RFD-30). Sur une ligne cumulée, l’autre part figure au journal des remises produit : la même ligne apparaît dans les deux, chaque fois pour sa seule part, et la synthèse ne la compte qu’une fois. Avec l’exemple de RFD-30, 950 F au journal des promotions, 500 F à celui des remises produit, et 1 450 F au total des remises, pas 2 900. C’est ce qui répond au besoin : le coût réel de la promotion, pour juger l’opération ou la refacturer au laboratoire, et celui de la politique de remise habituelle de l’officine, chacun sans l’autre. Le filtre d’origine isole les lignes cumulées (bouton « Cumul ») : là où l’officine a accepté de donner deux remises sur le même article, le chiffre à surveiller pour vérifier que les promotions cumulables ne rognent pas trop la marge. Les filtres s’appliquent dès qu’on les change et suivent d’un onglet à l’autre.',
            prerequis: 'Une promotion cumulable appliquée à des lignes déjà remisées par la grille.',
            etapes: [
              'Ouvrir l’onglet « Promotions »',
              'Choisir l’origine « Cumul »',
              'Ouvrir l’onglet « Remises produit » et retrouver le même ticket',
            ],
            resultatAttendu:
              'Chaque ligne affichée est d’origine « Promotion et remise produit », et sa remise se partage entre les deux journaux.',
          },
          {
            id: 'VTE-80',
            titre: 'Valoriser les UG vendues',
            besoin:
              'Mesurer ce que les unités gratuites du fournisseur ont rapporté : elles n’ont rien coûté, et les états de marge les comptent pourtant au prix d’achat.',
            fonctionnement:
              'Le journal des UG liste les lignes portant des unités gratuites : la quantité, dont UG, leur valeur au tarif, la part de la remise qui leur revient au prorata des unités, leur marge (le HT net des UG), le coût d’achat évité et la marge réelle de la ligne. Les unités offertes d’une offre N+M ne sont pas des UG : elles sont au journal des promotions. Le bandeau totalise la période ; la synthèse chiffre l’écart des états de marge, qui comptent le coût des UG.',
            prerequis: 'Des ventes portant des unités gratuites sur la période.',
            etapes: ['Ouvrir l’onglet « UG vendues »', 'Choisir la période', 'Lire la valeur, la marge et le coût évité des UG'],
            resultatAttendu: 'Chaque ligne porte au moins une UG, et le bandeau donne leur valeur, leur marge et le coût d’achat évité.',
          },
          {
            id: 'VTE-81',
            titre: 'Exporter le journal des remises',
            besoin: 'Transmettre le bilan des remises au titulaire ou au comptable, ou le retravailler dans un tableur.',
            fonctionnement:
              '« Exporter » propose le PDF, le classeur Excel et le CSV, avec le droit d’export de l’onglet. Depuis la synthèse, le fichier porte la synthèse et les trois journaux ; depuis un journal, ce journal seul. Les filtres appliqués à l’écran sont repris, et les totaux du fichier sont ceux de l’écran. Le classeur a une feuille par partie ; le CSV enchaîne les tableaux, séparés par une ligne vide.',
            prerequis: 'Le droit d’export du journal.',
            etapes: [
              'Afficher la synthèse sur la période',
              'Choisir le format dans le menu « Exporter »',
              'Enregistrer le fichier téléchargé',
            ],
            resultatAttendu: 'Le fichier, nommé d’après la période, porte la synthèse et les trois journaux.',
          },
        ],
      },
      {
        nom: 'Gestion de caisse — mouvements et clôture',
        accesCode: 'mvt-caisse',
        scenarios: [
          {
            id: 'VTE-36',
            titre: 'Enregistrer un mouvement de caisse (entrée/sortie)',
            besoin:
              'Tracer les mouvements d’espèces hors vente (dépôt en banque, achat de fournitures) qui impactent le solde de caisse réel.',
            fonctionnement:
              'Chaque mouvement est typé (entrée, sortie, règlement différé encaissé, règlement tiers payant encaissé, règlement fournisseur payé depuis la caisse, alimentation du fond...) et horodaté avec motif et montant.',
            etapes: ['Ouvrir le module mouvements de caisse', 'Saisir un mouvement avec motif, type et montant', 'Valider'],
            resultatAttendu: 'Le mouvement apparaît dans l’historique et impacte le solde théorique de la caisse selon son type.',
          },
          {
            id: 'VTE-37',
            titre: 'Saisir le comptage détaillé des billets et pièces à la clôture',
            besoin:
              'Éviter une erreur d’addition manuelle en ressaisissant un seul total ; garantir que le montant compté reflète vraiment ce qui est physiquement dans le tiroir-caisse.',
            fonctionnement:
              'Le comptage se fait billet par billet et pièce par pièce (des plus grosses aux plus petites coupures) plus un montant "autres espèces" ; le total est recalculé côté serveur à partir de ce détail, jamais ressaisi directement.',
            etapes: ['Lancer la clôture de caisse', 'Saisir le nombre de billets/pièces de chaque coupure'],
            resultatAttendu: 'Le montant compté total est calculé automatiquement à partir du détail saisi.',
          },
          {
            id: 'VTE-38',
            titre: 'Comparer le montant théorique et le montant compté, puis clôturer',
            besoin: 'Détecter un écart de caisse (vol, erreur de rendu-monnaie) avant de clore définitivement la journée.',
            fonctionnement:
              'Le montant théorique (ventes + mouvements depuis l’ouverture, hors montant annulé) est comparé au montant compté ; l’écart éventuel est conservé sur la caisse, qui passe ensuite en statut "fermé".',
            prerequis: 'Caisse ouverte avec des ventes enregistrées.',
            etapes: ['Comparer montant théorique et montant compté', 'Valider la clôture'],
            resultatAttendu: 'La caisse passe en statut fermé, l’écart éventuel reste tracé et consultable.',
          },
          {
            id: 'VTE-39',
            titre: 'Imprimer le ticket Z',
            besoin: 'Produire le justificatif réglementaire récapitulant les ventes et mouvements de la journée de caisse.',
            fonctionnement:
              "Le ticket Z est le récapitulatif de caisse de la journée : il ventile encaissements et mouvements par MODE DE PAIEMENT et par CAISSIER, et isole le crédit (différé et tiers payant) de ce qui est réellement entré en caisse. Il vit dans la comptabilité — onglet « Récapitulatif de caisse » — et non sur l'écran de caisse : il couvre une période, pas une session, et se produit donc aussi bien pour la journée en cours que pour une journée passée.",
            prerequis: 'La caisse a été clôturée.',
            etapes: ['Ouvrir le récapitulatif de caisse de la journée et lancer son impression'],
            resultatAttendu: 'Le ticket Z imprimé récapitule fidèlement les ventes et mouvements de la journée par mode de paiement.',
          },
          {
            id: 'VTE-40',
            titre: 'Empêcher un second comptage sur une caisse déjà fermée',
            besoin: 'Garantir qu’un ticket Z déjà émis ne peut pas être recalculé ou remplacé après coup.',
            fonctionnement: 'Une caisse déjà au statut "fermé" ne peut plus faire l’objet d’un nouveau comptage (ticketing).',
            prerequis: 'La caisse est déjà fermée.',
            etapes: ['Tenter de relancer une clôture sur une caisse déjà fermée'],
            resultatAttendu: 'L’opération est refusée avec un message explicite.',
          },
        ],
      },
    ],
  },
  {
    id: 'FAC',
    nom: 'Facturation & Tiers payants',
    icone: 'fa-solid fa-receipt',
    description:
      'Un cycle tiers payant maîtrisé de bout en bout : PharmaSmart transforme les dossiers de vente en factures, accélère le recouvrement, détecte les retards et sécurise les règlements, avoirs, rapprochements et obligations FNE.',
    fonctionnalites: [
      {
        nom: 'Édition de facturation — génération unitaire',
        accesCode: 'facturation.edition',
        scenarios: [
          {
            id: 'FAC-01',
            titre: 'Générer une facture pour un tiers payant sur une période',
            besoin:
              'Récupérer auprès de l’organisme tiers payant les montants qu’il doit rembourser pour les ventes prises en charge, sur une période donnée.',
            fonctionnement:
              'Seules les lignes de vente avec créance tiers payant issues de ventes réellement clôturées (non annulées) et non encore facturées entrent dans le calcul. Elles sont regroupées par tiers payant, puis agrégées par taux de TVA pour produire la ventilation HT/TVA/net/TTC de la facture.',
            prerequis: 'Des ventes prises en charge par un tiers payant existent sur la période, non encore facturées.',
            etapes: ['Ouvrir l’onglet "Édition"', 'Sélectionner le tiers payant et la période', 'Générer la facture'],
            resultatAttendu:
              'La facture liste toutes les ventes concernées, avec des totaux HT/TVA/TTC ventilés par taux de TVA cohérents avec le détail des lignes.',
          },
          {
            id: 'FAC-02',
            titre: 'Choisir une facture provisoire ou définitive',
            besoin: 'Prévisualiser un montant à facturer sans clôturer les lignes, ou au contraire figer définitivement une facturation.',
            fonctionnement:
              'Une facture provisoire est un aperçu qui ne clôt pas les lignes de vente sous-jacentes (elles restent disponibles) ; une facture définitive rend ses lignes indisponibles pour toute génération ultérieure.',
            etapes: [
              'Ouvrir l’édition de factures et constater le réglage par défaut : définitive',
              'Basculer l’interrupteur « Factures provisoires » pour un aperçu qui laisse les lignes réutilisables',
            ],
            resultatAttendu:
              'Une facture provisoire laisse les lignes de vente réutilisables ; une facture définitive les rend définitivement indisponibles pour une nouvelle génération.',
          },
          {
            id: 'FAC-03',
            titre: 'Vérifier la numérotation séquentielle annuelle des factures',
            besoin: 'Garantir un numéro de facture unique et traçable, conforme à un usage comptable par exercice.',
            fonctionnement:
              'Chaque facture reçoit un numéro de la forme ANNÉE_0001 : l’exercice, puis un compteur sur quatre chiffres. Les ÉCRANS n’affichent que le compteur — l’exercice est celui qu’on filtre, et le répéter sur chaque ligne n’apprend rien ; le numéro complet reste celui qui est stocké et repris sur les éditions.',
            etapes: ['Générer une facture en début d’année', 'Vérifier le numéro attribué selon le paramètre de remise à zéro'],
            resultatAttendu:
              'Le numéro attribué respecte le comportement configuré (remise à zéro ou continuité) sans jamais dupliquer un numéro existant.',
          },
        ],
      },
      {
        nom: 'Édition de facturation — génération groupée',
        accesCode: 'facturation.edition',
        description: 'Registre de services : par groupe, par sélection de bons/BL, par type de tiers payant, tout générer.',
        scenarios: [
          {
            id: 'FAC-04',
            titre: 'Générer les factures de tout un groupe de tiers payants',
            besoin: 'Facturer en une seule opération tous les tiers payants rattachés à un même groupe, plutôt qu’un par un.',
            fonctionnement:
              'Le mode "par groupe" applique la même mécanique de regroupement et de numérotation que la génération unitaire, mais à tous les tiers payants du groupe sélectionné.',
            etapes: ['Ouvrir l’onglet "Édition"', 'Choisir le mode "Groupe"', 'Sélectionner le groupe et la période', 'Générer'],
            resultatAttendu:
              'Une facture est produite pour chaque tiers payant du groupe, avec le même code de génération pour tout le lot.',
          },
          {
            id: 'FAC-05',
            titre: 'Générer les factures par type de tiers payant',
            besoin: 'Facturer en une fois tous les organismes d’un même type (ex. toutes les mutuelles), sans les sélectionner un par un.',
            fonctionnement:
              'Le mode "par type" applique le même calcul que la génération unitaire à tous les tiers payants partageant le type sélectionné.',
            etapes: ['Choisir le mode "Type de tiers payant"', 'Sélectionner le type et la période', 'Générer'],
            resultatAttendu: 'Une facture est produite pour chaque tiers payant du type choisi ayant des ventes à facturer.',
          },
          {
            id: 'FAC-06',
            titre: 'Générer des factures à partir d’une sélection manuelle de bons/BL',
            besoin:
              'Facturer précisément un sous-ensemble de bons de livraison/ventes choisis manuellement, plutôt que tout ce qui est éligible sur la période.',
            fonctionnement:
              'Le mode "sélection de bons" ne facture que les bons explicitement cochés par l’utilisateur, pas l’intégralité de ce qui est facturable sur la période.',
            etapes: ['Choisir le mode "Sélection de bons"', 'Cocher les bons à facturer', 'Générer'],
            resultatAttendu: 'Seuls les bons sélectionnés sont facturés ; les autres restent disponibles pour une facturation ultérieure.',
          },
          {
            id: 'FAC-07',
            titre: 'Générer toutes les factures éligibles ("tout générer")',
            besoin: 'Facturer en une seule action tout ce qui est facturable sur une période, tous tiers payants confondus.',
            fonctionnement:
              'Le mode "tout générer" applique la génération à l’ensemble des tiers payants ayant des lignes facturables sur la période, en une seule opération.',
            etapes: ['Choisir le mode "Tout générer"', 'Sélectionner la période', 'Générer'],
            resultatAttendu:
              'Une facture est produite pour chaque tiers payant ayant des ventes facturables sur la période, avec un code de génération commun.',
            // Masqué : aucun mode « tout générer » n'existe. L'édition offre quatre modes —
            // par sélection de bons, par type, par tiers-payant, par groupe (FAC-04 à
            // FAC-06) — et le mode « Sélection massive » qui s'en approchait est commenté
            // dans `MODE_EDITIONS_FACTURE` depuis longtemps. Facturer tout revient à passer
            // les groupes l'un après l'autre.
            hidden: true,
          },
        ],
      },
      {
        nom: 'Liste et détail des factures',
        accesCode: 'facturation.factures',
        description:
          'Un portefeuille filtrable et exportable pour retrouver une facture, isoler les impayés et préparer les actions de recouvrement.',
        scenarios: [
          {
            id: 'FAC-08',
            titre: 'Rechercher une facture existante',
            besoin: 'Retrouver rapidement une facture précise parmi toutes celles émises, pour suivi ou réclamation d’un tiers payant.',
            fonctionnement:
              'Les filtres de la barre d’outils interrogent la base des factures selon les critères choisis : période, statut, tiers payant, et les indicateurs « Groupées » et « Provisoires ».',
            etapes: ['Ouvrir l’onglet « Factures »', 'Filtrer par tiers payant, période ou statut'],
            resultatAttendu: 'La liste des factures correspond exactement aux critères saisis.',
          },
          {
            id: 'FAC-09',
            titre: 'Consulter le détail d’une facture (panneau maître-détail)',
            besoin:
              'Vérifier précisément quelles ventes et quels règlements composent une facture avant de la contester ou de la clôturer.',
            fonctionnement:
              'Le panneau détail relie la facture sélectionnée aux ventes qui la composent et aux règlements déjà reçus, sans recalcul qui diverge de la source.',
            etapes: [
              'Sélectionner une facture dans la liste',
              'Parcourir les onglets du panneau : bons facturés, versements reçus, avoirs',
            ],
            resultatAttendu: 'Le détail affiché correspond exactement aux ventes et règlements liés à la facture.',
          },
          {
            id: 'FAC-10',
            titre: 'Exporter une facture en PDF',
            besoin: 'Transmettre un document formel au tiers payant ou l’archiver.',
            fonctionnement: 'Le PDF généré reprend fidèlement les lignes et totaux de la facture telle qu’enregistrée.',
            etapes: ['Ouvrir la facture', 'Lancer l’export PDF'],
            resultatAttendu: 'Le PDF produit est fidèle au contenu de la facture.',
          },
          {
            id: 'FAC-49',
            titre: 'Filtrer et exporter le portefeuille de factures',
            besoin:
              'Construire rapidement un état de facturation ciblé pour une relance, un contrôle ou une transmission à la comptabilité.',
            fonctionnement:
              'La liste distingue les factures groupées des factures individuelles et permet d’inclure les provisoires, de choisir une période, un statut et un ou plusieurs tiers payants ou groupes. L’export Excel reprend le périmètre obtenu afin de poursuivre l’analyse ou de le partager.',
            etapes: [
              'Ouvrir l’onglet "Factures"',
              'Choisir le type de facture et les critères de période, statut et organisme',
              'Lancer la recherche',
              'Exporter le résultat en Excel si nécessaire',
            ],
            resultatAttendu:
              'La liste et le fichier Excel portent sur le même périmètre de factures et respectent tous les critères sélectionnés.',
          },
        ],
      },
      {
        nom: 'Pilotage du portefeuille de factures',
        accesCode: 'facturation.factures',
        accesSuffixe: 'bandeau d’indicateurs en tête de liste',
        description: 'Indicateurs de recouvrement et traitement groupé des factures encore impayées.',
        scenarios: [
          {
            id: 'FAC-45',
            titre: 'Piloter le recouvrement grâce aux indicateurs de facturation',
            besoin:
              'Mesurer immédiatement le volume facturé, le niveau de recouvrement et l’urgence des relances sans analyser chaque facture séparément.',
            fonctionnement:
              'Le bandeau de pilotage consolide le montant et le nombre de factures, le montant réglé et son taux de recouvrement, le restant dû avec le nombre d’impayés, ainsi que le nombre de factures dont l’échéance est dépassée.',
            etapes: ['Ouvrir l’onglet "Factures"', 'Comparer le total facturé, le montant réglé, le restant dû et les retards'],
            resultatAttendu:
              'Les indicateurs donnent une vision cohérente et immédiatement exploitable du portefeuille de factures et des relances prioritaires.',
          },
          {
            id: 'FAC-46',
            titre: 'Supprimer en lot des factures impayées créées par erreur',
            besoin:
              'Nettoyer rapidement plusieurs factures erronées avant tout règlement, sans répéter la suppression facture par facture.',
            fonctionnement:
              'La sélection multiple active une action groupée protégée par confirmation. Seules les factures encore impayées sont éligibles ; les factures déjà réglées ou partiellement réglées sont conservées afin de préserver la traçabilité financière.',
            prerequis: 'Les factures à supprimer sont au statut impayé et l’utilisateur dispose du droit de suppression.',
            etapes: ['Sélectionner plusieurs factures impayées', 'Choisir "Supprimer la sélection"', 'Confirmer l’opération'],
            resultatAttendu:
              'Les factures impayées éligibles sont supprimées de la liste ; aucune facture ayant déjà reçu un règlement n’est supprimée.',
          },
        ],
      },
      {
        nom: 'Règlements de facture',
        accesCode: 'facturation.factures',
        accesSuffixe: 'facture sélectionnée ▸ enregistrement du règlement',
        scenarios: [
          {
            id: 'FAC-11',
            titre: 'Enregistrer un règlement reçu d’un tiers payant',
            besoin:
              'Constater qu’un tiers payant a payé (totalement ou partiellement) une facture, afin de suivre les créances restant dues.',
            fonctionnement:
              'Chaque règlement (montant, mode de paiement, banque le cas échéant, référence, commentaire) est enregistré comme un paiement distinct rattaché à la facture.',
            prerequis: 'Une facture émise est en attente de règlement.',
            etapes: ['Ouvrir la facture', 'Saisir le règlement (montant, mode, référence)', 'Valider'],
            resultatAttendu: 'Le règlement apparaît dans l’historique de la facture avec son mode et sa référence.',
          },
          {
            id: 'FAC-12',
            titre: 'Consulter le solde et le statut d’une facture après plusieurs règlements partiels',
            besoin: 'Vérifier ce qu’il reste réellement dû quand un tiers payant règle en plusieurs fois.',
            fonctionnement:
              'Le montant réglé de la facture est la somme de tous les paiements enregistrés ; il est comparé au montant net facturé pour déterminer le solde et faire évoluer automatiquement le statut (réglé / partiel / en attente).',
            prerequis: 'Au moins un règlement partiel a été enregistré sur la facture.',
            etapes: ['Ouvrir la facture', 'Consulter le solde et le statut après un nouveau règlement partiel'],
            resultatAttendu: 'Le solde et le statut affichés correspondent exactement à la somme des règlements enregistrés.',
          },
          {
            id: 'FAC-40',
            titre: 'Consulter l’historique des règlements reçus',
            besoin:
              'Retrouver tous les règlements reçus sur une période, par tiers payant ou par groupe de tiers payants, sans devoir rouvrir chaque facture une par une.',
            fonctionnement:
              'L’historique liste tous les règlements enregistrés, filtrables par date et par tiers payant ou par groupe de tiers payants (mode groupé), avec le détail d’un règlement affiché à droite de la liste, sans la quitter : les dossiers qu’il a soldés pour un règlement simple ; pour un règlement groupé, les factures couvertes, puis les dossiers de celle qu’on choisit.',
            etapes: [
              'Ouvrir l’historique des règlements',
              'Filtrer par date et par tiers payant ou groupe',
              'Cliquer sur un règlement pour afficher son détail à droite de la liste',
            ],
            resultatAttendu:
              'Les règlements affichés correspondent exactement aux filtres appliqués, et le détail d’un règlement liste les factures qu’il couvre réellement.',
          },
          {
            id: 'FAC-41',
            titre: 'Exporter l’historique des règlements (PDF/Excel)',
            besoin: 'Transmettre ou archiver la liste des règlements reçus sur une période donnée.',
            fonctionnement: 'L’export reprend la liste des règlements telle que filtrée à l’écran (période, tiers payant ou groupe).',
            etapes: ['Filtrer l’historique des règlements selon la période et le tiers payant souhaités', 'Lancer l’export PDF ou Excel'],
            resultatAttendu: 'Le fichier exporté correspond exactement à la liste filtrée affichée à l’écran.',
          },
        ],
      },
      {
        nom: 'Récapitulatif mensuel de facturation',
        accesCode: 'facturation.recapitulatif',
        scenarios: [
          {
            id: 'FAC-13',
            titre: 'Consulter le récapitulatif mensuel (facturé / réglé / en attente)',
            besoin:
              'Avoir une vision globale de ce qui a été facturé, réglé et reste en attente sur une période, sans dépouiller chaque facture.',
            fonctionnement:
              'Le récapitulatif agrège, pour la période sélectionnée, les factures et leurs règlements afin de produire les totaux facturé / réglé / en attente, à comparer avec le détail des factures individuelles.',
            etapes: ['Ouvrir l’onglet "Récapitulatif"', 'Sélectionner une période'],
            resultatAttendu:
              'Les totaux (facturé, réglé, en attente) sont cohérents avec les factures et règlements sous-jacents de la période.',
          },
          {
            id: 'FAC-14',
            titre: 'Exporter le récapitulatif mensuel (PDF/Excel)',
            besoin: 'Transmettre la synthèse mensuelle de facturation à la comptabilité ou à la direction.',
            fonctionnement: 'L’export reprend fidèlement les totaux et le détail du récapitulatif affiché à l’écran.',
            etapes: ['Ouvrir le récapitulatif', 'Lancer l’export PDF ou Excel'],
            resultatAttendu: 'Le fichier exporté correspond exactement aux données affichées à l’écran.',
          },
        ],
      },
      {
        nom: 'Rapprochement des règlements',
        accesCode: 'facturation.rapprochement',
        description:
          'Un poste de contrôle et d’encaissement qui chiffre les écarts, hiérarchise les retards et permet de régulariser sans quitter le rapprochement.',
        scenarios: [
          {
            id: 'FAC-15',
            titre: 'Consulter le rapprochement par tiers payant ou groupe',
            besoin: 'Détecter les tiers payants qui n’ont pas réglé le montant exact attendu, pour relance ou contestation.',
            fonctionnement:
              'Les factures sont regroupées par tiers payant (ou par groupe pour les factures groupées) ; l’écart affiché est toujours "montant net facturé moins somme des règlements reçus" — positif signale un impayé total ou partiel, nul une facture soldée. Les factures groupées apparaissent sous le nom du groupe, pas de chaque tiers payant membre.',
            etapes: ['Ouvrir l’onglet "Rapprochement"', 'Consulter les écarts par tiers payant ou groupe'],
            resultatAttendu:
              'Les écarts affichés reflètent fidèlement facturé moins réglé, avec le regroupement correct pour les factures groupées.',
          },
          {
            id: 'FAC-16',
            titre: 'Comparer chaque facture à son échéance de règlement',
            besoin: 'Prioriser les relances selon le retard réel de paiement, pas seulement selon le montant dû.',
            fonctionnement:
              'L’échéance est calculée en ajoutant à la date de facture un délai de règlement propre au tiers payant, ou à défaut un délai global par défaut.',
            etapes: ['Ouvrir le rapprochement', 'Trier ou filtrer par échéance dépassée'],
            resultatAttendu:
              'L’échéance affichée par facture correspond à la date de facture plus le délai applicable (spécifique ou par défaut).',
          },
          {
            id: 'FAC-17',
            titre: 'Consulter le détail des règlements reçus pour une facture en écart',
            besoin: 'Vérifier quels règlements ont déjà été reçus avant de relancer un tiers payant.',
            fonctionnement:
              'Chaque règlement reçu (date, montant, mode, banque) reste consultable facture par facture depuis le rapprochement.',
            etapes: ['Ouvrir une facture en écart depuis le rapprochement', 'Consulter le détail de ses règlements'],
            resultatAttendu: 'Le détail des règlements affiché correspond exactement aux règlements réellement enregistrés sur la facture.',
          },
          {
            id: 'FAC-18',
            titre: 'Exporter l’état de rapprochement (PDF/Excel)',
            besoin: 'Partager l’état des impayés avec la comptabilité ou en réunion de recouvrement.',
            fonctionnement:
              'L’export reprend l’intégralité des lignes de rapprochement (organisme, facture, échéance, écart) affichées à l’écran.',
            etapes: ['Ouvrir le rapprochement', 'Lancer l’export PDF ou Excel'],
            resultatAttendu: 'Le fichier exporté contient les mêmes lignes et écarts que ceux affichés à l’écran.',
          },
          {
            id: 'FAC-50',
            titre: 'Piloter le rapprochement avec ses indicateurs de recouvrement',
            besoin: 'Évaluer immédiatement l’exposition financière et identifier les organismes à traiter en priorité.',
            fonctionnement:
              'Le bandeau du rapprochement consolide le total facturé, le total réglé, l’écart restant, le taux de recouvrement, le nombre d’organismes et le nombre de lignes en retard. Les indicateurs sont recalculés à partir des lignes du périmètre recherché.',
            etapes: [
              'Ouvrir le rapprochement',
              'Appliquer les filtres souhaités',
              'Comparer les montants, le taux, les organismes et les retards',
            ],
            resultatAttendu:
              'Les indicateurs correspondent aux lignes affichées et rendent immédiatement visibles le montant à recouvrer et les retards à traiter.',
          },
          {
            id: 'FAC-51',
            titre: 'Enregistrer un règlement directement pendant le rapprochement',
            besoin:
              'Pointer un versement reçu au moment même du contrôle, sans interrompre le rapprochement pour retrouver la facture dans un autre écran.',
            fonctionnement:
              'Depuis une ligne en écart, l’utilisateur ouvre la saisie du règlement, renseigne le montant et les informations de paiement, puis valide. Le rapprochement est rechargé pour actualiser le réglé, l’écart, le statut et les indicateurs ; une preuve de règlement peut ensuite être imprimée.',
            prerequis: 'La ligne de facture présente un montant restant à régler et l’utilisateur est autorisé à enregistrer un règlement.',
            etapes: [
              'Ouvrir le détail d’un organisme en écart',
              'Choisir la facture concernée',
              'Saisir et valider le règlement',
              'Contrôler l’actualisation du rapprochement',
            ],
            resultatAttendu:
              'Le règlement est rattaché à la bonne facture et tous les soldes et indicateurs du rapprochement sont immédiatement recalculés.',
          },
          {
            id: 'FAC-47',
            titre: 'Annuler un règlement saisi par erreur depuis le rapprochement',
            besoin: 'Corriger un versement attribué à tort sans fausser durablement le solde et le taux de recouvrement du tiers payant.',
            fonctionnement:
              'Le règlement sélectionné est annulé depuis le détail du rapprochement, puis l’état complet est rechargé pour recalculer le réglé, le restant dû, le statut et les indicateurs associés.',
            prerequis: 'Un règlement erroné existe sur une facture affichée dans le rapprochement.',
            etapes: ['Ouvrir le tiers payant dans le rapprochement', 'Repérer le règlement erroné', 'Lancer son annulation'],
            resultatAttendu:
              'Le règlement disparaît du calcul et le solde, le statut de la facture et les indicateurs de recouvrement sont actualisés.',
          },
          {
            id: 'FAC-48',
            titre: 'Imprimer le ticket d’un règlement enregistré depuis le rapprochement',
            besoin: 'Remettre ou archiver immédiatement une preuve du versement reçu pendant le pointage des factures.',
            fonctionnement:
              'Après l’enregistrement, une confirmation propose l’impression du ticket ; l’application utilise l’impression classique dans le navigateur ou le flux ESC/POS dans l’application desktop.',
            prerequis: 'Un règlement vient d’être enregistré depuis le rapprochement.',
            etapes: ['Enregistrer le règlement de la facture', 'Accepter la proposition d’impression du ticket'],
            resultatAttendu: 'Le justificatif du règlement est envoyé au circuit d’impression adapté au poste utilisé.',
          },
        ],
      },
      {
        nom: 'Avoirs de facturation',
        accesCode: 'facturation.avoirs',
        scenarios: [
          {
            id: 'FAC-19',
            titre: 'Créer un avoir en brouillon sur une facture',
            besoin: 'Préparer la correction d’une facture déjà émise (rejet partiel, erreur de tarification) sans encore l’appliquer.',
            fonctionnement: 'L’avoir brouillon est modifiable et sans effet comptable tant qu’il n’est pas émis.',
            prerequis: 'Une facture validée existe.',
            etapes: ['Ouvrir l’onglet "Avoirs"', 'Créer l’avoir en brouillon sur la facture et les lignes concernées'],
            resultatAttendu: 'L’avoir est créé au statut brouillon, modifiable, sans impact sur le solde de la facture.',
          },
          {
            id: 'FAC-20',
            titre: 'Émettre un avoir',
            besoin: 'Figer un avoir préparé pour qu’il ne soit plus modifiable, avant de l’appliquer réellement.',
            fonctionnement:
              'L’émission ne fonctionne que sur un avoir au statut brouillon ; elle le fige sans encore réduire le solde de la facture.',
            prerequis: 'L’avoir est au statut brouillon.',
            etapes: ['Ouvrir l’avoir en brouillon', 'Émettre l’avoir'],
            resultatAttendu:
              'L’avoir passe au statut émis et n’est plus modifiable ; une tentative sur un avoir non-brouillon est refusée.',
          },
          {
            id: 'FAC-21',
            titre: 'Imputer un avoir sur sa facture d’origine',
            besoin: 'Appliquer réellement l’avoir pour réduire ce que doit le tiers payant.',
            fonctionnement:
              'L’imputation ne fonctionne que sur un avoir émis ; elle déduit définitivement son montant du solde de la facture d’origine.',
            prerequis: 'L’avoir est au statut émis.',
            etapes: ['Ouvrir l’avoir émis', 'Imputer sur la facture'],
            resultatAttendu: 'Le solde de la facture est réduit du montant de l’avoir, qui passe au statut imputé.',
          },
          {
            id: 'FAC-22',
            titre: 'Annuler un avoir avant imputation',
            besoin: 'Renoncer à un avoir créé par erreur, tant qu’il n’a pas encore réduit le solde d’une facture.',
            fonctionnement:
              'L’annulation est possible en brouillon ou émis, mais jamais après imputation, pour ne pas rouvrir un solde déjà soldé.',
            prerequis: 'L’avoir n’est pas encore imputé.',
            etapes: ['Ouvrir l’avoir', 'Annuler avec un motif'],
            resultatAttendu: 'L’avoir passe au statut annulé ; une tentative sur un avoir déjà imputé est refusée.',
          },
          {
            id: 'FAC-23',
            titre: 'Rechercher et exporter les avoirs (liste, PDF, Excel)',
            besoin: 'Retrouver un avoir précis et produire un justificatif ou un export comptable.',
            fonctionnement:
              'La recherche filtre par tiers payant, période, statut ou numéro d’avoir ; l’export PDF/Excel reprend fidèlement les avoirs correspondants.',
            etapes: ['Ouvrir la liste des avoirs', 'Filtrer selon les critères souhaités', 'Lancer un export PDF ou Excel si besoin'],
            resultatAttendu: 'La liste et l’export correspondent exactement aux critères de recherche appliqués.',
          },
        ],
      },
      {
        nom: 'Planification / automatisation de la facturation',
        accesCode: 'facturation.automatisation',
        scenarios: [
          {
            id: 'FAC-24',
            titre: 'Rattacher des organismes à une planification de facturation',
            besoin: 'Éviter de générer manuellement chaque mois les mêmes factures pour des tiers payants récurrents.',
            fonctionnement:
              'Les planifications ne se créent pas une par une : le système en pose une par périodicité (quinzaine, mensuelle, bimensuelle) et par nature de facture (définitive ou provisoire). C’est la PÉRIODICITÉ portée par chaque organisme qui l’y rattache — une planification couvre tous les tiers payants et groupes déclarés sur sa périodicité.',
            etapes: [
              'Ouvrir l’onglet "Automatisation" et choisir la nature des factures (définitives ou provisoires)',
              'Ouvrir le détail d’une périodicité et son sous-onglet "Tiers payants"',
              'Inclure ou exclure des organismes, ou leur appliquer une périodicité en lot',
            ],
            resultatAttendu:
              'Les organismes retenus relèvent de la planification correspondant à leur périodicité, et seront facturés à son prochain déclenchement.',
          },
          {
            id: 'FAC-25',
            titre: 'Activer ou désactiver une planification',
            besoin: 'Suspendre temporairement une planification (ex. changement de contrat avec le tiers payant) sans la supprimer.',
            fonctionnement:
              'Une planification désactivée ne se déclenche plus automatiquement ; sa réactivation recalcule sa prochaine exécution si celle-ci est passée ou absente.',
            etapes: ['Ouvrir la planification', 'Basculer son statut actif/inactif'],
            resultatAttendu: 'Une planification désactivée ne s’exécute plus tant qu’elle n’est pas réactivée.',
          },
          {
            id: 'FAC-26',
            titre: 'Déclencher une planification manuellement',
            besoin: 'Forcer l’exécution d’une planification avant son échéance automatique (ex. clôture anticipée du mois).',
            fonctionnement:
              'L’exécution manuelle applique exactement la même logique que le déclenchement automatique (groupes éligibles en premier, puis tiers payants individuels non couverts), sans attendre l’heure programmée.',
            etapes: ['Ouvrir la planification', 'Lancer "Exécuter maintenant"'],
            resultatAttendu:
              'Les factures sont générées comme si la planification s’était déclenchée automatiquement, et l’historique enregistre cette exécution.',
          },
          {
            id: 'FAC-27',
            titre: 'Consulter l’historique d’exécution d’une planification',
            besoin: 'Vérifier que chaque échéance a bien été traitée, ou diagnostiquer un échec.',
            fonctionnement:
              'Chaque exécution (succès ou échec, avec message d’erreur le cas échéant) est historisée avec sa période traitée et son code de génération.',
            etapes: ['Ouvrir la planification', 'Consulter son historique d’exécution'],
            resultatAttendu: 'L’historique liste chaque exécution avec son statut, sans période oubliée ni doublon.',
          },
        ],
      },
      {
        nom: 'Certification fiscale électronique (FNE)',
        accesCode: 'facturation.factures',
        accesSuffixe: 'facture sélectionnée ▸ certification FNE',
        description: 'Certification DGI (Facture Normalisée Électronique).',
        scenarios: [
          {
            id: 'FAC-28',
            titre: 'Certifier une facture unitaire auprès de la DGI (FNE)',
            besoin: 'Répondre à l’obligation réglementaire de certification électronique des factures auprès de l’administration fiscale.',
            fonctionnement:
              'La facture est convertie au format attendu par le service FNE et transmise ; l’officine émettrice, le tiers payant et les lignes de facture sont mappés vers la structure de facture normalisée.',
            prerequis: 'La facture existe et le tiers payant a des coordonnées valides (voir contrôle ci-dessous).',
            etapes: ['Ouvrir la facture', 'Lancer "Certifier"'],
            resultatAttendu: 'La facture est certifiée et la réponse de certification (numéro, statut) est associée à la facture.',
          },
          {
            id: 'FAC-29',
            titre: 'Certifier un groupe de factures en une seule opération',
            besoin: 'Certifier en une fois toutes les factures individuelles d’un groupe de tiers payants, sans les ouvrir une par une.',
            fonctionnement: 'Chaque facture individuelle rattachée au groupe est certifiée séparément auprès de la DGI, à la suite.',
            prerequis: 'Le groupe de factures contient au moins une facture tiers payant.',
            etapes: ['Ouvrir la facture groupée', 'Lancer "Certifier le groupe"'],
            resultatAttendu: 'Chaque facture membre du groupe est certifiée individuellement.',
            // Masqué : certifier un GROUPE envoie autant de factures réelles au service de
            // la DGI qu'il compte de membres. Une campagne de captures ne peut pas produire
            // d'actes fiscaux, et une certification ne se rétracte pas. Le mécanisme est
            // celui de FAC-28, appliqué en boucle aux membres du groupe.
            hidden: true,
          },
          {
            id: 'FAC-30',
            titre: 'Bloquer la certification si les coordonnées du tiers payant sont incomplètes',
            besoin: 'Éviter un rejet par la DGI en s’assurant que les informations obligatoires du client sont présentes avant l’envoi.',
            fonctionnement:
              'La certification exige que le tiers payant ait un numéro de téléphone et une adresse email renseignés ; en leur absence, la certification est refusée avant tout envoi.',
            prerequis: 'Le tiers payant n’a pas de téléphone ou pas d’email renseigné.',
            etapes: ['Tenter de certifier une facture d’un tiers payant sans téléphone/email'],
            resultatAttendu:
              'La certification est refusée avec un message explicite demandant de compléter les coordonnées du tiers payant.',
          },
          {
            id: 'FAC-31',
            titre: 'Distinguer le template de facture B2C/B2B selon la catégorie du tiers payant',
            besoin: 'Respecter le format attendu par la DGI selon qu’il s’agit d’un particulier (carnet) ou d’une entreprise/organisme.',
            fonctionnement:
              'Un tiers payant de catégorie "carnet" est certifié avec un gabarit B2C ; les autres catégories utilisent le gabarit standard (B2B).',
            etapes: ['Certifier une facture d’un tiers payant "carnet"', 'Certifier une facture d’un tiers payant "assurance" ou autre'],
            resultatAttendu: 'Le gabarit de facture transmis à la DGI correspond à la catégorie réelle du tiers payant.',
            // Masqué : le gabarit retenu (B2C pour un carnet, B2B sinon) ne se constate
            // que dans le message ENVOYÉ à la DGI. L'observer supposerait de certifier pour
            // de bon deux factures d'organismes de catégories différentes.
            hidden: true,
          },
          {
            id: 'FAC-32',
            titre: 'Construire les lignes de facture FNE selon la catégorie du tiers payant',
            besoin: 'Transmettre un détail de facture conforme selon le type de partenaire (assureur vs autre organisme).',
            fonctionnement:
              'Pour un tiers payant de catégorie "assurance", les lignes sont regroupées par code de TVA produit ; pour les autres catégories, le détail produit par produit de la facture est transmis tel quel.',
            etapes: ['Certifier une facture d’un tiers payant assurance', 'Vérifier le regroupement des lignes par code TVA'],
            resultatAttendu: 'Les lignes transmises à la DGI respectent le regroupement attendu selon la catégorie du tiers payant.',
            // Masqué : le regroupement des lignes par code de TVA se lit lui aussi dans
            // le message transmis, pas à l'écran. Même raison que FAC-31 — et le journal du
            // serveur le trace déjà (`JSON payload`) pour qui doit le vérifier.
            hidden: true,
          },
          {
            id: 'FAC-33',
            titre: 'Activer ou désactiver la planification automatique de certification FNE',
            besoin:
              'Automatiser la certification des factures sans avoir à les certifier une par une, tout en gardant la main pour la suspendre.',
            fonctionnement:
              'Une planification (unique) de certification peut être activée ou désactivée ; une fois active, elle certifie automatiquement les factures en attente selon son déclenchement programmé.',
            etapes: ['Ouvrir la planification de certification FNE', 'Basculer son statut actif/inactif'],
            resultatAttendu: 'Une planification désactivée ne certifie plus automatiquement de factures tant qu’elle n’est pas réactivée.',
          },
          {
            id: 'FAC-34',
            titre: 'Exécuter manuellement la certification des factures en attente',
            besoin: 'Forcer la certification immédiate de toutes les factures en attente sans attendre le déclenchement automatique.',
            fonctionnement:
              'Toutes les factures en attente de certification sont traitées une par une, chacune dans sa propre transaction isolée : l’échec de l’une ne bloque pas la certification des suivantes. Le résultat récapitule le nombre de succès et d’échecs.',
            etapes: ['Ouvrir la planification de certification FNE', 'Lancer "Exécuter maintenant"'],
            resultatAttendu:
              'Toutes les factures en attente sont traitées, avec un décompte exact des certifications réussies et échouées.',
          },
          {
            id: 'FAC-35',
            titre: 'Consulter l’historique des certifications FNE',
            besoin: 'Vérifier quelles factures ont été certifiées avec succès et lesquelles ont échoué, pour investiguer un rejet DGI.',
            fonctionnement: 'Chaque tentative de certification (manuelle ou planifiée) est historisée avec son statut.',
            etapes: ['Ouvrir la planification de certification FNE', 'Consulter son historique'],
            resultatAttendu: 'L’historique liste toutes les tentatives de certification avec leur statut réel.',
          },
          {
            id: 'FAC-42',
            titre: 'Consulter et imprimer le certificat FNE d’une facture',
            besoin: 'Obtenir le justificatif officiel de certification fiscale d’une facture, à présenter ou archiver.',
            fonctionnement:
              'Le certificat officiel est affiché depuis l’URL de token délivrée par la DGI pour la facture certifiée ; l’impression s’adapte au contexte (application desktop ou navigateur).',
            prerequis: 'La facture a été certifiée avec succès.',
            etapes: ['Ouvrir une facture certifiée', 'Consulter son certificat FNE', 'Lancer l’impression si besoin'],
            resultatAttendu: 'Le certificat officiel de la facture s’affiche et peut être imprimé.',
            // Masqué : le certificat s'affiche depuis l'URL de jeton délivrée par la DGI
            // pour une facture DÉJÀ certifiée. Le jeu de démonstration n'en contient aucune,
            // et en fabriquer une supposerait de certifier réellement (voir FAC-28).
            hidden: true,
          },
        ],
      },
      {
        nom: 'Gestion des tiers payants et groupes',
        accesCode: 'tiers-payant.tiers-payant',
        scenarios: [
          {
            id: 'FAC-36',
            titre: 'Créer un tiers payant',
            besoin:
              'Déclarer un nouvel organisme payeur (mutuelle, assurance, entreprise) afin de pouvoir vendre en tiers payant à ses affiliés.',
            fonctionnement:
              'Le tiers payant devient sélectionnable en vente dès son enregistrement, avec son propre taux de prise en charge.',
            etapes: [
              'Ouvrir « Tiers payants » et lancer « Nouveau tiers payant »',
              'Renseigner l’identité de l’organisme et ses règles de facturation (délai de règlement, périodicité, plafonds)',
              'Enregistrer',
            ],
            resultatAttendu:
              'Le tiers payant est utilisable en vente immédiatement. Le TAUX de prise en charge, lui, ne se règle pas ici : il appartient au lien entre l’organisme et chaque assuré, et se fixe sur la fiche du client (CLI-07).',
          },
          {
            id: 'FAC-37',
            titre: 'Modifier ou désactiver un tiers payant',
            besoin: 'Ajuster un taux de prise en charge qui change, ou arrêter un partenariat sans perdre l’historique de ses factures.',
            fonctionnement:
              'La désactivation retire le tiers payant des sélections possibles en vente, sans toucher aux factures et ventes déjà enregistrées.',
            etapes: ['Ouvrir la fiche tiers payant', 'Modifier ses paramètres ou le désactiver'],
            resultatAttendu: 'Un tiers payant désactivé n’est plus proposable en vente, mais son historique reste consultable.',
          },
          {
            id: 'FAC-38',
            titre: 'Créer un groupe de tiers payants',
            besoin: 'Mutualiser des règles par défaut (ex. taux de prise en charge standard) pour plusieurs organismes similaires.',
            fonctionnement: 'Le groupe porte des règles par défaut, surchargeables individuellement par chaque tiers payant membre.',
            etapes: ['Créer un groupe', 'Définir ses règles par défaut', 'Enregistrer'],
            resultatAttendu: 'Le groupe est disponible pour y rattacher des tiers payants.',
          },
          {
            id: 'FAC-39',
            titre: 'Associer ou retirer un tiers payant d’un groupe',
            besoin: 'Faire hériter (ou non) un tiers payant des règles et de la facturation groupée d’un groupe.',
            fonctionnement:
              'Un tiers payant associé à un groupe hérite de ses règles par défaut et devient éligible à la génération de facturation groupée ; son retrait le fait repasser en facturation individuelle uniquement.',
            etapes: ['Ouvrir la fiche tiers payant', 'L’associer à un groupe ou l’en retirer'],
            resultatAttendu:
              'Le tiers payant hérite (ou non) des règles du groupe et de son éligibilité à la facturation groupée selon l’association choisie.',
          },
        ],
      },
      {
        nom: 'Remises de fin d’année (RFA) fournisseurs',
        accesCode: 'facturation.remises-rfa',
        description: 'Onglet "Remises et avoirs" du menu Facturation — consultation des RFA et avoirs fournisseurs associés.',
        scenarios: [
          {
            id: 'FAC-43',
            titre: 'Consulter les remises de fin d’année accordées par fournisseur',
            besoin:
              'Suivre les remises de fin d’année (RFA) négociées avec chaque fournisseur, généralement liées au volume d’achat annuel.',
            fonctionnement: 'La liste présente, par fournisseur, les remises de fin d’année accordées sur la période.',
            etapes: ['Ouvrir l’onglet "Remises RFA"', 'Consulter la liste par fournisseur'],
            resultatAttendu: 'Les remises affichées correspondent aux RFA réellement accordées par fournisseur.',
          },
          {
            id: 'FAC-44',
            titre: 'Consulter les avoirs fournisseurs correspondant aux RFA',
            besoin: 'Vérifier que chaque remise de fin d’année a bien donné lieu à un avoir fournisseur exploitable.',
            fonctionnement: 'Le second onglet liste les avoirs fournisseurs générés en contrepartie des remises de fin d’année.',
            etapes: ['Ouvrir l’onglet "Avoirs" de "Remises RFA"', 'Consulter les avoirs correspondants'],
            resultatAttendu: 'Les avoirs affichés correspondent aux RFA accordées sur la période consultée.',
          },
        ],
      },
    ],
  },
  {
    id: 'ACH',
    nom: 'Achats, Commandes & Fournisseurs',
    icone: 'fa-solid fa-truck',
    description:
      'Une chaîne d’approvisionnement maîtrisée de bout en bout : PharmaSmart transforme les besoins réels du stock en commandes, automatise les échanges fournisseur, fiabilise chaque réception, détecte les écarts et sécurise les retours, avoirs et règlements.',
    fonctionnalites: [
      {
        nom: 'Commande fournisseur — création & édition',
        accesCode: 'commande.suggestions',
        description:
          'De la commande urgente à l’import d’un fichier complet, l’équipe gagne du temps tout en conservant la maîtrise des quantités, prix, fournisseurs et reliquats.',
        scenarios: [
          {
            id: 'ACH-01',
            titre: 'Créer une commande fournisseur',
            besoin: 'Commander ponctuellement des produits à un fournisseur, hors mécanismes automatiques.',
            fonctionnement:
              'La commande est créée en statut "en attente" avec ses lignes produit/quantité, sans impact sur le stock à ce stade.',
            etapes: ['Sélectionner un fournisseur', 'Ajouter les produits et quantités', 'Valider la commande'],
            resultatAttendu: 'La commande est créée en statut "en attente", rattachée au fournisseur.',
          },
          {
            id: 'ACH-01b',
            titre: 'Créer une commande rapide',
            besoin: 'Saisir très vite une commande urgente (rupture constatée au comptoir) sans passer par l’écran de saisie complet.',
            fonctionnement:
              'Un mode de saisie simplifié ("commande rapide") permet d’ajouter directement un produit et une quantité sans construire la commande écran par écran.',
            etapes: ['Ouvrir la saisie rapide', 'Scanner/rechercher le produit et la quantité', 'Valider'],
            resultatAttendu: 'Une commande (ou ligne ajoutée à une commande existante du fournisseur) est créée immédiatement.',
          },
          {
            id: 'ACH-02',
            titre: 'Ajouter une ligne à une commande existante',
            besoin: 'Compléter une commande non encore envoyée sans en recréer une nouvelle.',
            fonctionnement: 'Une ligne produit/quantité est ajoutée à la commande "en attente" ciblée.',
            etapes: ['Ouvrir la commande', 'Ajouter un produit et une quantité', 'Enregistrer'],
            resultatAttendu: 'La nouvelle ligne apparaît dans la commande avec les totaux recalculés.',
          },
          {
            id: 'ACH-73',
            titre: 'Importer les lignes d’une suggestion dans une commande existante',
            besoin:
              'Compléter une commande déjà créée avec les produits d’une suggestion de réapprovisionnement, en tout ou en partie, sans ressaisir chaque ligne manuellement.',
            fonctionnement:
              'Les suggestions actives ou validées peuvent être recherchées et filtrées par fournisseur ; le détail des lignes de chaque suggestion se déplie à la demande, et l’import peut porter soit sur la suggestion entière, soit uniquement sur les lignes sélectionnées. Une suggestion d’un fournisseur différent de celui de la commande est signalée avant import.',
            etapes: [
              'Ouvrir la commande',
              'Lancer "Depuis suggestion"',
              'Rechercher ou filtrer la suggestion par fournisseur',
              'Importer la suggestion entière, ou sélectionner puis importer certaines lignes',
            ],
            resultatAttendu: 'Les lignes importées (totalité ou sélection) apparaissent dans la commande avec les totaux recalculés.',
          },
          {
            id: 'ACH-03',
            titre: 'Modifier la quantité, le prix d’achat ou le CIP provisoire d’une ligne de commande',
            besoin: 'Corriger une erreur de saisie ou ajuster une commande avant son envoi au fournisseur.',
            fonctionnement:
              'Chaque ligne peut être corrigée indépendamment (quantité demandée, coût d’achat, ou code CIP provisoire en attendant sa validation).',
            etapes: ['Ouvrir la ligne à corriger', 'Modifier la valeur concernée', 'Enregistrer'],
            resultatAttendu: 'La ligne reflète la nouvelle valeur et les totaux de la commande sont recalculés.',
          },
          {
            id: 'ACH-04',
            titre: 'Supprimer une ligne ou une commande',
            besoin: 'Retirer un produit qui ne doit finalement pas être commandé, ou annuler une commande entière avant envoi.',
            fonctionnement:
              'La suppression d’une ligne retire uniquement ce produit ; la suppression de la commande l’efface entièrement si elle n’a pas encore été réceptionnée.',
            etapes: ['Sélectionner la ligne ou la commande', 'Confirmer la suppression'],
            resultatAttendu: 'La ligne ou la commande n’apparaît plus dans les commandes en attente.',
          },
          {
            id: 'ACH-05',
            titre: 'Fusionner plusieurs commandes',
            besoin: 'Regrouper plusieurs commandes en attente pour un même fournisseur afin de simplifier l’envoi et la réception.',
            fonctionnement:
              'Les lignes des commandes sélectionnées sont regroupées dans une commande unique (les doublons produit sont cumulés), les autres commandes étant supprimées.',
            prerequis: 'Les commandes à fusionner concernent le même fournisseur.',
            etapes: ['Sélectionner plusieurs commandes en attente du même fournisseur', 'Lancer "Fusionner"'],
            resultatAttendu: 'Une commande unique regroupe toutes les lignes ; les commandes d’origine disparaissent.',
          },
          {
            id: 'ACH-06',
            titre: 'Changer le grossiste (fournisseur) d’une commande',
            besoin: 'Rediriger une commande vers un autre fournisseur (rupture chez le grossiste habituel, meilleur tarif).',
            fonctionnement:
              'Le fournisseur de la commande est remplacé ; les prix d’achat des lignes peuvent être recalculés selon la grille du nouveau fournisseur.',
            etapes: [
              'Ouvrir la commande à rediriger',
              'Choisir le nouveau fournisseur dans le sélecteur de la commande',
              'Vérifier les prix des lignes, repris de la grille du nouveau grossiste',
            ],
            resultatAttendu:
              'La commande est rattachée au nouveau fournisseur ; chaque ligne prend le prix d’achat et le prix de vente de sa grille, et un produit qu’il ne référence pas reçoit un code provisoire.',
          },
          {
            id: 'ACH-07',
            titre: 'Repérer un produit déjà commandé et non livré',
            besoin: 'Éviter de commander deux fois le même produit par inattention, tant que la première commande n’est pas réceptionnée.',
            fonctionnement:
              'Le contrôle porte sur le PRODUIT, pas sur le fournisseur : tout produit inscrit dans une commande non réceptionnée porte la pastille « En commande » partout où il apparaît (catalogue, fiche produit, import d’une proposition). Le calcul des suggestions va plus loin et écarte purement et simplement ces produits, ainsi que ceux reçus récemment : un réapprovisionnement automatique ne peut donc pas redemander ce qui est déjà en route.',
            etapes: [
              'Ouvrir une commande en cours et relever un de ses produits',
              'Rechercher ce produit au catalogue',
              'Constater la pastille « En commande » sur sa ligne',
            ],
            resultatAttendu:
              'Le produit déjà commandé est signalé partout où on le rencontre, et n’est plus proposé au réapprovisionnement tant que la commande n’est pas livrée.',
          },
          {
            id: 'ACH-08',
            titre: 'Gérer le reliquat d’une commande partiellement livrée',
            besoin: 'Suivre ce qui reste à livrer après une réception partielle, sans perdre la trace de la quantité manquante.',
            fonctionnement:
              'Les quantités non reçues d’une commande partiellement réceptionnée peuvent être basculées dans un reliquat, qui redevient une commande de suivi pour le solde manquant.',
            prerequis: 'Une commande a été réceptionnée partiellement.',
            etapes: ['Ouvrir la commande partiellement reçue', 'Générer le reliquat', 'Vérifier la nouvelle commande de reliquat créée'],
            resultatAttendu: 'Une commande de reliquat contient exactement les quantités non livrées.',
          },
          {
            id: 'ACH-09',
            titre: 'Annuler une réception déjà finalisée (rollback)',
            besoin:
              'Corriger une réception validée par erreur (mauvaise commande finalisée, quantités fausses) sans repartir d’une régularisation manuelle de stock.',
            fonctionnement: 'Le rollback rouvre la commande clôturée et retire du stock les quantités qui avaient été réceptionnées.',
            prerequis: 'La commande a été finalisée par erreur.',
            etapes: ['Ouvrir la commande finalisée', 'Lancer "Rollback"', 'Confirmer'],
            resultatAttendu: 'La commande repasse en statut réceptionnable et le stock injecté par erreur est retiré.',
            // Masqué : non exposé dans l'application, et délibérément. L'endpoint existe
            // (`CommandServiceImpl.rollback`) mais il se borne à rebasculer le statut en
            // REQUESTED SANS retirer le stock déjà injecté : la commande redeviendrait
            // réceptionnable avec un stock compté deux fois. Tant que la reprise du stock
            // n'est pas écrite, l'offrir à l'écran serait plus dangereux que de s'en passer —
            // une réception fautive se corrige par un retour fournisseur (ACH-49) ou un
            // ajustement d'inventaire.
            hidden: true,
          },
          {
            id: 'ACH-10',
            titre: 'Consulter le tableau de bord des commandes',
            besoin: 'Suivre en un coup d’œil l’avancement des commandes en cours sans ouvrir chaque commande.',
            fonctionnement:
              'Le tableau de bord agrège les commandes par statut réel en base (en attente, en retard selon échéance, réceptionnées).',
            etapes: ['Ouvrir le tableau de bord des commandes', 'Vérifier les indicateurs'],
            resultatAttendu: 'Les compteurs affichés correspondent au statut réel des commandes en base.',
          },
          {
            id: 'ACH-64',
            titre: 'Créer une commande fournisseur en important un fichier',
            besoin:
              'Constituer rapidement une commande complète à partir d’un fichier fournisseur (catalogue, bon de commande grossiste) plutôt que de ressaisir chaque ligne manuellement.',
            fonctionnement:
              'L’import accepte un format prédéfini selon le grossiste (formats spécifiques pour certains grossistes reconnus, ou formats génériques CIP + quantité, avec ou sans prix d’achat) ; une fois traité, un résultat d’import indique les lignes importées et celles rejetées.',
            prerequis: 'Un fichier de commande au format attendu est disponible.',
            etapes: [
              'Lancer l’import d’une nouvelle commande',
              'Choisir le format correspondant au fournisseur',
              'Sélectionner le fichier',
              'Consulter le résultat de l’import',
            ],
            resultatAttendu:
              'Les lignes valides du fichier constituent la commande ; les lignes rejetées sont clairement identifiées dans le résultat d’import.',
          },
          {
            id: 'ACH-65',
            titre: 'Exporter une commande fournisseur (CSV ou PDF)',
            besoin: 'Transmettre ou archiver le détail d’une commande sous un format exploitable en dehors de l’application.',
            fonctionnement:
              'La commande peut être exportée en CSV (données brutes, ex. réimport ou tableur) ou imprimée en PDF (document de commande).',
            etapes: ['Ouvrir la commande', 'Lancer l’export CSV ou l’impression PDF'],
            resultatAttendu: 'Le fichier généré (CSV ou PDF) contient les lignes de la commande telles qu’enregistrées.',
          },
        ],
      },
      {
        nom: 'Suggestions de réapprovisionnement',
        accesCode: 'commande.suggestions',
        description:
          'Les ventes et seuils de stock deviennent des propositions de commande actionnables, ajustables et validables avant tout engagement fournisseur.',
        scenarios: [
          {
            id: 'ACH-11',
            titre: 'Consulter les suggestions de réapprovisionnement',
            besoin:
              'Voir en un endroit unique tous les produits à recommander (rupture, urgent, sous seuil), globalement ou par fournisseur.',
            fonctionnement:
              'Le tableau de bord unifié calcule pour chaque produit sous son seuil une quantité suggérée à partir de l’historique de vente et des paramètres de réapprovisionnement.',
            prerequis: 'Des produits sont sous le seuil de réapprovisionnement.',
            etapes: [
              'Ouvrir le tableau de bord unifié d’approvisionnement',
              'Filtrer par fournisseur ou par catégorie (rupture/urgent/sous seuil)',
            ],
            resultatAttendu: 'La liste reflète exactement les produits sous seuil au moment de la consultation.',
          },
          {
            id: 'ACH-12',
            titre: 'Ajouter un produit à une suggestion',
            besoin: 'Ajouter manuellement un produit à commander qui n’a pas été détecté automatiquement comme sous seuil.',
            fonctionnement:
              'Une ligne est ajoutée à la suggestion existante du fournisseur concerné, ou la quantité est cumulée si le produit y figure déjà.',
            etapes: ['Ouvrir la suggestion du fournisseur', 'Ajouter le produit et sa quantité'],
            resultatAttendu: 'Le produit apparaît dans la suggestion avec la quantité saisie.',
          },
          {
            id: 'ACH-13',
            titre: 'Corriger la quantité suggérée d’une ligne',
            besoin:
              'Ajuster une suggestion automatique jugée trop haute ou trop basse — le calcul ignore la promotion qui arrive, le colisage du grossiste et la trésorerie du mois.',
            fonctionnement:
              'La quantité s’édite dans la cellule, à même la grille. Une quantité corrigée est VERROUILLÉE — un cadenas la marque — et le recalcul suivant ne l’écrase pas. Deux avertissements non bloquants accompagnent la saisie : quantité non multiple du colisage, et quantité sous le minimum de commande du fournisseur. La remise à la valeur calculée n’est en revanche PAS offerte : le bouton existe dans l’écran mais y est masqué, faute d’implémentation côté serveur.',
            etapes: [
              'Ouvrir la proposition du fournisseur',
              'Corriger la quantité directement dans la grille — elle est alors verrouillée contre le prochain recalcul',
            ],
            resultatAttendu: 'La quantité affichée correspond à la valeur saisie, et le recalcul automatique ne la reprend plus.',
          },
          {
            id: 'ACH-14',
            titre: 'Supprimer une ligne ou une suggestion',
            besoin: 'Retirer un produit qui ne doit pas être commandé cette fois, ou nettoyer une suggestion obsolète.',
            fonctionnement:
              'La suppression d’une ligne retire uniquement ce produit de la suggestion ; la suppression de la suggestion l’efface entièrement.',
            etapes: ['Sélectionner la ligne ou la suggestion', 'Confirmer la suppression'],
            resultatAttendu: 'La ligne ou la suggestion n’apparaît plus dans la liste.',
          },
          {
            id: 'ACH-15',
            titre: 'Fusionner des suggestions d’un même fournisseur',
            besoin: 'Regrouper plusieurs suggestions générées séparément pour le même fournisseur avant de les commander.',
            fonctionnement:
              'Les lignes des suggestions sélectionnées sont réunies dans la plus récente ; la fusion est refusée si les suggestions ne concernent pas le même fournisseur.',
            prerequis: 'Toutes les suggestions à fusionner sont du même fournisseur.',
            etapes: ['Sélectionner plusieurs suggestions du même fournisseur', 'Lancer "Fusionner"'],
            resultatAttendu:
              'Une suggestion unique regroupe toutes les lignes ; une tentative sur des fournisseurs différents est rejetée avec un message explicite.',
          },
          {
            id: 'ACH-16',
            titre: 'Commander l’intégralité d’une suggestion',
            besoin: 'Transformer en commande fournisseur réelle une suggestion validée dans son ensemble.',
            fonctionnement:
              'Une commande est créée à partir de toutes les lignes de la suggestion, qui est ensuite supprimée (entièrement convertie).',
            etapes: ['Ouvrir la suggestion', 'Choisir "Commander"', 'Confirmer le fournisseur'],
            resultatAttendu: 'La commande est créée avec toutes les lignes de la suggestion, qui disparaît de la liste.',
          },
          {
            id: 'ACH-17',
            titre: 'Commander une sélection de lignes d’une suggestion',
            besoin: 'Commander seulement une partie des produits suggérés, en laissant le reste pour plus tard.',
            fonctionnement:
              'Seules les lignes cochées sont transformées en commande ; si des lignes restent non commandées, la suggestion reste ouverte avec ce reliquat.',
            etapes: ['Ouvrir la suggestion', 'Cocher les lignes à commander', 'Valider'],
            resultatAttendu:
              'Une commande est créée avec les lignes sélectionnées ; les lignes non sélectionnées restent dans la suggestion si elle n’est pas vidée entièrement.',
          },
          {
            id: 'ACH-18',
            titre: 'Valider une suggestion',
            besoin: 'Faire approuver une suggestion par un responsable avant de la commander, en gardant une trace de qui a validé.',
            fonctionnement:
              'La suggestion passe au statut "validée" avec l’utilisateur et la date de validation enregistrés ; cela ne crée pas encore la commande.',
            etapes: ['Ouvrir la suggestion', 'Choisir "Valider"'],
            resultatAttendu: 'La suggestion porte le statut validé, le nom du validateur et la date de validation.',
          },
          {
            id: 'ACH-19',
            // L'écran ne propose pas de « rejet » : une proposition dont on ne veut pas se
            // SUPPRIME, et c'est ce que couvre ACH-14. Masqué plutôt que réécrit, pour ne pas
            // laisser croire à un état « rejetée » qui n'existe pas dans le modèle de données.
            hidden: true,
            titre: 'Rejeter une suggestion',
            besoin: 'Écarter une suggestion jugée non pertinente (le produit ne doit pas être recommandé pour l’instant).',
            fonctionnement:
              'Le rejet supprime purement et simplement la suggestion : il n’existe pas de statut "rejetée" conservé en base.',
            etapes: ['Ouvrir la suggestion', 'Choisir "Rejeter"'],
            resultatAttendu: 'La suggestion disparaît de la liste, sans trace consultable a posteriori.',
          },
          {
            id: 'ACH-20',
            titre: 'Consulter le budget mensuel de commande',
            besoin: 'Vérifier, avant de commander, si le plafond d’achat mensuel fixé par la direction est déjà atteint ou dépassé.',
            fonctionnement:
              'Le montant déjà engagé ce mois (commandes envoyées ou réceptionnées) est comparé au budget mensuel configuré ; un dépassement est signalé sans bloquer systématiquement la commande.',
            etapes: ['Ouvrir l’indicateur de budget de commande', 'Comparer le montant engagé au plafond configuré'],
            resultatAttendu: 'Le montant restant (ou le dépassement) affiché correspond aux commandes réellement engagées ce mois.',
          },
          {
            id: 'ACH-21',
            titre: 'Exporter une suggestion en CSV ou PDF',
            besoin: 'Partager une suggestion avec un fournisseur ou l’archiver avant envoi.',
            fonctionnement: 'L’export reprend les lignes de la suggestion telles qu’affichées à l’écran au moment de l’export.',
            etapes: ['Ouvrir la suggestion', 'Lancer l’export CSV ou PDF'],
            resultatAttendu: 'Le fichier généré contient exactement les lignes et quantités de la suggestion.',
          },
          {
            id: 'ACH-22',
            titre: 'Générer des suggestions à partir des quantités vendues',
            besoin: 'Suggérer un réapprovisionnement basé directement sur ce qui a été vendu récemment, en complément du calcul par seuil.',
            fonctionnement:
              'Une liste de produits/quantités vendues est soumise ; seuls les produits éligibles (non exclus de la suggestion) génèrent une ligne de suggestion, avec option de se baser sur la quantité vendue elle-même.',
            etapes: ['Sélectionner la période ou la liste de produits vendus', 'Lancer la génération de suggestion depuis les ventes'],
            resultatAttendu:
              'Une suggestion est créée uniquement pour les produits éligibles, avec des quantités cohérentes avec les ventes constatées.',
            // Masqué : l'endpoint existe (`POST /api/suggestions/suggestion-quantite-produit-vendus`)
            // mais AUCUN écran ne l'appelle. Il servait à l'ancienne « commande rapide »,
            // retirée depuis. Le besoin — réapprovisionner d'après ce qui s'est vendu — est
            // couvert par le calcul SEMOIS (ACH-26, ACH-27), qui s'appuie sur la vente
            // moyenne mensuelle plutôt que sur une liste transmise à la main.
            hidden: true,
          },
        ],
      },
      {
        nom: 'Réapprovisionnement automatique (Semois)',
        accesCode: 'commande.dashboard',
        description:
          'Pilotage prédictif du stock : PharmaSmart classe automatiquement les produits par criticité, transforme les ventes en VMM pondérée, tient compte des délais, de la saisonnalité, de la rotation, des commandes en cours et de la péremption, puis génère automatiquement des propositions de commande par fournisseur selon la planification configurée.',
        scenarios: [
          {
            id: 'ACH-23',
            titre: 'Configurer une classe de criticité de réapprovisionnement',
            besoin:
              'Définir une politique de stock commune à un ensemble de produits (ex. même famille, même criticité) sans paramétrer chaque produit individuellement.',
            fonctionnement:
              'Pour chaque classe A+, A, B, C ou D, la politique définit notamment le coefficient de sécurité et la profondeur d’historique. La VMM donne davantage de poids aux mois récents et écarte les mois de rupture fournisseur documentée. La marge de sécurité = VMM × délai de livraison × coefficient de classe ÷ 30 × facteur saisonnier. Le stock objectif ajoute à la VMM cette marge et le stock consommé entre deux commandes ; il est plafonné à 3× la VMM lorsque la limite de péremption est active.',
            etapes: [
              'Ouvrir la configuration des classes',
              'Définir le coefficient de sécurité, l’historique et la limite de péremption',
              'Enregistrer',
              'Déclencher le recalcul ou attendre le traitement automatique',
            ],
            resultatAttendu: 'VMM, marge de sécurité, stock objectif et quantité proposée sont recalculés selon la politique de la classe.',
          },
          {
            id: 'ACH-24',
            titre: 'Choisir le modèle global de réapprovisionnement',
            besoin:
              'Adapter le niveau d’automatisation à la maturité de l’officine : calcul simple pour démarrer ou pilotage avancé selon la criticité et la saisonnalité.',
            fonctionnement:
              'Le paramétrage global permet de choisir entre le modèle Classique, basé sur une moyenne simple des ventes, et le modèle SEMOIS, basé sur la VMM pondérée, les classes A+ à D, la marge de sécurité et le facteur saisonnier.',
            etapes: [
              'Ouvrir la configuration du modèle de réapprovisionnement',
              'Comparer Classique et SEMOIS',
              'Sélectionner le modèle',
              'Enregistrer',
            ],
            resultatAttendu: 'Le modèle choisi devient le modèle global utilisé par les prochains calculs automatiques.',
          },
          {
            id: 'ACH-25',
            titre: 'Initialiser et classer le catalogue en masse',
            besoin: 'Mettre rapidement tout le catalogue sous pilotage SEMOIS sans configurer les produits un par un.',
            fonctionnement:
              'L’écran de configuration en masse peut initialiser tous les produits actifs non configurés en classe B, ou prévisualiser une proposition de classement issue de l’analyse ABC et de la rotation avant de créer les configurations. L’historique des ventes peut aussi être importé pour alimenter la VMM initiale.',
            etapes: [
              'Ouvrir la configuration SEMOIS en masse',
              'Choisir l’initialisation globale ou prévisualiser la classification ABC',
              'Contrôler la répartition proposée par classe',
              'Confirmer l’application',
            ],
            resultatAttendu:
              'Les produits éligibles disposent d’une configuration SEMOIS et la répartition appliquée correspond à la prévisualisation validée.',
          },
          {
            id: 'ACH-26',
            titre: 'Consulter le tableau de bord de réapprovisionnement automatique',
            besoin: 'Suivre l’état global du réapprovisionnement automatique (produits couverts, en alerte, non configurés).',
            fonctionnement:
              'Le tableau de bord consolide les ruptures, produits sous seuil, stocks corrects, surstocks, produits sans configuration, unités manquantes, répartition par classe et produits les plus urgents. La date du dernier calcul permet de vérifier la fraîcheur des résultats.',
            etapes: [
              'Ouvrir le tableau de bord SEMOIS',
              'Contrôler la fraîcheur du calcul',
              'Analyser les compteurs globaux, la répartition par classe et les produits urgents',
            ],
            resultatAttendu: 'Les indicateurs affichés reflètent l’état réel des stocks, configurations et derniers calculs SEMOIS.',
          },
          {
            id: 'ACH-27',
            titre: 'Consulter les suggestions SEMOIS, dont les urgentes',
            besoin: 'Distinguer les produits à recommander normalement de ceux nécessitant une action immédiate (urgence de rupture).',
            fonctionnement:
              'Une suggestion est urgente lorsque le stock actuel est inférieur à la marge de sécurité. La quantité nette proposée tient compte du stock virtuel : les quantités des commandes déjà envoyées et encore attendues sont déduites pour éviter de commander deux fois. La liste se filtre par criticité, fournisseur et urgence.',
            etapes: [
              'Ouvrir les suggestions SEMOIS',
              'Filtrer par urgence, classe ou fournisseur',
              'Comparer stock actuel, marge de sécurité, stock objectif et quantité à commander',
            ],
            resultatAttendu:
              'Les urgences correspondent aux stocks sous marge de sécurité et les commandes en attente ne sont pas proposées une seconde fois.',
          },
          {
            id: 'ACH-80',
            titre: 'Reclasser automatiquement les produits par criticité ABC/Pareto',
            besoin:
              'Adapter régulièrement la protection de stock à l’importance commerciale réelle de chaque produit, sans revue manuelle exhaustive du catalogue.',
            fonctionnement:
              'La classification automatique s’appuie sur le pourcentage de chiffre d’affaires cumulé et la fréquence de vente pour répartir les produits en A+, A, B, C ou D. Un produit de garde reste A+, un produit essentiel conserve un plancher de protection, les surcharges manuelles sont préservées et une hystérésis évite les changements de classe insignifiants. Après reclassification, le moteur relance le calcul SEMOIS pour appliquer immédiatement les nouvelles politiques.',
            etapes: [
              'Configurer les seuils Pareto et la fréquence minimale',
              'Lancer la reclassification ou attendre son échéance',
              'Contrôler la répartition avant/après et les changements',
              'Vérifier le recalcul SEMOIS enchaîné',
            ],
            resultatAttendu:
              'Les classes reflètent l’analyse Pareto, les exceptions métier restent protégées et les objectifs de stock sont recalculés après tout changement significatif.',
          },
          {
            id: 'ACH-81',
            titre: 'Générer et rafraîchir automatiquement les suggestions fournisseur',
            besoin:
              'Disposer régulièrement de propositions de commande à jour sans recalcul manuel produit par produit ni obligation de laisser les postes allumés en permanence.',
            fonctionnement:
              'À la fréquence configurée, le traitement automatique agrège les ventes, rafraîchit les données, recalcule SEMOIS puis crée ou actualise les suggestions regroupées par fournisseur. Dans le déploiement intégré, un rattrapage est également lancé au démarrage de l’application : si le poste ou le serveur était arrêté à l’heure planifiée, les calculs peuvent donc être remis à jour à la prochaine ouverture. La quantité comble l’écart entre stock objectif et stock virtuel, puis respecte le colisage fournisseur. Une ligne ajustée manuellement par le pharmacien n’est jamais écrasée par le traitement automatique.',
            etapes: [
              'Configurer la fréquence d’exécution adaptée aux horaires de l’officine',
              'Laisser s’exécuter le traitement à l’échéance ou au prochain démarrage',
              'Ouvrir les suggestions automatiques par fournisseur',
              'Vérifier une quantité calculée et une ligne précédemment ajustée manuellement',
            ],
            resultatAttendu:
              'Les suggestions sont actualisées par fournisseur et colisage, sans doublon de commande ni perte des arbitrages manuels.',
          },
          {
            id: 'ACH-82',
            titre: 'Exclure temporairement un produit des suggestions',
            besoin:
              'Suspendre un réapprovisionnement pendant une rupture fournisseur, un arrêt temporaire ou un arbitrage commercial, sans désactiver définitivement le produit.',
            fonctionnement:
              'L’exclusion enregistre une durée et un motif. Tant qu’elle est active, le produit est écarté des suggestions automatiques ; le pipeline le réintègre à l’expiration, ou l’utilisateur peut lever l’exclusion immédiatement.',
            etapes: [
              'Depuis les suggestions SEMOIS, exclure un produit',
              'Renseigner la durée et le motif',
              'Consulter les exclusions actives',
              'Lever l’exclusion ou vérifier sa réintégration à échéance',
            ],
            resultatAttendu:
              'Le produit disparaît temporairement des propositions puis redevient automatiquement éligible à la date prévue.',
          },
          {
            id: 'ACH-83',
            titre: 'Calculer automatiquement les seuils rayon et réserve',
            besoin:
              'Transformer les prévisions de vente en règles opérationnelles de rangement et de réassort, sans saisir séparément tous les seuils de chaque emplacement.',
            fonctionnement:
              'Lors du recalcul SEMOIS, les paramètres encore vides sont initialisés automatiquement : au rayon, seuil mini et quantité de réassort correspondent à environ une semaine de VMM, et le stock maxi limite la surcharge ; en réserve, le seuil mini reprend la marge de sécurité. Toute valeur déjà saisie manuellement reste inchangée.',
            etapes: [
              'Choisir un produit avec historique de ventes et paramètres d’emplacement vides',
              'Lancer le recalcul SEMOIS',
              'Contrôler les seuils du rayon et de la réserve',
              'Vérifier qu’une valeur manuelle préexistante est conservée',
            ],
            resultatAttendu:
              'Les emplacements non paramétrés reçoivent des seuils cohérents avec la consommation, sans écraser les décisions manuelles.',
          },
        ],
      },
      {
        nom: 'Commande & suivi via PharmaML',
        accesCode: 'commande.suggestions',
        accesSuffixe: 'commande sélectionnée ▸ envoi PharmaML',
        description: 'Échanges PharmaML avec le grossiste-répartiteur.',
        scenarios: [
          {
            id: 'ACH-28',
            titre: 'Envoyer une commande au grossiste via PharmaML',
            besoin:
              'Transmettre électroniquement une commande au grossiste sans ressaisie de sa part, pour un traitement plus rapide et moins d’erreurs.',
            fonctionnement:
              'La commande est convertie au format PharmaML et envoyée ; la réponse du grossiste (lignes acceptées, en rupture, substituées) est ensuite rapprochée automatiquement des lignes de la commande.',
            prerequis: 'Fournisseur compatible PharmaML.',
            etapes: ['Ouvrir la commande à envoyer', 'Lancer l’envoi PharmaML'],
            resultatAttendu: 'La commande est envoyée et un statut d’envoi est créé, exploitable pour suivre la réponse du grossiste.',
          },
          {
            id: 'ACH-29',
            titre: 'Consulter le statut d’un envoi PharmaML',
            besoin: 'Savoir si un envoi PharmaML a bien été transmis, accepté ou est resté sans réponse.',
            fonctionnement: 'Chaque envoi conserve un statut consultable indépendamment de la commande elle-même.',
            etapes: ['Ouvrir le suivi de l’envoi', 'Consulter le statut'],
            resultatAttendu: 'Le statut affiché correspond à l’état réel de l’échange PharmaML.',
          },
          {
            id: 'ACH-30',
            titre: 'Renvoyer une commande via PharmaML',
            besoin: 'Retransmettre une commande dont l’envoi initial a échoué ou n’a pas été reçu par le grossiste.',
            fonctionnement: 'Un nouvel envoi est déclenché pour la même commande, sans dupliquer la commande elle-même.',
            prerequis: 'Un premier envoi existe pour cette commande.',
            etapes: ['Ouvrir la commande', 'Lancer "Renvoyer"'],
            resultatAttendu: 'Un nouvel envoi est enregistré et visible dans l’historique, sans création d’une commande en double.',
          },
          {
            id: 'ACH-31',
            titre: 'Consulter l’historique des envois PharmaML d’une commande',
            besoin: 'Retracer tous les échanges PharmaML (envoi initial, renvois) effectués pour une commande donnée.',
            fonctionnement: 'Chaque tentative d’envoi est historisée avec sa date et son statut.',
            etapes: ['Ouvrir la commande', 'Consulter l’historique des envois'],
            resultatAttendu: 'L’historique liste tous les envois dans l’ordre chronologique avec leur statut respectif.',
          },
          {
            id: 'ACH-32',
            titre: 'Traiter une rupture signalée par le grossiste',
            besoin: 'Réagir quand le grossiste répond qu’un produit commandé est en rupture chez lui.',
            fonctionnement:
              'La réponse de rupture reçue via PharmaML est présentée pour arbitrage (attendre, chercher un autre fournisseur, accepter une substitution).',
            prerequis: 'Le grossiste a répondu à un envoi en signalant une rupture sur au moins une ligne.',
            etapes: ['Ouvrir la notification de rupture', 'Choisir l’action à mener'],
            resultatAttendu: 'La ligne concernée reflète la rupture signalée et l’action choisie par l’utilisateur.',
          },
          {
            id: 'ACH-33',
            titre: 'Accepter ou refuser une substitution de produit proposée par le grossiste',
            besoin: 'Décider si un produit de remplacement proposé par le grossiste (rupture du produit initial) convient ou non.',
            fonctionnement:
              'Chaque substitution proposée reste "en attente" jusqu’à décision explicite ; l’acceptation remplace la ligne par le produit substitué, le refus la laisse inchangée (à traiter autrement).',
            prerequis: 'Le grossiste a proposé une substitution sur une commande envoyée via PharmaML.',
            etapes: ['Ouvrir les substitutions en attente de la commande', 'Accepter ou refuser chaque proposition'],
            resultatAttendu:
              'Une substitution acceptée met à jour la ligne de commande avec le produit substitué ; un refus la laisse en l’état sans substitution.',
          },
          {
            id: 'ACH-34',
            titre: 'Demander la disponibilité d’un produit chez le grossiste',
            besoin:
              'Vérifier en temps réel si un produit est disponible chez le grossiste avant de le commander, sans attendre une réponse différée.',
            fonctionnement:
              'Une requête de disponibilité est envoyée via PharmaML pour un produit donné et la réponse (quantité disponible, délai) est retournée directement.',
            etapes: ['Depuis la commande, sélectionner un produit', 'Lancer "Demander disponibilité"'],
            resultatAttendu: 'La disponibilité annoncée par le grossiste s’affiche pour ce produit.',
          },
          {
            id: 'ACH-35',
            titre: 'Demander la disponibilité de plusieurs produits simultanément',
            besoin:
              'Vérifier d’un coup la disponibilité de toute une commande chez un ou plusieurs grossistes, plutôt que produit par produit.',
            fonctionnement:
              'Une requête de disponibilité multi-produits est envoyée en une fois ; la réponse consolidée indique la disponibilité de chaque produit, éventuellement comparée entre plusieurs grossistes.',
            etapes: ['Sélectionner plusieurs produits (ou toute la commande)', 'Lancer "Disponibilité multi"'],
            resultatAttendu: 'Le résultat affiche la disponibilité de chaque produit demandé, sans en oublier aucun.',
          },
        ],
      },
      {
        nom: 'Réception — saisie et finalisation',
        accesCode: 'commande.suggestions',
        accesSuffixe: 'commande sélectionnée ▸ bon de réception',
        description:
          'Une réception assistée qui rapproche commande et livraison, signale les anomalies, sécurise les lots et la péremption, puis met à jour stock et valorisation en une seule finalisation contrôlée.',
        scenarios: [
          {
            id: 'ACH-36',
            titre: 'Créer un bon de réception (mode manuel)',
            besoin: 'Démarrer la réception d’une commande envoyée, en constituant le bon de livraison depuis les lignes commandées.',
            fonctionnement:
              'Le bon reprend les lignes de la commande d’origine avec leurs quantités demandées, prêtes à être ajustées avec les quantités réellement livrées.',
            prerequis: 'Une commande envoyée existe.',
            etapes: ['Ouvrir la commande envoyée', 'Créer le bon de réception'],
            resultatAttendu: 'Un bon de réception est créé avec les lignes de la commande, non encore finalisé.',
          },
          {
            id: 'ACH-37',
            titre: 'Modifier un bon de réception en cours',
            besoin: 'Corriger un bon de réception avant sa finalisation (produit oublié, quantité à revoir).',
            fonctionnement: 'Le bon reste modifiable tant qu’il n’a pas été finalisé (clôturé).',
            etapes: ['Ouvrir le bon en cours', 'Modifier les lignes concernées', 'Enregistrer'],
            resultatAttendu: 'Le bon reflète les modifications, sans impact sur le stock avant finalisation.',
          },
          {
            id: 'ACH-38',
            titre: 'Importer un nouveau bon de réception depuis un fichier',
            besoin: 'Créer un bon de réception à partir d’un fichier fournisseur, sans ressaisie manuelle des lignes.',
            fonctionnement:
              'Le fichier importé est analysé et ses lignes sont rapprochées des produits internes par code, avant de constituer le bon.',
            etapes: [
              'Ouvrir "Importer un nouveau bon"',
              'Sélectionner le fichier fournisseur',
              'Contrôler le rapprochement produits avant de poursuivre',
            ],
            resultatAttendu:
              'Un bon de réception est créé avec les lignes importées correctement mappées ; les lignes non reconnues sont signalées.',
            // Masqué : l'endpoint existe (`POST /api/commandes/entree-stock/upload-new`)
            // mais aucun écran ne l'appelle, et aucun bouton « Importer un nouveau bon »
            // n'existe. L'import de fichier fournisseur est offert à la COMMANDE (ACH-64) ;
            // à la réception, c'est l'import de la RÉPONSE du grossiste qui est câblé
            // (« Importer réponse », sur le bon en cours).
            hidden: true,
          },
          {
            id: 'ACH-39',
            titre: 'Modifier la quantité reçue d’une ligne',
            besoin: 'Ajuster la quantité réellement livrée par rapport à la quantité commandée.',
            fonctionnement: 'La quantité reçue de la ligne est mise à jour indépendamment des autres lignes du bon.',
            etapes: ['Ouvrir la ligne du bon', 'Saisir la quantité réellement reçue'],
            resultatAttendu: 'La quantité reçue de la ligne est mise à jour.',
          },
          {
            id: 'ACH-40',
            titre: 'Saisir en masse les quantités reçues',
            besoin: 'Accélérer la réception d’un bon avec de nombreuses lignes en évitant de les traiter une par une.',
            fonctionnement:
              '« Tout valider » applique en une seule opération, à toutes les lignes non encore saisies, une quantité reçue égale à la quantité commandée. La confirmation le dit explicitement : ces lignes sont tenues pour entièrement livrées, et aucun écart ne sera signalé pour elles.',
            etapes: [
              'Ouvrir le bon de réception',
              'Lancer « Tout valider » et lire la confirmation',
              'Confirmer et vérifier le taux de service',
            ],
            resultatAttendu:
              'Toutes les lignes non saisies portent la quantité commandée comme quantité reçue, et le taux de service du bon passe à 100 %.',
          },
          {
            id: 'ACH-41',
            titre: 'Gérer les unités gratuites (UG) d’une ligne',
            besoin: 'Enregistrer les unités offertes par le fournisseur (ex. "10+2 gratuites") sans fausser le coût d’achat moyen.',
            fonctionnement:
              'La quantité d’unités gratuites est distinguée de la quantité payante ; elle incrémente le stock sans peser sur le calcul du prix moyen pondéré.',
            etapes: ['Ouvrir la ligne concernée', 'Saisir la quantité d’unités gratuites'],
            resultatAttendu: 'Le stock intègre les unités gratuites, sans distordre le prix moyen pondéré du produit.',
          },
          {
            id: 'ACH-42',
            titre: 'Corriger une ligne à la réception (lot, péremption, CIP)',
            besoin:
              'Enregistrer ce que le carton apprend et que la commande ignorait : le lot livré, sa date de péremption, le code CIP définitif d’un produit qui n’avait qu’un code provisoire.',
            fonctionnement:
              'Tant que le bon n’est pas finalisé, chacune de ces informations se corrige indépendamment sur la ligne. Les PRIX, eux, ne s’éditent pas à la réception : ils se fixent sur la commande avant son envoi (ACH-03) ; un prix qui a bougé depuis est signalé en regard du tarif catalogue pour être arbitré (ACH-43), non réécrit. La péremption saisie est contrôlée à mesure : sous trois mois l’écran prévient, et la finalisation refuse un lot trop proche de sa date.',
            etapes: [
              'Ouvrir le bon et sa première ligne',
              'Saisir la quantité reçue, puis le numéro de lot et sa péremption',
              'Ajouter le lot et vérifier qu’il figure sur la ligne',
            ],
            resultatAttendu:
              'La ligne porte le lot saisi avec sa péremption ; une date trop proche est signalée avant même la finalisation.',
          },
          {
            id: 'ACH-43',
            titre: 'Détecter un écart de prix à la réception',
            besoin:
              'Repérer les lignes dont le prix facturé s’écarte significativement du prix commandé, avant de valider la réception les yeux fermés.',
            fonctionnement:
              'Un seuil de variation de prix configurable (en %) déclenche un signalement pour toute ligne dont l’écart entre coût commandé et coût actuel du fournisseur-produit le dépasse.',
            etapes: ['Ouvrir le bon de réception', 'Consulter les lignes signalées en écart de prix'],
            resultatAttendu: 'Seules les lignes dont l’écart dépasse le seuil configuré sont signalées.',
          },
          {
            id: 'ACH-44',
            titre: 'Consulter l’historique de prix d’un produit chez un fournisseur',
            besoin:
              'Vérifier si le prix facturé aujourd’hui est cohérent avec l’historique, avant de contester une facture ou d’accepter un écart.',
            fonctionnement:
              'L’historique liste les changements de prix successifs enregistrés pour ce couple produit/fournisseur, du plus récent au plus ancien.',
            etapes: ['Ouvrir la fiche fournisseur-produit', 'Consulter l’historique de prix'],
            resultatAttendu:
              'L’historique affiché correspond exactement aux changements de prix réellement enregistrés, dans l’ordre chronologique inverse.',
          },
          {
            id: 'ACH-45',
            titre: 'Réceptionner par scan (DataMatrix / GS1, code-barres)',
            besoin:
              'Réceptionner rapidement et sans erreur de saisie, en scannant directement le code sur chaque boîte plutôt qu’en cherchant le produit manuellement.',
            fonctionnement:
              'Le code scanné (EAN-8/13, CIP-7/13 ou DataMatrix GS1) est décodé pour identifier le produit par son CIP dans les lignes du bon ; la quantité reçue de la ligne s’incrémente automatiquement (selon la quantité encodée dans le code, ou +1 par défaut). Si le DataMatrix contient un numéro de série (sérialisation anti-contrefaçon), le système vérifie qu’il n’a jamais été enregistré pour ce produit — un doublon déclenche une alerte explicite. Si le code contient aussi un numéro de lot et une date de péremption, un lot est créé automatiquement si la gestion des lots est active ; sinon, ces informations sont proposées pour pré-remplir la saisie manuelle du lot.',
            prerequis: 'Le produit scanné doit déjà figurer dans les lignes du bon en cours.',
            etapes: [
              'Ouvrir le bon de réception en mode scan',
              'Scanner chaque boîte reçue',
              'Traiter les alertes éventuelles (code non reconnu, CIP absent de la commande, numéro de série déjà vu)',
            ],
            resultatAttendu:
              'Chaque scan valide incrémente la bonne ligne et, si les données sont présentes, crée ou pré-remplit le lot ; un code non reconnu, un CIP absent de la commande ou un numéro de série déjà enregistré déclenche une alerte au lieu d’incrémenter silencieusement.',
          },
          {
            id: 'ACH-85',
            titre: 'Désigner l’article d’un code que le catalogue ne connaît pas',
            besoin:
              'Réceptionner une boîte dont le code imprimé par le fabricant n’est pas celui du catalogue — le cas ordinaire en Côte d’Ivoire, où les grossistes ne reprennent pas les codes du DataMatrix — sans perdre le lot ni la péremption lus sur la boîte.',
            fonctionnement:
              'Un code que ni les codes de la fiche fournisseur ni les codes alternatifs déjà mémorisés ne reconnaissent n’est pas simplement rejeté : l’écran rappelle le code tel qu’il a été lu, affiche ce que la boîte portait (lot, péremption, quantité) et présente les lignes du bon parmi lesquelles désigner l’article. La case « Mémoriser ce code » est cochée d’avance : le code devient alors un code alternatif de l’article, reconnu seul aux réceptions suivantes comme au comptoir. Le scan est ensuite rejoué, de sorte que la quantité et le lot suivent le chemin ordinaire, sans rien appliquer deux fois. Quand la trame ne respecte pas le standard, les valeurs déduites de sa forme sont annoncées comme telles : elles pré-remplissent la saisie, elles ne créent aucun lot.',
            prerequis: 'Un bon de réception en cours de saisie, ouvert en vue tableau.',
            etapes: [
              'Scanner une boîte dont le code est absent de la commande',
              'Lire le code scanné et ce que la boîte portait : lot, péremption, quantité',
              'Désigner la ligne du bon en laissant la mémorisation cochée, confirmer, puis accepter l’excédent si l’écran le demande',
            ],
            resultatAttendu:
              'Le code est mémorisé pour l’article désigné et le scan est rejoué : la ligne reçoit sa quantité, et la même boîte passera seule la prochaine fois.',
          },
          {
            id: 'ACH-86',
            titre: 'Associer un code inconnu à la ligne courante en saisie séquentielle',
            besoin:
              'Reconnaître une boîte au code inattendu sans lâcher le carton : en saisie ligne par ligne, l’opérateur est déjà sur la bonne ligne — lui présenter un sélecteur lui ferait refaire un choix déjà fait.',
            fonctionnement:
              'Un code inconnu ouvre un bandeau sur la ligne courante, qui rappelle le code lu et, s’il en portait, le lot et la péremption. Trois touches suffisent : Entrée associe le code à l’article de la ligne, A ouvre le sélecteur de ligne pour le cas où la boîte n’est pas celle affichée, Échap ignore le scan. L’association n’écrit pas la même chose selon la ligne : une ligne qui n’avait qu’un code provisoire reçoit le code scanné comme code catalogue, une ligne déjà codée garde le sien et le code scanné devient un code alternatif. Dans les deux cas le scan est rejoué après mémorisation ; si l’écriture échoue, le bandeau reste, pour ne pas perdre le scan.',
            prerequis: 'Un bon de réception en cours de saisie, ouvert en saisie ligne par ligne.',
            etapes: [
              'Scanner, sur la ligne courante, une boîte dont le code est absent de la commande',
              'Lire le bandeau : le code, ce que la boîte portait, et les trois touches offertes',
              'Associer le code à l’article de la ligne courante',
            ],
            resultatAttendu:
              'Le code est retenu pour l’article de la ligne courante — code catalogue si la ligne n’en avait qu’un provisoire, code alternatif sinon — et le scan est rejoué sans quitter la ligne.',
          },
          {
            id: 'ACH-87',
            titre: 'Respecter le colisage et la quantité minimale du fournisseur',
            besoin:
              'Un grossiste livre certains produits par colis entier et en refuse d’autres sous une quantité plancher. Commander 7 unités d’un produit livré par 10 crée un écart à chaque réception, qu’il faut ensuite justifier au rapprochement de facture.',
            fonctionnement:
              'La fiche fournisseur d’un produit peut porter un nombre d’unités par colis et une quantité minimale de commande. À la saisie, une quantité non conforme est portée au multiple supérieur du colis, ou au minimum du fournisseur, et un message indique la nouvelle quantité et la contrainte qui l’a imposée. La colonne des quantités signale les lignes concernées. Une quantité déjà conforme passe sans message.',
            prerequis:
              'Un produit dont la fiche fournisseur indique un conditionnement par colis, et un autre dont elle indique une quantité minimale de commande.',
            etapes: [
              'Demander une quantité inférieure à un colis pour un produit livré par colis entier',
              'Corriger la quantité de la ligne par une valeur à cheval sur deux colis',
              'Ajouter un produit en demandant moins que sa quantité minimale de commande',
            ],
            resultatAttendu:
              'Chaque ligne porte une quantité commandable : arrondie au colis entier supérieur, ou portée au minimum du fournisseur. Le message précise à chaque fois la quantité retenue et la contrainte appliquée, et les montants de la commande suivent cette quantité.',
          },
          {
            id: 'ACH-88',
            titre: 'Dater l’envoi d’une commande au grossiste',
            besoin:
              'Une commande saisie et une commande réellement transmise se ressemblaient à l’écran. Le réassort comptait comme déjà commandé un bon resté sur le bureau et proposait d’autant moins, le délai du grossiste se mesurait depuis la saisie et lui imputait notre propre attente, et aucune relance n’était possible faute de savoir depuis quand on attend.',
            fonctionnement:
              'Chaque commande fournisseur porte une date d’envoi et le canal par lequel elle est partie. L’envoi par PharmaML la date automatiquement ; un export CSV ou PDF propose de la dater sans l’imposer ; une action du menu permet de le faire à la main, en choisissant le canal (mail, bon imprimé, téléphone, autre). La liste signale l’état de chaque commande : brouillon tant que rien n’est daté, envoyée ensuite, et en retard dès que le délai de livraison annoncé par le fournisseur est dépassé. Tant qu’une commande reste un brouillon, elle est exclue de l’encours du réassort, du budget du mois et du blocage de resuggestion. Une commande envoyée n’est plus modifiable à la main : ses lignes, les quantités et l’ajout de produits sont désactivés, et elle ne peut plus être supprimée depuis la liste — une livraison arriverait sans bon en face. En revanche la réception et l’import de la réponse du grossiste restent possibles, puisque ce sont les suites normales d’un envoi. Un marquage posé par erreur s’annule, ce qui rouvre la commande ; une commande déjà réceptionnée ne change plus d’état.',
            prerequis: 'Une commande fournisseur en attente, non encore transmise.',
            etapes: [
              'Ouvrir la liste des commandes fournisseurs et constater l’état d’une commande non transmise',
              'Marquer la commande comme envoyée en précisant le canal',
              'Ouvrir la commande envoyée et constater qu’elle n’est plus modifiable',
              'Annuler l’envoi et vérifier que la commande redevient un brouillon',
            ],
            resultatAttendu:
              'Une commande non transmise est signalée comme brouillon ; une fois datée, elle porte son état envoyé et la date du jour, son délai de livraison court à partir de là, et ses lignes ne sont plus modifiables ; l’annulation la rend à son état de brouillon et à sa modifiabilité.',
          },
          {
            id: 'ACH-91',
            titre: 'Tenir compte des produits promis dans la quantité à commander',
            besoin:
              'Le réassort comparait le stock objectif au stock présent en rayon. Mais une partie de ce stock peut être déjà promise : un produit servi partiellement au comptoir laisse un avoir, et les unités correspondantes sont bien là, mais réservées. Le calcul les comptait comme disponibles et croyait donc à une couverture qui n’existait pas, d’exactement le nombre d’unités dues. La commande partait trop tard — pour un client qui avait déjà payé.',
            fonctionnement:
              'Les unités promises à des clients sont retranchées du stock avant de le comparer à l’objectif. Le stock affiché reste le stock physique, celui qu’on compte en rayon ; la dette s’affiche dessous, afin que l’écart entre « objectif moins stock » et la quantité proposée s’explique. Seul le solde restant dû compte : un avoir déjà remis en partie ne pèse que pour ce qui reste, et un avoir clôturé ne pèse plus. Retrancher la dette du stock n’équivaut pas à l’ajouter à la quantité : lorsque le stock dépasse déjà l’objectif, aucune commande n’est déclenchée, là où une addition en aurait provoqué une inutile.',
            prerequis: 'Un produit suivi par le réassort automatique et promis à au moins un client.',
            etapes: [
              'Ouvrir Achats & Approvisionnements, puis le tableau de bord du réassort',
              'Repérer un produit dont des unités sont dues à des clients',
              'Comparer le stock affiché, la dette et la quantité proposée',
            ],
            resultatAttendu:
              'Le produit affiche son stock physique, les unités promises à des clients, et une quantité à commander calculée sur le stock réellement disponible — soit le stock diminué de ce qui est dû.',
          },
          {
            id: 'ACH-90',
            titre: 'Voir ce qui est promis aux clients et pas encore commandé',
            besoin:
              'Quand un produit manque au comptoir, le client repart avec la promesse qu’il sera là. Cette promesse était bien enregistrée, et l’officine savait prévenir le client dès que la livraison arrivait — mais rien ne disait l’inverse : un produit promis que personne n’avait pensé à commander n’apparaissait nulle part. Le client attendait un appel qui ne pouvait pas venir. La question du matin, « qu’ai-je promis que je n’ai pas encore commandé ? », n’avait aucun écran pour y répondre.',
            fonctionnement:
              'Un onglet « Dus aux clients » liste les produits promis qu’aucune commande partie chez le grossiste ne couvre, du plus ancienne promesse à la plus récente. Chaque ligne donne le nombre de personnes en attente, les unités dues, le stock et l’ancienneté de la plus vieille demande. Une commande encore à l’état de brouillon ne compte pas comme couverture : tant qu’elle n’est pas partie, le grossiste ne l’a jamais vue. Les produits dont le stock couvre déjà le dû sont signalés à part : ils appellent un appel au client, pas une commande. Une pastille sur l’onglet annonce le nombre sans qu’il faille l’ouvrir, et le même dû apparaît à côté du produit dans la saisie de commande et dans les propositions d’achat, là où la quantité se décide.',
            prerequis: 'Au moins un produit promis à un client et non couvert par une commande transmise.',
            etapes: [
              'Ouvrir Achats & Approvisionnements, puis Commandes & Réceptions',
              'Ouvrir l’onglet « Dus aux clients »',
              'Lire une ligne : personnes en attente, unités dues et ancienneté de la demande',
            ],
            resultatAttendu:
              'La liste montre les produits promis et non commandés, avec pour chacun le nombre de personnes en attente, les unités dues et depuis combien de jours la plus ancienne demande est en souffrance.',
          },
          {
            id: 'ACH-89',
            titre: 'Voir le franco de port et le palier de remise pendant la saisie',
            besoin:
              'Deux conditions négociées avec le grossiste décident du coût réel d’un bon, et aucune n’était visible au moment d’agir. Un bon un peu en dessous du franco de port fait payer une livraison qu’un article de plus aurait rendue gratuite, et l’officine ne l’apprend qu’à la facture. Le palier de remise de fin d’année, lui, ne se consultait que dans un écran financier ouvert après coup — trop tard pour orienter la commande vers un grossiste plutôt qu’un autre.',
            fonctionnement:
              'Le bandeau de totaux de la saisie affiche, à côté des montants d’achat et de vente, le franco de port et l’avancement vers le palier de remise. Le franco indique ce qu’il manque pour l’atteindre, puis signale qu’il est atteint. Le palier affiche le pourcentage du GROUPE de fournisseurs — le cumul de toutes les agences d’un même grossiste face au palier négocié avec lui — et son infobulle donne le chiffre d’affaires, le palier et le reste à facturer. Une mention apparaît lorsque le bon en cours suffit à franchir le palier. Le franco se renseigne dans la fiche du grossiste ; une agence qui n’en a pas hérite du sien, comme pour le délai de livraison.',
            prerequis:
              'Une commande fournisseur en cours de saisie, chez un grossiste dont le franco de port et le palier de remise sont renseignés.',
            etapes: [
              'Ouvrir une commande fournisseur en saisie et repérer le bandeau de totaux',
              'Lire l’état du franco de port',
              'Lire l’avancement vers le palier de remise de fin d’année',
            ],
            resultatAttendu:
              'Le bandeau indique l’état du franco de port — ce qu’il manque, ou qu’il est atteint — et le pourcentage du palier atteint par le groupe du grossiste, sans qu’il soit nécessaire de quitter l’écran de saisie.',
          },
          {
            id: 'ACH-46',
            titre: 'Prévisualiser le rangement avant finalisation',
            besoin:
              'Savoir à l’avance où seront rangés les produits reçus (rayon, emplacement) avant de valider définitivement la réception.',
            fonctionnement:
              'À la finalisation, et si la politique de rangement est en mode manuel, une simulation liste les produits dont le stock RAYON dépasserait son maximum : classe de rotation, stock rayon, maximum, excédent, et ce que la réserve détient déjà. Rien n’est encore déplacé — l’utilisateur choisit de transférer l’excédent (ACH-75) ou de l’ignorer.',
            etapes: [
              'Ouvrir un bon de réception prêt à finaliser',
              'Lancer la finalisation et consulter la prévisualisation de rangement',
              'Ignorer le transfert et terminer la réception',
            ],
            resultatAttendu:
              'La prévisualisation ne liste que les produits en excédent par rapport au maximum du rayon, avec l’excédent calculé et l’état de la réserve ; l’ignorer laisse la réception se terminer sans déplacer de stock.',
          },
          {
            id: 'ACH-47',
            titre: 'Finaliser la réception',
            besoin: 'Clôturer définitivement le bon de réception pour faire entrer les produits en stock utilisable.',
            fonctionnement:
              'La finalisation est bloquée par plusieurs contrôles : code CIP obligatoire sur chaque ligne ; toute ligne dont la commande d’origine est introuvable est rejetée ; si la gestion des lots est active et requise pour le produit, tous les lots doivent être renseignés ; un lot dont la péremption est trop proche (délai minimum configurable) est refusé. Une fois ces contrôles passés : le stock est incrémenté, le prix moyen pondéré du produit est recalculé, un produit qui repasse en stock positif voit ses ruptures ouvertes automatiquement résolues, et la politique de rangement est appliquée. Un bon déjà finalisé ne peut plus l’être une seconde fois.',
            prerequis: 'Le bon de réception est complet (quantités, lots si requis, CIP).',
            etapes: [
              'Ouvrir le bon de réception',
              'Lancer la finalisation et répondre aux contrôles (écarts de prix, lignes non saisies, rangement, reliquat, étiquettes)',
              'Vérifier que le bon est passé au statut clôturé',
            ],
            resultatAttendu:
              'Le stock est mis à jour, le prix moyen pondéré recalculé, les ruptures levées si applicable, et le bon passe au statut clôturé ; toute anomalie bloque la finalisation avec un message explicite.',
          },
          {
            id: 'ACH-66',
            titre: 'Réceptionner en mode séquentiel (ligne par ligne)',
            besoin:
              'Traiter un bon de réception ligne par ligne au clavier, sans avoir à naviguer dans un tableau complet — utile pour une réception rapide au poste de réception.',
            fonctionnement:
              'Le mode séquentiel parcourt les lignes du bon une par une avec navigation clavier ; un scan DataMatrix peut pré-remplir le lot de la ligne courante, et le CIP peut être corrigé directement pendant la saisie, avant une étape de finalisation dédiée.',
            etapes: [
              'Ouvrir le bon de réception en mode séquentiel',
              'Traiter chaque ligne l’une après l’autre (saisie ou scan)',
              'Une fois toutes les lignes traitées, clôturer par la fenêtre de finalisation',
            ],
            resultatAttendu:
              'Chaque ligne est traitée dans l’ordre sans retour au tableau complet, puis la réception est finalisée comme en mode standard.',
          },
          {
            id: 'ACH-84',
            titre: 'Basculer la réception en vue tableau',
            besoin:
              'Reprendre la main sur le bon entier — comparer les lignes entre elles, corriger un code CIP, repérer une quantité aberrante — là où la saisie ligne par ligne n’en montre qu’une à la fois.',
            fonctionnement:
              'L’écran de réception s’ouvre en mode séquentiel. Le sélecteur « Séquentiel / Grille », en haut à droite de la barre, bascule vers la vue tableau ; le raccourci Ctrl+G fait la même chose sans la souris, et l’application y bascule d’elle-même dès qu’on corrige un code CIP, cette cellule n’étant modifiable que là. La vue tableau ajoute au tableau des lignes un panneau de concordance — écarts de quantité, de prix, de colisage, lots manquants — que le mode séquentiel n’affiche pas ; le bouton « Récap BL » le replie. Le mode retenu est MÉMORISÉ sur le poste : les réceptions suivantes s’ouvrent dans le dernier mode utilisé, y compris après redémarrage du navigateur. La vue tableau est aussi la seule à donner accès à la SAISIE DES LOTS sans quitter le bon : une colonne « Lots », épinglée à droite, porte pour chaque ligne un chevron — ou la touche Espace sur la cellule — qui déplie sous elle un éditeur de lots (numéro, péremption, quantité, unités gratuites). Chaque champ de cet éditeur se valide par Entrée et s’abandonne par Échap ; dans le tableau lui-même, Entrée valide la cellule en cours et descend à la ligne suivante. Un compteur « Lots : n/N » en tête de grille dit ce qui reste à renseigner.',
            etapes: [
              'Ouvrir un bon de réception : il s’ouvre en saisie ligne par ligne',
              'Basculer en vue tableau par le bouton « Grille » — ou par Ctrl+G',
              'Déplier les lots d’une ligne par le chevron de la colonne « Lots » — ou par la touche Espace sur la cellule —, puis ouvrir un lot en modification : chaque champ s’y valide par Entrée et s’abandonne par Échap',
              'Revenir à la liste et rouvrir un bon : la vue tableau est conservée',
            ],
            resultatAttendu:
              'La vue tableau affiche toutes les lignes du bon, le panneau de concordance et la saisie des lots dépliable ligne par ligne ; le mode choisi est conservé d’une réception à la suivante, jusqu’à ce qu’on revienne au mode séquentiel.',
          },
          {
            id: 'ACH-74',
            titre: 'Contrôler la concordance de la réception avant finalisation',
            besoin:
              'Repérer en un coup d’œil les anomalies d’un bon volumineux avant qu’elles n’entrent en stock ou ne deviennent un litige fournisseur.',
            fonctionnement:
              'Un panneau de concordance synthétise le nombre de lignes, les écarts entre quantités commandées et reçues, les changements de prix d’achat, les écarts de colisage, les lignes non validées et, lorsque les lots sont requis, les lots manquants. Il compare également les montants commandé et reçu et affiche l’écart global.',
            etapes: [
              'Ouvrir la saisie d’une réception',
              'Consulter le panneau Concordance',
              'Traiter chaque catégorie d’anomalie signalée',
              'Vérifier le montant reçu avant finalisation',
            ],
            resultatAttendu:
              'Le bon est déclaré conforme lorsqu’aucune anomalie ne subsiste ; sinon chaque type d’écart reste visible et quantifié pour guider la correction.',
          },
          {
            id: 'ACH-75',
            titre: 'Transférer automatiquement l’excédent reçu du rayon vers la réserve',
            besoin: 'Éviter de surcharger le rayon après une réception tout en rangeant immédiatement l’excédent dans la réserve.',
            fonctionnement:
              'Après réception, PharmaSmart identifie les produits dont le stock rayon dépasserait le stock maximum. Pour chaque ligne, il présente la classe de rotation, le stock rayon, le maximum, l’excédent et le stock réserve actuel, puis propose de transférer immédiatement l’excédent vers la réserve ou de différer l’action.',
            prerequis: 'Au moins un produit reçu dépasse son stock maximum rayon.',
            etapes: [
              'Finaliser la réception',
              'Examiner la proposition de répartition rayon vers réserve',
              'Choisir de transférer immédiatement ou d’ignorer pour traitement ultérieur',
            ],
            resultatAttendu:
              'Si le transfert est accepté, seul l’excédent quitte le rayon pour la réserve ; sinon la suggestion reste sans transfert imposé.',
          },
          {
            id: 'ACH-76',
            titre: 'Imprimer les étiquettes des produits d’un bon reçu',
            besoin: 'Étiqueter rapidement les produits réceptionnés sans rechercher et imprimer chaque article séparément.',
            fonctionnement:
              'Depuis le bon reçu, l’impression génère les étiquettes liées à la réception. L’utilisateur choisit le type d’étiquette, le format de planche et la position de départ ; le document est téléchargé dans le navigateur ou transmis au circuit d’impression de l’application desktop.',
            prerequis: 'Le bon a été réceptionné.',
            etapes: [
              'Ouvrir les actions du bon clôturé',
              'Choisir Étiquettes',
              'Choisir le type d’étiquette : standard, ou lot avec son code DataMatrix',
              'Choisir le format de planche',
              'Indiquer la position de départ, dans les limites de la planche choisie',
            ],
            resultatAttendu: 'Le fichier d’étiquettes de la réception est généré à partir de la position choisie et prêt à être imprimé.',
          },
        ],
      },
      {
        nom: 'Rapprochement facture fournisseur / bon de livraison',
        accesCode: 'commande.suggestions',
        accesSuffixe: 'bon reçu ▸ rapprochement facture',
        description:
          'Le contrôle facture–réception met immédiatement en évidence les écarts avant règlement, pour protéger la marge et faciliter les contestations fournisseur.',
        scenarios: [
          {
            id: 'ACH-77',
            titre: 'Comparer une facture fournisseur au bon de livraison',
            besoin: 'Vérifier que les montants facturés correspondent aux produits réellement reçus avant de payer le fournisseur.',
            fonctionnement:
              'Depuis un bon reçu, l’utilisateur saisit la référence et la date de facture, son montant HT et sa TVA. PharmaSmart affiche en parallèle les montants HT, TVA et TTC calculés sur le bon, les montants de la facture et chaque écart. Le détail des lignes reçues, avec quantité, prix d’achat et montant, reste visible pendant le contrôle.',
            prerequis: 'Un bon de livraison réceptionné et la facture fournisseur correspondante sont disponibles.',
            etapes: [
              'Ouvrir les actions du bon reçu',
              'Choisir Rapprocher la facture',
              'Saisir la référence, la date, le montant HT et la TVA de la facture',
              'Comparer les écarts et le détail du bon',
            ],
            resultatAttendu:
              'La comparaison HT, TVA et TTC est calculée automatiquement ; une concordance parfaite est signalée comme réconciliée et tout écart reste clairement visible.',
          },
          {
            id: 'ACH-78',
            titre: 'Enregistrer et reprendre un rapprochement avec écart',
            besoin:
              'Conserver la preuve d’un écart de facturation pour le traiter avec le fournisseur, sans perdre le contrôle déjà effectué.',
            fonctionnement:
              'La réconciliation peut être enregistrée même si les montants diffèrent. Son statut distingue une facture réconciliée d’une facture en écart ; les valeurs saisies sont rechargées lors d’une réouverture afin de permettre leur correction après réception d’un justificatif ou d’une facture rectifiée.',
            prerequis: 'La référence de facture et son montant HT sont renseignés.',
            etapes: [
              'Enregistrer la comparaison malgré l’écart signalé',
              'Revenir ultérieurement sur le bon',
              'Choisir Modifier la réconciliation',
              'Corriger les montants si nécessaire',
            ],
            resultatAttendu: 'Le contrôle est historisé avec son statut réel et peut être repris sans ressaisie complète.',
          },
        ],
      },
      {
        nom: 'Bon d’entrée diverse',
        accesCode: 'commande.bed',
        scenarios: [
          {
            id: 'ACH-48',
            titre: 'Enregistrer un bon d’entrée diverse (hors commande)',
            besoin:
              'Faire entrer en stock des produits qui n’ont pas transité par une commande fournisseur classique (dons, transferts, régularisations).',
            fonctionnement:
              'Le bon d’entrée diverse incrémente directement le stock des produits saisis, indépendamment de tout cycle commande/réception, avec sa propre traçabilité.',
            etapes: ['Ouvrir "Bon d’entrée diverse"', 'Saisir les produits et quantités entrés', 'Valider'],
            resultatAttendu: 'Le stock est incrémenté et le bon d’entrée est tracé indépendamment d’une commande fournisseur.',
          },
        ],
      },
      {
        nom: 'Retour fournisseur',
        accesCode: 'commande.retour-fournisseur',
        description:
          'Les retours partiels ou complets restent reliés aux réceptions d’origine et produisent les avoirs nécessaires au suivi financier du fournisseur.',
        scenarios: [
          {
            id: 'ACH-49',
            titre: 'Créer un retour fournisseur ligne par ligne',
            besoin:
              'Renvoyer au fournisseur des produits non conformes (casse, erreur de livraison) en sélectionnant précisément les produits et quantités concernés.',
            fonctionnement: 'Le retour décrémente le stock des quantités renvoyées et référence la commande/réception d’origine.',
            prerequis: 'Un produit reçu présente une non-conformité.',
            etapes: ['Ouvrir "Retour fournisseur"', 'Sélectionner produits, quantités et motif', 'Valider le retour'],
            resultatAttendu: 'Le stock est décrémenté des quantités retournées et le retour est tracé avec son motif.',
          },
          {
            id: 'ACH-50',
            titre: 'Modifier ou supprimer un retour fournisseur',
            besoin: 'Corriger un retour saisi par erreur avant son envoi effectif au fournisseur.',
            fonctionnement:
              'Le retour reste modifiable ou supprimable tant qu’il n’a pas été traité définitivement (clôturé manuellement ou envoyé via PharmaML).',
            etapes: ['Ouvrir le retour', 'Modifier ses lignes ou le supprimer'],
            resultatAttendu: 'Le retour reflète la modification, ou disparaît de la liste s’il est supprimé.',
          },
          {
            id: 'ACH-51',
            titre: 'Générer un retour depuis un lot périmé',
            besoin: 'Retourner rapidement un lot arrivé à péremption sans reconstituer manuellement un bon de retour.',
            fonctionnement:
              'Le système résout automatiquement la commande/réception d’origine du lot avant de constituer le bon de retour, et retire la quantité du stock.',
            prerequis: 'Un lot en stock a dépassé sa date de péremption (repéré depuis Gestion des péremptions).',
            etapes: ['Depuis le lot périmé, lancer "Créer un retour"', 'Valider le retour généré'],
            resultatAttendu: 'Le retour est créé avec la commande d’origine correctement résolue, et le stock périmé est sorti.',
          },
          {
            id: 'ACH-52',
            titre: 'Générer des retours depuis plusieurs lots périmés en une fois',
            besoin: 'Traiter en masse une liste de lots périmés plutôt que lot par lot.',
            fonctionnement:
              'Chaque lot sélectionné suit le même traitement individuel (résolution de la commande d’origine, sortie de stock), mais en une seule opération groupée.',
            prerequis: 'Plusieurs lots en stock ont dépassé leur date de péremption.',
            etapes: ['Sélectionner plusieurs lots périmés', 'Lancer la génération groupée de retours'],
            resultatAttendu:
              'Un retour est créé par lot traité, avec un résultat récapitulant les succès et les échecs éventuels du lot d’opérations.',
          },
          {
            id: 'ACH-53',
            titre: 'Retourner une commande entière (retour complet)',
            besoin: 'Annuler intégralement une réception erronée (mauvaise commande livrée) sans ressaisir chaque ligne.',
            fonctionnement:
              'Le retour complet reprend automatiquement toutes les lignes d’une commande réceptionnée pour constituer le bon de retour.',
            prerequis: 'Une commande a été réceptionnée.',
            etapes: ['Ouvrir la commande réceptionnée', 'Lancer "Retour complet"', 'Valider'],
            resultatAttendu:
              'Un retour couvrant l’intégralité des lignes de la commande est généré et le stock est décrémenté en conséquence.',
          },
          {
            id: 'ACH-54',
            titre: 'Regrouper les retours par fournisseur',
            besoin:
              'Obtenir une vue consolidée de tous les retours en attente pour un même fournisseur avant un envoi ou un export unique.',
            fonctionnement: 'Les retours sont agrégés par fournisseur, pour un envoi ou un export groupé plutôt que retour par retour.',
            etapes: ['Ouvrir la vue "Regroupés par fournisseur"'],
            resultatAttendu: 'Les retours affichés sont correctement regroupés par fournisseur, sans doublon ni omission.',
          },
          {
            id: 'ACH-55',
            titre: 'Envoyer un retour fournisseur via PharmaML',
            besoin: 'Transmettre électroniquement un retour au grossiste, comme pour une commande, pour accélérer son traitement.',
            fonctionnement: 'Le retour est converti au format PharmaML et envoyé au fournisseur compatible.',
            prerequis: 'Fournisseur compatible PharmaML.',
            etapes: ['Ouvrir le retour à envoyer', 'Lancer l’envoi PharmaML'],
            resultatAttendu: 'Le retour est transmis au fournisseur via PharmaML et son statut d’envoi est consultable.',
          },
          {
            id: 'ACH-56',
            titre: 'Enregistrer la réponse du fournisseur à un retour',
            besoin: 'Tracer si le fournisseur a accepté, refusé ou partiellement validé un retour, pour suivre l’avoir attendu.',
            fonctionnement: 'La réponse du fournisseur (statut, montant validé) est enregistrée sur le retour d’origine.',
            prerequis: 'Un retour a été envoyé ou transmis au fournisseur.',
            etapes: ['Ouvrir le retour concerné', 'Saisir la réponse du fournisseur'],
            resultatAttendu: 'La réponse du fournisseur est visible sur le retour, avec le montant éventuellement validé.',
          },
          {
            id: 'ACH-57',
            titre: 'Générer un avoir fournisseur depuis des lignes de retour sélectionnées',
            besoin: 'Constater la créance sur le fournisseur correspondant à un retour, pour venir en déduction de ce qui lui est dû.',
            fonctionnement: 'L’avoir est constitué à partir des lignes de retour choisies manuellement.',
            prerequis: 'Un retour fournisseur existe.',
            etapes: ['Ouvrir le retour', 'Sélectionner les lignes concernées', 'Générer l’avoir'],
            resultatAttendu: 'Un avoir fournisseur est créé, reprenant les montants des lignes sélectionnées.',
          },
          {
            id: 'ACH-58',
            titre: 'Générer un avoir fournisseur automatiquement depuis un écart de réception',
            besoin:
              'Constater automatiquement une créance quand la réception révèle un écart (quantité ou prix) sans passer par un retour physique.',
            fonctionnement:
              'L’écart constaté à la réception (quantité facturée supérieure à la quantité reçue, ou prix facturé supérieur au prix convenu) génère directement un avoir, sans création manuelle de lignes.',
            prerequis: 'Une réception présente un écart de quantité ou de prix par rapport à la commande.',
            etapes: ['Depuis la réception en écart, lancer "Générer avoir depuis réception"'],
            resultatAttendu: 'Un avoir fournisseur est créé automatiquement, avec un montant correspondant exactement à l’écart constaté.',
            // Masqué : aucune action « Générer avoir depuis réception » n'existe, ni à
            // l'écran ni dans l'API. Un avoir se constitue soit depuis la réponse du
            // fournisseur à un retour (ACH-57), soit directement depuis les lignes d'un bon
            // reçu — c'est `POST /api/avoirs-fournisseur/from-bon-lignes`, et c'est le
            // scénario voisin. Un écart de réception se traite, lui, par le rapprochement de
            // facture, qui ne produit pas d'avoir.
            hidden: true,
          },
          {
            id: 'ACH-59',
            titre: 'Exporter un retour (bon PDF) ou la sélection (Excel/CSV)',
            besoin: 'Archiver ou transmettre un bon de retour, individuel ou consolidé par fournisseur.',
            fonctionnement:
              'Deux sorties de nature différente : le PDF, imprimé depuis une ligne, est le BON lui-même — celui qui accompagne le carton chez le grossiste ; l’export Excel ou CSV, lancé depuis la barre, reprend la SÉLECTION affichée (période, statut, fournisseur) pour rapprocher ce qui est parti de ce qui a été remboursé.',
            etapes: ['Sélectionner un retour ou un groupe de retours par fournisseur', 'Lancer l’export'],
            resultatAttendu: 'Le fichier exporté contient exactement les lignes et montants des retours sélectionnés.',
          },
          {
            id: 'ACH-79',
            titre: 'Créer directement un avoir depuis les lignes d’un bon reçu',
            besoin:
              'Transformer immédiatement une anomalie constatée après réception en créance fournisseur, sans reconstituer manuellement les produits du bon.',
            fonctionnement:
              'Depuis le bon reçu, l’utilisateur coche les lignes concernées, saisit pour chacune une quantité à retourner plafonnée à la quantité reçue, un motif obligatoire et le prix d’achat retenu. Le montant sélectionné est totalisé en direct ; un commentaire peut compléter le dossier avant la création de l’avoir.',
            prerequis: 'Le bon contient au moins une ligne avec une quantité reçue positive.',
            etapes: [
              'Ouvrir Retour par ligne depuis le bon reçu',
              'Sélectionner les produits concernés',
              'Renseigner quantité, motif et prix d’achat',
              'Vérifier le montant total',
              'Ajouter si besoin un commentaire et créer l’avoir',
            ],
            resultatAttendu:
              'L’avoir fournisseur reprend uniquement les lignes choisies, avec des quantités jamais supérieures au reçu, les motifs renseignés et un montant égal au total contrôlé à l’écran.',
          },
        ],
      },
      {
        nom: 'Comptes fournisseurs & règlements',
        accesCode: 'facturation.comptes-fournisseurs',
        scenarios: [
          {
            id: 'ACH-60',
            titre: 'Consulter la liste globale des comptes fournisseurs',
            besoin:
              'Prioriser les règlements en visualisant tous les fournisseurs avec un solde dû, triés par montant ou par statut d’échéance.',
            fonctionnement:
              'Seules les commandes clôturées non intégralement payées entrent dans le calcul du solde de chaque fournisseur ; le statut (à jour / en retard / critique) est déduit de ses échéances dépassées.',
            etapes: ['Ouvrir "Comptes fournisseurs"', 'Trier ou filtrer par statut ou par solde'],
            resultatAttendu: 'La liste et les soldes affichés correspondent aux commandes non soldées réellement en base.',
          },
          {
            id: 'ACH-61',
            titre: 'Consulter le détail d’un fournisseur (commandes et règlements)',
            besoin: 'Vérifier précisément quelles commandes composent le solde d’un fournisseur avant de décider d’un règlement.',
            fonctionnement: 'Le détail liste chaque commande non soldée avec son échéance et les règlements déjà effectués dessus.',
            etapes: ['Ouvrir "Comptes fournisseurs"', 'Sélectionner un fournisseur', 'Consulter ses lignes de commandes et règlements'],
            resultatAttendu: 'Le détail affiché correspond exactement aux commandes et règlements réels du fournisseur.',
          },
          {
            id: 'ACH-62',
            titre: 'Enregistrer un règlement fournisseur',
            besoin: 'Constater qu’un paiement a été effectué à un fournisseur, pour maintenir un solde de compte à jour.',
            fonctionnement:
              'Le règlement saisi (montant, mode, référence) est imputé au fournisseur ou à une commande précise, et diminue d’autant le solde restant dû.',
            etapes: ['Sélectionner le fournisseur ou la commande à régler', 'Saisir montant, mode et référence', 'Valider'],
            resultatAttendu: 'Le solde du fournisseur diminue du montant réglé et le règlement est historisé.',
          },
          {
            id: 'ACH-63',
            titre: 'Exporter le compte fournisseur en PDF (global ou par fournisseur)',
            besoin: 'Fournir un justificatif de compte à un fournisseur ou à la comptabilité.',
            fonctionnement: 'L’export PDF reprend soit l’ensemble des comptes fournisseurs, soit le détail d’un fournisseur sélectionné.',
            etapes: ['Choisir l’export global ou celui d’un fournisseur précis', 'Lancer l’export PDF'],
            resultatAttendu: 'Le PDF généré correspond fidèlement aux données affichées à l’écran.',
          },
          {
            id: 'ACH-67',
            titre: 'Régler intégralement le solde d’un fournisseur en une seule action',
            besoin:
              'Solder d’un coup l’ensemble des commandes dues à un fournisseur, sans devoir régler chaque bon de livraison un par un.',
            fonctionnement:
              'L’action "Tout régler" répartit le montant saisi sur les commandes non soldées du fournisseur selon leur ancienneté, jusqu’à épuisement du montant ou du solde dû.',
            prerequis: 'Le fournisseur a au moins une commande non soldée.',
            etapes: ['Ouvrir le détail du fournisseur', 'Lancer "Tout régler" avec le montant, le mode et la référence', 'Valider'],
            resultatAttendu:
              'Le montant réglé est réparti sur les commandes dues du fournisseur, en commençant par les plus anciennes, jusqu’à épuisement.',
          },
          {
            id: 'ACH-68',
            titre: 'Exiger une référence pour tout règlement fournisseur non espèces',
            besoin: 'Garder une preuve traçable (numéro de chèque, référence de virement) pour tout règlement qui n’est pas en espèces.',
            fonctionnement:
              'Le mode de règlement (espèces, chèque, virement, carte) conditionne le caractère obligatoire du champ référence : un règlement non espèces ne peut être validé sans référence renseignée.',
            prerequis: 'Le mode de règlement choisi n’est pas "espèces".',
            etapes: ['Choisir un mode de règlement chèque, virement ou carte', 'Tenter de valider sans renseigner de référence'],
            resultatAttendu: 'La validation est refusée tant que la référence n’est pas renseignée pour un mode non espèces.',
          },
        ],
      },
      {
        nom: 'Réassort et répartition du stock rayon / réserve',
        accesCode: 'commande.repartition-stock',
        description:
          'Redistribution interne guidée ou automatique entre rayon et réserve, avec conservation des lots en FEFO et traçabilité complète des mouvements.',
        scenarios: [
          {
            id: 'ACH-69',
            titre: 'Consulter l’historique des répartitions de stock',
            besoin:
              'Savoir qui ou quel automatisme a déplacé quel stock, quand et entre quels emplacements, pour auditer les mouvements internes.',
            fonctionnement:
              'Chaque transfert conserve le type manuel ou automatique, l’utilisateur, le produit, la quantité, les emplacements source et destination ainsi que les stocks avant/après. L’historique est filtrable par période, utilisateur, emplacement, produit ou type, et exportable en PDF.',
            etapes: [
              'Ouvrir "Répartition de stock"',
              'Filtrer par type, utilisateur, emplacement, produit ou période',
              'Comparer les stocks source et destination avant/après',
              'Exporter l’historique si nécessaire',
            ],
            resultatAttendu:
              'Les répartitions et leur impact quantitatif correspondent aux filtres appliqués, et l’export PDF reprend fidèlement la liste.',
          },
          {
            id: 'ACH-70',
            titre: 'Suivre les suggestions automatiques de réassort rayon (depuis la réserve)',
            besoin:
              'Identifier automatiquement les produits dont le rayon est sous seuil alors que la réserve est approvisionnée, sans devoir comparer manuellement les deux stocks.',
            fonctionnement:
              'Après une vente ou un ajustement, le système peut alimenter une suggestion de type RAYON lorsque le stock vendable doit être complété et que la réserve est disponible. La quantité proposée, plafonnée au stock réellement disponible en réserve, reste modifiable avant validation. Lors de l’exécution, les lots les plus proches de péremption sont transférés en premier (FEFO).',
            etapes: [
              'Ouvrir les suggestions de réassort rayon',
              'Ajuster si besoin la quantité suggérée d’une ligne',
              'Valider le déplacement de stock',
            ],
            resultatAttendu:
              'Le stock réserve diminue et le stock rayon augmente des quantités validées ; les quantités des lots suivent le même mouvement en ordre FEFO et le transfert est historisé.',
          },
          {
            id: 'ACH-71',
            titre: 'Ranger automatiquement le surplus du rayon en réserve après réception',
            besoin:
              'Éviter de surcharger le rayon lors d’une livraison tout en maintenant automatiquement le stock de sécurité en réserve.',
            fonctionnement:
              'Quand une réception fait dépasser le stock maxi du rayon et que la réserve est sous son seuil, une suggestion de type RÉSERVE calcule l’excédent transférable. Pour les produits qui viennent d’être réceptionnés, le rangement est exécuté automatiquement après l’enregistrement des lots : le surplus passe du rayon vers la réserve et les lots sont déplacés en FEFO.',
            prerequis:
              'Le produit possède un emplacement rayon et un emplacement réserve ; le stock rayon dépasse son maxi et la réserve doit être complétée.',
            etapes: [
              'Finaliser une réception qui crée un surplus rayon',
              'Vérifier le rangement automatique vers la réserve',
              'Consulter l’historique de répartition et les emplacements des lots',
            ],
            resultatAttendu:
              'Seul le surplus au-delà du stock maxi est rangé en réserve, les lots et quantités restent cohérents et une répartition automatique est tracée.',
          },
          {
            id: 'ACH-72',
            titre: 'Effectuer une répartition manuelle entre rayon et réserve',
            besoin: 'Déplacer du stock à l’initiative de l’utilisateur, en dehors de toute suggestion automatique.',
            fonctionnement:
              'La répartition manuelle demande le produit, le stock source et la quantité ; la destination opposée rayon/réserve est résolue automatiquement et peut être créée si elle n’existe pas encore. Les lots correspondants sont déplacés du plus proche au plus lointain de péremption.',
            etapes: [
              'Ouvrir la répartition manuelle',
              'Sélectionner le produit et le stock source',
              'Saisir la quantité',
              'Autoriser si nécessaire la création de la destination',
              'Enregistrer',
            ],
            resultatAttendu:
              'Le stock source diminue, la destination augmente, les lots sont ventilés en FEFO et la répartition est tracée dans l’historique.',
          },
        ],
      },
    ],
  },
  {
    id: 'REF',
    nom: 'Produits',
    icone: 'fa-solid fa-database',
    description:
      'Un catalogue vivant au service de la marge et de la disponibilité : chaque produit réunit tarifs, fournisseurs, emplacements, lots, ventes, achats et mouvements pour décider plus vite et agir sans quitter sa fiche.',
    fonctionnalites: [
      {
        nom: 'Fiche produit — création, édition, suppression',
        accesCode: 'catalogue',
        accesSuffixe: 'bouton de création, ou ligne du produit pour l’éditer',
        description: 'Formulaire à onglets : infos générales, prix/TVA, stock, fournisseurs...',
        scenarios: [
          {
            id: 'REF-01',
            titre: 'Créer un nouveau produit',
            besoin:
              'Rendre un nouveau produit vendable et commandable, avec toutes ses données de référence nécessaires au calcul du prix et de la TVA.',
            fonctionnement:
              'La fiche produit relie le produit à ses référentiels (TVA, rayon, famille...) ; une fois enregistré, il devient immédiatement disponible dans les recherches de vente et de commande.',
            etapes: ['Renseigner désignation, code-barres, prix d’achat/vente, TVA, rayon, famille', 'Enregistrer'],
            resultatAttendu: 'Le produit est disponible en recherche vente/commande avec toutes ses données de référence.',
          },
          {
            id: 'REF-02',
            titre: 'Modifier une fiche produit',
            besoin: 'Corriger ou actualiser les informations d’un produit existant (prix, rayon, TVA...).',
            fonctionnement:
              'La modification met à jour la fiche produit ; les ventes déjà réalisées conservent les prix qui étaient en vigueur au moment de la vente (elles ne sont jamais recalculées rétroactivement).',
            etapes: ['Ouvrir la fiche produit', 'Modifier les champs concernés', 'Enregistrer'],
            resultatAttendu: 'La fiche reflète la modification pour les ventes futures, sans altérer l’historique des ventes passées.',
          },
          {
            id: 'REF-03',
            titre: 'Activer ou couper le suivi des lots d’un produit',
            besoin:
              'Corriger un réglage isolé sans rouvrir le formulaire complet — typiquement au moment où l’on s’aperçoit, en réception, qu’un produit réclame (ou ne réclame plus) un numéro de lot.',
            fonctionnement:
              'Le panneau de détail du produit porte des interrupteurs qui s’enregistrent SUR-LE-CHAMP, sans bouton de validation : le suivi des lots est le plus structurant. Activé, il exige un numéro de lot et une date de péremption à chaque réception de ce produit ; coupé, la réception se fait sans. Le reste de la fiche n’est pas touché.',
            etapes: [
              'Ouvrir le panneau de détail du produit',
              'Basculer le suivi des lots',
              'Constater l’effet immédiat, puis rétablir le réglage',
            ],
            resultatAttendu:
              'Le réglage est enregistré immédiatement, sans passer par le formulaire complet ni toucher au reste de la fiche.',
          },
          {
            id: 'REF-04',
            titre: 'Supprimer un produit',
            besoin: 'Retirer un produit créé par erreur ou définitivement abandonné.',
            fonctionnement:
              'La suppression est bloquée si le produit est déjà référencé par des mouvements (ventes, stock, commandes) ; dans ce cas, seule une désactivation est possible.',
            prerequis: 'Le produit n’a aucun mouvement associé (vente, stock, commande).',
            etapes: ['Ouvrir la fiche produit', 'Lancer la suppression'],
            resultatAttendu:
              'Le produit est supprimé s’il n’a aucun mouvement associé ; sinon la suppression est refusée avec un message explicite.',
          },
          {
            id: 'REF-05',
            titre: 'Retrouver et segmenter rapidement le catalogue produits',
            besoin:
              'Retrouver un produit précis parmi le catalogue, depuis n’importe quel écran qui en a besoin (vente, commande, référentiels).',
            fonctionnement:
              'La recherche accepte la désignation, le CIP ou l’EAN et se combine avec les filtres famille, rayon et état du catalogue : actifs, désactivés, déconditionnables, produits détail déconditionnés ou tous.',
            etapes: [
              'Ouvrir le catalogue produits',
              'Saisir un nom, CIP ou EAN',
              'Combiner si besoin un filtre de famille, de rayon ou d’état',
            ],
            resultatAttendu: 'La liste isole immédiatement les produits correspondant à l’ensemble des critères choisis.',
          },
          {
            id: 'REF-06',
            titre: 'Importer des produits en masse (CSV/JSON)',
            besoin: 'Créer ou mettre à jour un grand nombre de produits sans saisie manuelle un par un (migration, catalogue fournisseur).',
            fonctionnement:
              'Le fichier importé (CSV ou JSON) est analysé ligne par ligne ; les lignes en erreur sont isolées dans un rapport de rejet consultable séparément, sans bloquer l’import des lignes valides.',
            etapes: ['Préparer le fichier d’import', 'Lancer l’import CSV ou JSON', 'Consulter le résultat et le rapport de rejet'],
            resultatAttendu: 'Les lignes valides sont importées ; les lignes en erreur sont listées dans un rapport de rejet consultable.',
          },
          {
            id: 'REF-07',
            titre: 'Imprimer les étiquettes d’un produit',
            besoin: 'Réétiqueter un produit dont le code-barres d’origine est abîmé ou absent, ou étiqueter un produit reconditionné.',
            fonctionnement: 'L’étiquette générée reprend le code-barres et le prix du produit tels qu’enregistrés dans sa fiche.',
            etapes: ['Ouvrir la fiche produit', 'Lancer l’impression des étiquettes'],
            resultatAttendu: 'L’étiquette imprimée est fidèle aux données actuelles de la fiche produit (code, prix).',
          },
          {
            id: 'REF-65',
            titre: 'Imprimer l’étiquette d’un lot, avec son code DataMatrix',
            besoin:
              'Rendre lisible par l’application une boîte dont le marquage du fabricant ne l’est pas : l’étiquette interne réencode le code du catalogue, le numéro de lot et la péremption dans un symbole que le comptoir et l’inventaire savent relire.',
            fonctionnement:
              'À côté de l’étiquette standard — le code article seul — un second type d’étiquette porte le lot. Le type se choisit à l’impression, et l’étiquette standard n’est pas modifiée pour autant. Le type « Lot » demande le lot à étiqueter, pris dans la liste des lots en stock avec sa péremption et sa quantité ; un article sans lot n’offre que le standard, et l’écran le dit. Un lot qui n’aurait ni numéro ni péremption se replie sur le code-barres simple, pour ne jamais imprimer une trame incomplète.',
            prerequis: 'L’article est suivi par lot et détient au moins un lot en stock.',
            etapes: [
              'Ouvrir les actions de l’article et lancer l’impression des étiquettes',
              'Choisir le type « Lot », puis le lot à étiqueter',
              'Lancer l’impression',
            ],
            resultatAttendu:
              'Les étiquettes du lot choisi sont produites, chacune portant le code de l’article, son numéro de lot et sa date de péremption.',
          },
          {
            id: 'REF-66',
            titre: 'Choisir le format de planche ou le rouleau d’étiquettes',
            besoin:
              'Imprimer droit sur le consommable réellement acheté : une planche du commerce a sa propre grille, et une imprimante à rouleau n’a pas de page à remplir.',
            fonctionnement:
              'Le catalogue des formats est servi par l’application : planches A4 de 14 à 65 étiquettes et rouleaux d’imprimante d’étiquettes, groupés par support dans la même liste. Le format choisi commande la grille imprimée et la borne de la position de départ : passer à une planche plus petite ramène la position à la première case plutôt que de laisser une valeur hors bornes. Sur un rouleau, la position de départ disparaît — l’imprimante déroule, il n’y a pas de planche entamée à reprendre — et le nombre d’étiquettes n’est plus plafonné par la planche.',
            etapes: [
              'Ouvrir l’impression des étiquettes d’un article',
              'Choisir une planche plus petite et constater la nouvelle borne de la position de départ',
              'Choisir un rouleau : la position de départ n’a plus lieu d’être',
            ],
            resultatAttendu:
              'Le format retenu décide de la grille imprimée, de la capacité annoncée et de la présence même de la position de départ.',
          },
          {
            id: 'REF-67',
            titre: 'Imprimer une réglette de gondole',
            besoin: 'Afficher le prix au rayon, sur l’étagère et non sur la boîte : le client lit le prix, le vendeur lit le libellé.',
            fonctionnement:
              'La réglette est un type d’étiquette à part : prix en gros, libellé, code en petit, et jamais de numéro de lot. Elle se demande au même endroit que les autres étiquettes et s’imprime sur le même catalogue de formats — les planches les plus larges lui conviennent mieux.',
            etapes: ['Ouvrir l’impression des étiquettes d’un article', 'Choisir le type « Réglette »', 'Lancer l’impression'],
            resultatAttendu: 'La réglette produite porte le prix en évidence et le libellé de l’article, sans numéro de lot.',
          },
          {
            id: 'REF-68',
            titre: 'Imprimer l’étiquette d’une préparation magistrale',
            besoin:
              'Étiqueter le pot d’une préparation réalisée à l’officine : ce qu’il contient, pour qui, préparé quand, à utiliser avant quand.',
            fonctionnement:
              'Le contenu de l’étiquette est saisi au moment de l’impression : nom de la préparation — prérempli avec l’article d’où l’on part —, composition, patient, prescripteur, posologie, date de préparation, date limite d’utilisation et mention particulière. La composition est exigée : une étiquette de préparation sans composition n’en est pas une. Rien n’est conservé — l’étiquette est une sortie, pas un enregistrement ; le registre des préparations reste un chantier à part.',
            etapes: [
              'Ouvrir l’impression des étiquettes d’un article',
              'Choisir le type « Préparation » et constater que l’impression attend la composition',
              'Saisir la composition, puis lancer l’impression',
            ],
            resultatAttendu:
              'L’étiquette du pot porte la composition saisie et ses dates ; tant que la composition manque, l’impression reste refusée.',
          },
          {
            id: 'REF-39',
            titre: 'Suspendre puis réactiver un produit sans le supprimer',
            besoin:
              'Rendre un produit temporairement invendable (rupture prolongée, litige) sans perdre sa fiche ni son historique, contrairement à une suppression.',
            fonctionnement:
              'Un produit suspendu passe en statut désactivé et n’est plus proposé à la vente ; il redevient vendable dès sa réactivation, sans avoir perdu aucune donnée.',
            etapes: [
              'Ouvrir la fiche ou la liste produits',
              'Suspendre le produit',
              'Vérifier qu’il n’est plus vendable',
              'Réactiver le produit',
            ],
            resultatAttendu:
              'Le produit suspendu n’apparaît plus en vente ; une fois réactivé, il redevient vendable avec toutes ses données intactes.',
          },
          {
            id: 'REF-40',
            titre: 'Retirer durablement un produit de la gestion courante',
            besoin:
              'Sortir définitivement un produit de la gestion courante (sans le supprimer) quand il ne sera plus jamais réapprovisionné.',
            fonctionnement:
              'Dans l’interface actuelle, ce retrait repose sur la désactivation du produit : il disparaît des ventes et commandes courantes tout en conservant sa fiche et son historique. Il reste retrouvable avec le filtre "Produits désactivés" et peut être réactivé si nécessaire.',
            prerequis: 'Le produit n’est plus destiné à être réapprovisionné.',
            etapes: [
              'Ouvrir la liste produits',
              'Mettre le produit en veille',
              'Le retrouver au besoin avec le filtre des produits désactivés',
            ],
            resultatAttendu: 'Le produit ne perturbe plus la gestion courante, mais ses données restent conservées et consultables.',
          },
          {
            id: 'REF-60',
            titre: 'Mettre en veille ou réactiver plusieurs produits en une seule action',
            besoin:
              'Traiter rapidement une gamme entière temporairement indisponible ou remise en circulation, sans modifier chaque fiche séparément.',
            fonctionnement:
              'La sélection multiple du catalogue ouvre une barre d’actions permettant de désactiver ou réactiver tous les produits sélectionnés. Les deux actions demandent une confirmation, qui rappelle le nombre de produits concernés ; la sélection est vidée une fois le traitement terminé.',
            prerequis: 'L’utilisateur dispose du droit de modification du catalogue.',
            etapes: ['Sélectionner plusieurs produits dans la liste', 'Choisir "Mettre en veille" ou "Réactiver"', 'Confirmer si demandé'],
            resultatAttendu:
              'Tous les produits sélectionnés changent d’état et la sélection est automatiquement réinitialisée à la fin du traitement.',
          },
          {
            id: 'REF-62',
            titre: 'Fusionner des produits en doublon du catalogue',
            besoin:
              'Éliminer un doublon créé par erreur dans le catalogue sans perdre les ventes, stocks, lots, prix et commandes déjà rattachés à chacune des fiches concernées.',
            fonctionnement:
              'Depuis la sélection multiple du catalogue, l’utilisateur choisit le produit à conserver (la cible) parmi les produits sélectionnés ; un tableau comparatif (stock, prix, ventes des 12 derniers mois, dernières vente/entrée/modification) l’aide à trancher. Une analyse préalable détaille ensuite les données qui seront réaffectées ou fusionnées (stocks, lots, tarifs assurance, fournisseurs, rayons, ventes...) et signale les cas nécessitant un arbitrage : conflit de lot de même numéro (fusionner les quantités ou supprimer le lot en doublon, au choix de l’utilisateur) et conflit de stock sur un même emplacement (jamais fusionné automatiquement : un ajustement manuel reste nécessaire pour reporter la quantité si besoin). Une boîte (produit ayant un déconditionné rattaché) peut être fusionnée : si une seule des deux boîtes a un déconditionné, il est simplement re-parenté vers la boîte cible ; si les deux boîtes ont chacune un déconditionné actif, leurs ventes sont automatiquement fusionnées entre les deux déconditionnés (jamais le stock, jamais les commandes — un déconditionné ne se commande pas) et le déconditionné de la boîte source est archivé, pour ne jamais laisser deux déconditionnés actifs sous la même boîte cible. Un produit rattaché à plusieurs déconditionnés (cas de données non conforme à la convention 1 boîte = 1 déconditionné) est exclu de la fusion. Une fois confirmée, la fusion réaffecte les données au produit cible et archive les produits fusionnés (désactivés, jamais supprimés physiquement).',
            prerequis:
              'Au moins deux produits sélectionnés ; aucun des produits fusionnés (ni la cible) n’a plus d’un produit détail (déconditionné) rattaché.',
            etapes: [
              'Sélectionner au moins deux produits doublons dans le catalogue (boîtes et/ou déconditionnés)',
              'Lancer "Fusionner" et confirmer l’action',
              'Choisir le produit à conserver à l’aide du tableau comparatif',
              'Consulter l’analyse (dont le sort du déconditionné rattaché s’il y en a un) et trancher chaque conflit de lot proposé',
              'Confirmer la fusion',
            ],
            resultatAttendu:
              'Les données des produits fusionnés (stocks, lots, tarifs, fournisseurs, rayons, ventes...) sont réaffectées ou fusionnées sur le produit cible selon les choix effectués ; le déconditionné rattaché est re-parenté ou ses ventes fusionnées selon le cas ; les produits fusionnés sont archivés (désactivés) et un ajustement manuel de stock reste signalé si un conflit d’emplacement (boîte ou déconditionné) n’a pas été résorbé.',
          },
          {
            id: 'REF-63',
            titre: 'Affecter une DCI à plusieurs produits en une seule action',
            besoin:
              'Rattacher à leur substance active les produits d’un catalogue repris d’un autre logiciel, qui arrive presque toujours sans DCI — sans elle, la substitution générique ne propose rien.',
            fonctionnement:
              'Depuis la sélection multiple du catalogue, une fenêtre demande la substance à appliquer et rappelle les produits retenus. Un produit peut porter plusieurs molécules : par défaut la DCI choisie s’ajoute aux leurs, « Remplacer » les réduit à elle seule. Une fois validée, le nombre de produits rattachés est annoncé et la sélection est réinitialisée.',
            prerequis: 'Au moins un produit sélectionné au catalogue ; la DCI existe déjà au référentiel.',
            etapes: [
              'Sélectionner plusieurs produits au catalogue',
              'Lancer « Affecter une DCI », choisir la substance et le mode (ajouter ou remplacer)',
              'Valider et contrôler le nombre de produits rattachés',
            ],
            resultatAttendu:
              'Tous les produits sélectionnés portent la DCI choisie, en plus de leurs molécules ou à leur place selon le mode, le nombre de rattachements est confirmé et la sélection est réinitialisée.',
          },
          {
            id: 'REF-64',
            titre: 'Décrire un produit associant plusieurs molécules',
            besoin:
              'Décrire fidèlement une association — AUGMENTIN, c’est de l’amoxicilline ET de l’acide clavulanique — pour la retrouver par chacune de ses molécules et préparer le contrôle des interactions.',
            fonctionnement:
              'Un produit porte une ou plusieurs molécules, dans un ordre : la première est la principale. Le catalogue filtré sur une molécule retrouve aussi les associations qui la contiennent. La synthèse du produit affiche ses molécules jointes par « + », et la fiche les présente dans leur ordre, modifiables.',
            prerequis: 'Le produit est rattaché à ses molécules (fiche produit ou affectation en masse).',
            etapes: [
              'Filtrer le catalogue sur une molécule de l’association, par exemple l’acide clavulanique',
              'Ouvrir la synthèse du produit',
              'Ouvrir la fiche en modification, onglet « Classification »',
            ],
            resultatAttendu:
              'Le produit est retrouvé par sa seconde molécule ; sa synthèse affiche « AMOXICILLINE + ACIDE CLAVULANIQUE » et sa fiche les deux molécules, principale en tête.',
          },
        ],
      },
      {
        nom: 'Panneau détail produit — stock et ventes',
        accesCode: 'catalogue',
        accesSuffixe: 'produit sélectionné ▸ panneau de détail',
        description: 'Onglets mouvements, indicateurs, ventes mensuelles, lots/péremption, génériques.',
        scenarios: [
          {
            id: 'REF-08',
            titre: 'Auditer et ventiler les mouvements de stock d’un produit',
            besoin:
              'Comprendre pourquoi le stock d’un produit est à tel niveau (ventes, réceptions, ajustements) en cas de doute ou de litige.',
            fonctionnement:
              'L’onglet "Mouvements" rapproche chaque jour le stock initial, les sorties (ventes, retours fournisseur, périmés, ajustements, déconditionnements, transferts), les entrées (réceptions, annulations, ajustements, retours dépôt), les inventaires et le stock final. La période, l’emplacement et un ou plusieurs types de mouvement peuvent être filtrés.',
            etapes: [
              'Ouvrir la fiche produit puis l’onglet "Mouvements"',
              'Choisir la période, l’emplacement éventuel et les types à analyser',
              'Comparer les totaux d’entrées, de sorties et le stock final',
            ],
            resultatAttendu:
              'L’évolution du stock est explicable jour par jour, avec une ventilation et des totaux cohérents pour chaque type de mouvement.',
          },
          {
            id: 'REF-09',
            titre: 'Consulter les indicateurs clés d’un produit',
            besoin: 'Évaluer d’un coup d’œil la santé d’un produit (stock actuel, seuils, rotation) sans naviguer entre plusieurs écrans.',
            fonctionnement:
              'Le panneau d’indicateurs agrège pour ce produit son stock actuel, ses seuils de réapprovisionnement et des mesures de rotation, calculés à partir des mêmes données que le reste de l’application (stock, ventes).',
            etapes: ['Ouvrir la fiche produit', 'Consulter la carte "Indicateurs clés" de l’onglet Synthèse'],
            resultatAttendu: 'Les indicateurs affichés correspondent à l’état réel du stock et des ventes du produit.',
          },
          {
            id: 'REF-41',
            titre: 'Consulter la marge, la couverture de stock et le statut légal d’un produit',
            besoin:
              'Savoir si un produit est rentable et connaître les contraintes réglementaires qui s’appliquent à sa vente (ordonnance, stupéfiants...), sans consulter des écrans séparés.',
            fonctionnement:
              'L’onglet Synthèse calcule la marge absolue et le taux de marge du produit, sa couverture de stock en jours et sa rotation annuelle, et affiche un badge de statut légal (sans liste, liste I, liste II, stupéfiants, PSO) déterminant ses contraintes réglementaires.',
            etapes: ['Ouvrir la fiche produit', 'Consulter l’onglet "Synthèse"'],
            resultatAttendu:
              'La marge, la couverture de stock, la rotation et le statut légal affichés correspondent aux données réelles du produit.',
          },
          {
            id: 'REF-42',
            titre: 'Activer les attributs réglementaires d’un produit',
            besoin:
              'Signaler les contraintes propres à un produit (gestion de lot obligatoire, chaîne du froid, garde officine...) pour que le reste de l’application en tienne compte automatiquement.',
            fonctionnement:
              'Des bascules dédiées activent ou désactivent, directement depuis l’onglet Synthèse : le caractère thermosensible (chaîne du froid), le statut de médicament essentiel, le statut de produit de garde, et une classification personnalisée qui prévaut sur la classification ABC automatique. Le statut légal, lui, ne se bascule pas : il se lit, et se change dans le formulaire complet. Le suivi des lots, réglage opérationnel, fait l’objet de REF-03.',
            etapes: ['Ouvrir l’onglet "Synthèse" de la fiche produit', 'Activer ou désactiver l’attribut concerné'],
            resultatAttendu:
              'L’attribut activé est immédiatement pris en compte par les écrans concernés (ex. gestion de lot exigée à la réception, alerte chaîne du froid).',
          },
          {
            id: 'REF-10',
            titre: 'Visualiser la dynamique des ventes d’un produit',
            besoin:
              'Repérer la tendance de consommation et la valeur générée par un produit pour ajuster son réapprovisionnement et ses objectifs commerciaux.',
            fonctionnement:
              'Sur la période choisie, le graphique superpose les quantités vendues et le montant net agrégés par date, avec deux échelles adaptées pour comparer volume et valeur.',
            etapes: [
              'Ouvrir la fiche produit puis l’onglet "Ventes"',
              'Choisir une période prédéfinie ou personnalisée',
              'Afficher le graphique',
            ],
            resultatAttendu:
              'Le graphique met en évidence l’évolution réelle des quantités vendues et du montant net sur la période sélectionnée.',
          },
          {
            id: 'REF-11',
            titre: 'Consulter les lots et dates de péremption d’un produit',
            besoin: 'Savoir quels lots sont en stock et leur échéance, pour prioriser leur vente ou anticiper leur retrait.',
            fonctionnement:
              'L’onglet "Stock" de la fiche produit liste les lots physiquement en stock avec leur quantité, leur date de péremption et leur état d’alerte, classés du premier expirant au dernier (FEFO). Il alimente aussi la Gestion des péremptions.',
            etapes: ['Ouvrir la fiche produit', 'Ouvrir l’onglet "Stock", qui présente les lots par ordre de péremption'],
            resultatAttendu: 'Les lots affichés et leurs quantités correspondent au stock réel du produit.',
          },
          {
            id: 'REF-43',
            titre: 'Voir les lots triés FEFO avec alerte sur les lots urgents',
            besoin:
              'Identifier immédiatement quel lot vendre en priorité et lequel risque de périmer bientôt, sans comparer manuellement toutes les dates.',
            fonctionnement:
              'Les lots sont triés par date de péremption croissante (FEFO — premier expiré, premier sorti) ; un lot expirant sous 90 jours est mis en avant comme urgent, avec un code couleur à 3 niveaux (critique sous 30 jours, avertissement sous 90 jours, normal au-delà).',
            etapes: [
              'Ouvrir l’onglet "Lots / péremption" d’un produit ayant plusieurs lots',
              'Vérifier l’ordre et la mise en avant des lots proches de péremption',
            ],
            resultatAttendu:
              'Les lots apparaissent triés du plus proche au plus lointain de péremption, avec le code couleur correspondant à leur urgence réelle.',
          },
          {
            id: 'REF-44',
            titre: 'Saisir manuellement un lot pour un produit',
            besoin:
              'Régulariser le stock d’un lot connu physiquement mais non encore enregistré (ex. lot oublié à la réception), sans passer par un nouveau bon de réception.',
            fonctionnement:
              'La saisie manuelle crée un lot (numéro, date de péremption, quantité, officine) directement rattaché au produit depuis sa fiche.',
            etapes: [
              'Ouvrir l’onglet "Lots / péremption" de la fiche produit',
              'Saisir un nouveau lot (numéro, péremption, quantité, officine)',
              'Enregistrer',
            ],
            resultatAttendu: 'Le lot saisi apparaît dans la liste des lots du produit avec sa quantité ajoutée au stock.',
          },
          {
            id: 'REF-12',
            titre: 'Consulter les génériques équivalents d’un produit',
            besoin: 'Proposer une alternative générique moins chère ou disponible quand le produit princeps est en rupture.',
            fonctionnement:
              'L’onglet « Génériques » du panneau de détail, à côté des rayons, liste les équivalents enregistrés pour le produit — proposés par le grossiste ou issus d’une fusion de produits : DOLIPRANE, EFFERALGAN et PARACETAMOL GE partagent la même molécule et se substituent l’un à l’autre. Pour chaque équivalent, il affiche son prix de vente, son stock disponible et la nature de l’équivalence — générique ou substitut thérapeutique.',
            etapes: ['Retrouver le produit au catalogue', 'Ouvrir l’onglet "Génériques" du panneau de détail'],
            resultatAttendu:
              'Les équivalents enregistrés pour le produit s’affichent avec leur prix, leur stock et la nature de l’équivalence.',
          },
          {
            id: 'REF-58',
            titre: 'Analyser le détail commercial des ventes d’un produit',
            besoin:
              'Mesurer précisément la contribution d’un produit au chiffre d’affaires, à la TVA et aux remises, sans lancer un rapport général.',
            fonctionnement:
              'L’onglet "Ventes" détaille chaque opération avec sa date, sa référence, son prix unitaire, sa quantité, ses montants TTC, TVA, HT, remise et net, ainsi que l’opérateur. Le pied de tableau totalise tous ces indicateurs sur la période filtrée.',
            etapes: [
              'Ouvrir l’onglet "Ventes" du produit',
              'Choisir la période',
              'Analyser le détail et les totaux',
              'Exporter le relevé en PDF si nécessaire',
            ],
            resultatAttendu: 'Le détail, les totaux et le PDF reflètent les ventes réelles du produit sur la période choisie.',
          },
          {
            id: 'REF-59',
            titre: 'Analyser l’historique des achats d’un produit',
            besoin:
              'Suivre les volumes et montants investis dans un produit pour mieux négocier, contrôler les réceptions et comparer achat et rotation.',
            fonctionnement:
              'L’onglet "Achats" liste les entrées avec leur date, référence, quantité, prix et montant d’achat, ainsi que l’opérateur. Les quantités et montants sont totalisés et peuvent être visualisés dans un graphique combiné ou exportés en PDF.',
            etapes: [
              'Ouvrir l’onglet "Achats" du produit',
              'Choisir une période prédéfinie ou personnalisée',
              'Comparer le tableau, les totaux et le graphique',
              'Exporter en PDF si besoin',
            ],
            resultatAttendu:
              'Les achats du produit sont restitués avec leurs volumes, leur valorisation et leur tendance sur la période sélectionnée.',
          },
          {
            id: 'REF-61',
            titre: 'Exporter et visualiser l’évolution complète du stock produit',
            besoin:
              'Partager une preuve exploitable des variations de stock ou détecter visuellement une rupture, une hausse anormale ou un écart d’inventaire.',
            fonctionnement:
              'Le graphique des mouvements combine le stock final, les entrées et les sorties au fil du temps. Les données filtrées peuvent être exportées en PDF ou en Excel pour contrôle, archivage ou analyse complémentaire.',
            etapes: ['Filtrer les mouvements du produit', 'Afficher le graphique d’évolution', 'Lancer l’export PDF ou Excel'],
            resultatAttendu:
              'Le graphique et les fichiers exportés correspondent au même périmètre de mouvements que celui analysé à l’écran.',
          },
        ],
      },
      {
        nom: 'Codes alternatifs du produit',
        accesCode: 'catalogue',
        accesSuffixe: 'produit sélectionné ▸ onglet « Codes alternatifs »',
        description:
          'Les codes supplémentaires sous lesquels un article est reconnu au scan, quand la boîte livrée ne porte pas le code du catalogue.',
        version: '2.1.45',
        scenarios: [
          {
            id: 'REF-69',
            titre: 'Consulter et compléter les codes alternatifs d’un article',
            besoin:
              'Savoir sous quels codes un article est reconnu au scan, et en ajouter un sans attendre la prochaine réception : le code du fabricant, l’EAN d’une autre boîte, le code interne d’un grossiste.',
            fonctionnement:
              'L’onglet liste les codes mémorisés du plus récent au plus ancien, avec la nature de chacun, la date de mémorisation et qui l’a posée. Les codes de la fiche fournisseur et l’EAN laboratoire restent reconnus sans y figurer : ces codes les complètent, ils ne les recopient pas. Un code s’ajoute en le scannant ou en le saisissant — sa nature est déduite de sa forme, il n’y a rien d’autre à renseigner. Le retrait demande confirmation et ne touche pas la fiche : le code cesse simplement d’être reconnu. Un article désactivé n’en reçoit plus.',
            etapes: [
              'Ouvrir le panneau de détail de l’article, puis l’onglet « Codes alternatifs »',
              'Ajouter un code en le scannant ou en le saisissant',
              'Retirer ce code et confirmer',
            ],
            resultatAttendu:
              'Le code ajouté figure en tête de la liste avec sa nature et sa date ; retiré, il en disparaît sans que la fiche de l’article ait changé.',
          },
        ],
      },
      {
        nom: 'Rayons et emplacements du produit',
        accesCode: 'catalogue',
        accesSuffixe: 'fiche produit ▸ onglet « Rayons »',
        description: 'Onglet "Rayons" de la fiche produit — affectation produit → rayon, potentiellement sur plusieurs stockages.',
        scenarios: [
          {
            id: 'REF-45',
            titre: 'Assigner un produit à un rayon',
            besoin:
              'Indiquer où trouver physiquement le produit dans l’officine, pour l’équipe en rayon comme pour l’inventaire par rayon.',
            fonctionnement:
              'Le produit est rattaché à un emplacement (rayon) dans un stockage donné ; il peut être réassigné à tout moment vers un autre rayon du même stockage.',
            etapes: ['Ouvrir l’onglet "Rayons" de la fiche produit', 'Assigner ou déplacer le produit vers un rayon', 'Enregistrer'],
            resultatAttendu: 'Le rayon affiché sur la fiche produit correspond à l’emplacement enregistré.',
          },
          {
            id: 'REF-46',
            titre: 'Affecter un produit à un stockage supplémentaire',
            besoin:
              'Gérer le placement d’un produit présent sur plusieurs entités (officine principale et dépôt secondaire), sans dupliquer sa fiche.',
            fonctionnement:
              'Un produit peut être affecté à un stockage additionnel, avec son propre rayon dans ce stockage, indépendamment de son placement dans le stockage principal.',
            etapes: [
              'Ouvrir l’onglet "Rayons" de la fiche produit',
              'Affecter le produit à un stockage supplémentaire',
              'Choisir son rayon dans ce stockage',
            ],
            resultatAttendu:
              'Le produit apparaît placé dans chacun des stockages auxquels il a été affecté, avec un rayon propre à chacun.',
          },
          {
            id: 'REF-47',
            titre: 'Cloner le placement rayon d’un produit vers un autre stockage',
            besoin: 'Reproduire rapidement le même placement rayon sur un second stockage plutôt que de le ressaisir manuellement.',
            fonctionnement:
              'Le clonage reprend le rayon du produit dans son stockage d’origine et l’applique à un stockage cible sélectionné.',
            prerequis: 'Le produit est déjà placé dans un rayon d’un stockage.',
            etapes: ['Depuis la liste produits, sélectionner "Cloner le rayon"', 'Choisir le stockage cible', 'Valider'],
            resultatAttendu: 'Le produit est placé dans le stockage cible, au même rayon que dans le stockage d’origine.',
          },
          {
            id: 'REF-70',
            titre: 'Lire le rayon et le stock d’un article depuis le magasin où l’on travaille',
            besoin:
              'Un article détenu par l’officine et par la parapharmacie n’est pas rangé au même endroit, et n’y est pas détenu en même quantité. Celui qui le cherche, ou qui propose un équivalent au comptoir, doit lire l’adresse et la quantité de SON magasin — pas celles d’un autre établissement.',
            fonctionnement:
              'Le rangement appartient au site : un rayon est rattaché à un stockage, donc à un seul magasin, et le même article porte une adresse propre dans chaque établissement. Les écrans du référentiel résolvent donc le rayon et le stock du magasin de la session — le catalogue annonce le rayon d’ici, et l’onglet des génériques les quantités détenues ici. Le catalogue d’un magasin ne liste par ailleurs que ce qu’il détient : une parapharmacie n’y trouve pas les médicaments de l’officine.',
            prerequis: 'Un article détenu dans deux magasins, et un compte affecté au second.',
            etapes: [
              'Ouvrir le catalogue depuis l’officine et relever le rayon d’un article partagé',
              'Y ouvrir l’onglet « Génériques » d’un article à équivalents et relever leurs stocks',
              'Se connecter avec un compte de l’unité de gestion et relever le rayon du même article',
            ],
            resultatAttendu:
              'Chaque magasin annonce son propre rayon pour le même article, et les stocks des équivalents sont exactement ceux détenus par l’officine — et non zéro, comme l’onglet l’affichait pour tout le monde.',
          },
        ],
      },
      {
        nom: 'Stock rayon / réserve du produit',
        accesCode: 'catalogue',
        accesSuffixe: 'fiche produit ▸ onglet « Stock »',
        description: 'Onglet "Stock" de la fiche produit — séparation entre le stock rayon et le stock de réserve.',
        scenarios: [
          {
            id: 'REF-48',
            titre: 'Consulter séparément le stock rayon et le stock réserve d’un produit',
            besoin:
              'Distinguer ce qui est immédiatement disponible en rayon de ce qui est en réserve, pour décider s’il faut réassortir avant la prochaine vente.',
            fonctionnement:
              'Le produit porte deux stocks distincts : un stock principal (rayon de vente) et un stock de sécurité (réserve), affichés et gérés séparément.',
            etapes: ['Ouvrir l’onglet "Stock" de la fiche produit', 'Consulter le stock rayon et le stock réserve'],
            resultatAttendu: 'Les deux stocks affichés correspondent aux quantités réellement détenues en rayon et en réserve.',
          },
          {
            id: 'REF-49',
            titre: 'Transférer manuellement entre le stock rayon et le stock réserve',
            besoin:
              'Réassortir le rayon depuis la réserve quand il est sous seuil, ou au contraire ranger un excédent de rayon en réserve.',
            fonctionnement:
              'Un transfert manuel déplace une quantité du stock réserve vers le stock rayon, ou inversement, selon le sens choisi.',
            etapes: ['Ouvrir l’onglet "Stock" de la fiche produit', 'Choisir le sens du transfert et la quantité', 'Valider'],
            resultatAttendu: 'Le stock source diminue et le stock destination (rayon ou réserve) augmente de la quantité transférée.',
          },
          {
            id: 'REF-50',
            titre: 'Comparer le seuil mini recommandé au seuil paramétré',
            besoin:
              'Détecter qu’un seuil de réapprovisionnement paramétré manuellement est devenu insuffisant par rapport à la consommation réelle du produit.',
            fonctionnement:
              'Le seuil mini recommandé est calculé automatiquement à partir de la consommation moyenne mensuelle et du délai de livraison du fournisseur, puis comparé au seuil réellement paramétré pour signaler une insuffisance.',
            etapes: ['Ouvrir l’onglet "Stock" d’un produit à rotation régulière', 'Comparer le seuil recommandé au seuil paramétré'],
            resultatAttendu:
              'Un écart entre le seuil recommandé (calculé) et le seuil paramétré est clairement signalé lorsque le seuil paramétré est insuffisant.',
          },
        ],
      },
      {
        nom: 'Fournisseurs du produit',
        accesCode: 'catalogue',
        accesSuffixe: 'fiche produit ▸ onglet « Fournisseurs »',
        description: 'Onglet "Fournisseurs" de la fiche produit.',
        scenarios: [
          {
            id: 'REF-51',
            titre: 'Rattacher plusieurs fournisseurs à un produit',
            besoin:
              'Pouvoir commander le même produit chez plusieurs grossistes (comparaison de prix, solution de repli en cas de rupture chez l’un d’eux).',
            fonctionnement:
              'Chaque fournisseur rattaché au produit porte son propre prix d’achat et son propre délai de livraison, indépendants des autres fournisseurs du même produit.',
            etapes: [
              'Ouvrir l’onglet "Fournisseurs" de la fiche produit',
              'Ajouter un fournisseur avec son prix d’achat et son délai de livraison',
            ],
            resultatAttendu: 'Le fournisseur ajouté apparaît dans la liste avec son prix et son délai propres.',
          },
          {
            id: 'REF-52',
            titre: 'Désigner le fournisseur principal d’un produit',
            besoin:
              'Déterminer quel fournisseur est utilisé par défaut pour le réapprovisionnement et le calcul du seuil, quand le produit a plusieurs fournisseurs.',
            fonctionnement:
              'Un seul fournisseur du produit est marqué "principal" à la fois ; il est utilisé par défaut pour les suggestions de réapprovisionnement et le calcul de seuil.',
            prerequis: 'Le produit a au moins deux fournisseurs rattachés.',
            etapes: ['Ouvrir l’onglet "Fournisseurs" de la fiche produit', 'Marquer un autre fournisseur comme principal'],
            resultatAttendu:
              'Un seul fournisseur est marqué principal à la fois, et c’est lui qui est utilisé pour le réapprovisionnement.',
          },
        ],
      },
      {
        nom: 'Prix de référence par tiers payant',
        accesCode: 'catalogue',
        accesSuffixe: 'fiche produit ▸ prix de référence par tiers payant',
        acces: 'Fiche d’un tiers payant ▸ ses prix de référence',
        description: 'Tarification négociée, accessible depuis la fiche produit ou depuis un tiers payant.',
        scenarios: [
          {
            id: 'REF-53',
            titre: 'Définir un prix de référence pour un produit chez un tiers payant',
            besoin:
              'Appliquer le tarif négocié avec un tiers payant sur un produit donné, plutôt que son prix catalogue standard, pour un calcul correct de la part assurance.',
            fonctionnement:
              'Le prix de référence peut être un montant fixe, un pourcentage du prix catalogue, ou une combinaison des deux, selon le type choisi.',
            etapes: [
              'Ouvrir "Prix de référence" depuis la fiche produit ou depuis le tiers payant',
              'Créer un prix de référence pour le couple produit/tiers payant',
              'Choisir le type (montant fixe, pourcentage, mixte)',
            ],
            resultatAttendu: 'Le prix de référence est enregistré pour ce couple produit/tiers payant, avec le type choisi.',
          },
          {
            id: 'REF-54',
            titre: 'Lister les prix de référence d’un tiers payant',
            besoin:
              'Auditer l’ensemble de la tarification négociée avec un tiers payant, sans devoir ouvrir chaque fiche produit une par une.',
            fonctionnement:
              'La liste des prix de référence peut être consultée indépendamment depuis la fiche du tiers payant, tous produits confondus.',
            etapes: ['Ouvrir la fiche du tiers payant', 'Consulter la liste de ses prix de référence produit'],
            resultatAttendu: 'La liste affichée correspond exactement aux prix de référence enregistrés pour ce tiers payant.',
          },
        ],
      },
      {
        nom: 'Déconditionnement produit (configuration)',
        accesCode: 'catalogue',
        accesSuffixe: 'fiche produit ▸ déconditionnement',
        description: 'Configuration et historique, distinct du geste de déconditionnement lui-même.',
        scenarios: [
          {
            id: 'REF-55',
            titre: 'Configurer un produit comme déconditionnable',
            besoin:
              'Permettre de vendre à l’unité un produit normalement conditionné en boîte, en définissant d’abord le produit "détail" correspondant.',
            fonctionnement:
              'Le produit conditionné est associé à un produit "détail" (l’unité), avec le facteur de conversion entre les deux, avant qu’un déconditionnement puisse être réalisé.',
            etapes: [
              'Ouvrir la configuration de déconditionnement du produit',
              'Associer ou créer le produit détail correspondant',
              'Enregistrer',
            ],
            resultatAttendu: 'Le produit est marqué déconditionnable et son produit détail associé est enregistré.',
          },
          {
            id: 'REF-56',
            titre: 'Consulter l’historique des déconditionnements d’un produit',
            besoin: 'Vérifier combien de boîtes d’un produit ont été déconditionnées et quand, pour expliquer l’évolution de son stock.',
            fonctionnement:
              'L’onglet dédié liste chronologiquement les déconditionnements réalisés sur ce produit, avec leur quantité et leur valorisation.',
            etapes: ['Ouvrir la fiche du produit conditionné', 'Consulter l’onglet "Déconditionnements"'],
            resultatAttendu: 'L’historique affiché correspond exactement aux déconditionnements réellement réalisés sur ce produit.',
          },
        ],
      },
      {
        // Fonctionnalité RETIRÉE VOLONTAIREMENT. La modale, l'action et son traitement
        // existent encore de bout en bout ; c'est l'entrée de menu qui a été ôtée, et il ne
        // faut pas la rétablir — le réapprovisionnement passe par l'écran de commande et par
        // les suggestions, qui savent regrouper par fournisseur ce qu'une commande à
        // l'article ne sait pas faire. Masqué plutôt que supprimé, pour garder trace de ce
        // qui a existé et éviter qu'un prochain passage ne « répare » ce qui est un choix.
        nom: 'Commande rapide depuis la fiche produit',
        accesCode: 'catalogue',
        hidden: true,
        scenarios: [
          {
            id: 'REF-57',
            titre: 'Commander rapidement un produit depuis sa fiche',
            besoin:
              'Déclencher un réapprovisionnement immédiat pour ce produit sans quitter sa fiche pour aller construire une commande complète.',
            fonctionnement:
              'La commande rapide crée directement une ligne pour ce produit dans une nouvelle commande fournisseur, ou l’intègre à une suggestion de réapprovisionnement existante si elle correspond.',
            etapes: [
              'Ouvrir la fiche ou la liste produits',
              'Lancer la commande rapide sur le produit',
              'Choisir le fournisseur et la quantité',
              'Valider',
            ],
            resultatAttendu:
              'Une commande (ou une ligne de suggestion existante) intègre le produit avec la quantité demandée, sans passer par l’écran de commande complet.',
          },
        ],
      },
      {
        nom: 'Classification ABC des produits',
        accesCode: 'catalogue',
        accesSuffixe: 'produit sélectionné ▸ classification',
        description: 'Classement de criticité/rotation, utilisé par le réapprovisionnement.',
        scenarios: [
          {
            id: 'REF-13',
            // API présente (`GET /api/classification/metriques/{produitId}`), AUCUN écran ne
            // la consomme : les métriques du score ne s'affichent nulle part. Masqué tant que
            // l'écran n'existe pas — le guide ne promet pas ce qu'on ne peut pas ouvrir.
            hidden: true,
            titre: 'Consulter la classification (métriques) d’un produit',
            besoin:
              'Comprendre pourquoi un produit est classé dans telle catégorie de criticité/rotation avant de contester ou d’ajuster manuellement.',
            fonctionnement:
              'Les métriques affichées (ventes, rotation, valeur) sont celles ayant servi au calcul automatique de la classification du produit.',
            etapes: ['Ouvrir les métriques de classification du produit'],
            resultatAttendu: 'Les métriques affichées expliquent la classe attribuée au produit.',
          },
          {
            id: 'REF-14',
            titre: 'Forcer manuellement la classification d’un produit (override)',
            besoin: 'Corriger une classification automatique jugée inadaptée pour un produit particulier (ex. produit saisonnier).',
            fonctionnement:
              'La surcharge manuelle remplace la classe calculée automatiquement et est historisée (log) pour en garder la trace et la justification.',
            etapes: [
              'Ouvrir la fiche produit, onglet "Approvisionnement"',
              'Choisir la classe voulue et verrouiller le calcul automatique, puis enregistrer',
            ],
            resultatAttendu: 'La classe forcée s’applique au produit et l’action est tracée dans le journal de classification.',
          },
          {
            id: 'REF-15',
            // Même cas que REF-13 : `GET /api/classification/logs/{produitId}` existe, aucun
            // écran ne l'appelle.
            hidden: true,
            titre: 'Consulter le journal des surcharges de classification',
            besoin: 'Auditer qui a modifié manuellement la classification d’un produit, et pourquoi.',
            fonctionnement: 'Chaque surcharge manuelle est journalisée avec son auteur, sa date et son motif.',
            etapes: ['Ouvrir le journal de classification du produit'],
            resultatAttendu: 'Le journal liste toutes les surcharges passées avec leur auteur et leur motif.',
          },
        ],
      },
    ],
  },
  {
    id: 'RFD',
    nom: 'Référentiel',
    icone: 'fa-solid fa-sitemap',
    description:
      'Données de référence transversales : familles, formes, gammes, laboratoires, TVA, tableaux (suppléments de prix), remises catalogue, rayons, officines et fournisseurs.',
    fonctionnalites: [
      {
        nom: 'Référentiels produit simples (familles, formes, gammes, laboratoires, DCI)',
        accesCode: 'referentiel',
        accesSuffixe: 'l’une des entrées « Famille Produit », « Forme Produit », « Gamme Produit », « Laboratoire » ou « DCI »',
        scenarios: [
          {
            id: 'RFD-01',
            titre: 'Créer un élément de référentiel produit',
            besoin:
              'Ajouter une nouvelle valeur de classement (famille, forme, gamme, laboratoire, DCI) pour pouvoir l’assigner à des fiches produit.',
            fonctionnement:
              'Chaque référentiel est une liste indépendante réutilisée par les fiches produit ; certains, comme les familles, sont eux-mêmes rattachés à une catégorie parente. Toute création est immédiatement proposée dans les listes déroulantes et filtres concernés.',
            etapes: ['Ouvrir le référentiel concerné (famille, forme, gamme, laboratoire...)', 'Créer un nouvel élément', 'Enregistrer'],
            resultatAttendu: 'Le nouvel élément est immédiatement sélectionnable dans les fiches produit et les filtres.',
          },
          {
            id: 'RFD-02',
            titre: 'Modifier un élément de référentiel produit',
            besoin: 'Corriger le libellé ou le rattachement d’une valeur de référentiel déjà utilisée.',
            fonctionnement:
              'La modification s’applique immédiatement à tous les produits déjà rattachés à cet élément (le libellé affiché change partout).',
            etapes: ['Ouvrir l’élément de référentiel', 'Modifier ses valeurs', 'Enregistrer'],
            resultatAttendu: 'Le changement se répercute sur tous les produits rattachés à cet élément.',
          },
          {
            id: 'RFD-03',
            titre: 'Empêcher la suppression d’un référentiel utilisé',
            besoin: 'Éviter de casser l’intégrité des données produit en supprimant une valeur de référentiel encore utilisée.',
            fonctionnement:
              'Avant suppression, le système vérifie si des produits référencent encore cet élément ; si oui, la suppression est bloquée.',
            prerequis: 'Le référentiel est utilisé par au moins un produit.',
            etapes: ['Tenter de supprimer l’élément de référentiel'],
            resultatAttendu: 'La suppression est bloquée avec un message explicite.',
          },
          {
            id: 'RFD-04',
            titre: 'Supprimer un élément de référentiel non utilisé',
            besoin: 'Nettoyer un référentiel créé par erreur ou jamais utilisé.',
            fonctionnement: 'Si aucun produit ne référence l’élément, la suppression s’effectue sans contrainte.',
            prerequis: 'Aucun produit n’utilise cet élément de référentiel.',
            etapes: ['Ouvrir l’élément de référentiel non utilisé', 'Le supprimer'],
            resultatAttendu: 'L’élément est supprimé et disparaît des listes de sélection.',
          },
        ],
      },
      {
        nom: 'Taux de TVA',
        accesCode: 'tva',
        scenarios: [
          {
            id: 'RFD-05',
            titre: 'Créer un taux de TVA',
            besoin: 'Déclarer un nouveau taux de TVA avant de pouvoir l’appliquer à des produits.',
            fonctionnement:
              'Le taux créé devient immédiatement disponible dans la fiche produit ; un taux de TVA ne peut pas être modifié après sa création, seulement supprimé puis recréé.',
            etapes: ['Ouvrir la liste des taux de TVA', 'Ajouter un nouveau taux', 'Enregistrer'],
            resultatAttendu: 'Le taux créé est disponible dans la liste et sélectionnable sur les fiches produit.',
          },
          {
            id: 'RFD-06',
            titre: 'Supprimer un taux de TVA',
            besoin: 'Retirer un taux de TVA créé par erreur ou devenu obsolète.',
            fonctionnement:
              'Comme un taux de TVA ne peut pas être modifié, une correction passe par sa suppression puis la création d’un nouveau taux.',
            etapes: ['Ouvrir la liste des taux de TVA', 'Supprimer le taux concerné'],
            resultatAttendu: 'Le taux supprimé disparaît de la liste et n’est plus proposé sur les fiches produit.',
          },
        ],
      },
      {
        nom: 'Tableaux',
        accesCode: 'tableaux',
        scenarios: [
          {
            id: 'RFD-07',
            titre: 'Créer ou modifier un tableau (supplément de prix)',
            besoin:
              'Répercuter une taxe, une contribution ou une majoration sur toute une catégorie de produits, sans retoucher chaque prix de vente un par un.',
            fonctionnement:
              'Un tableau est identifié par un code et une VALEUR, qui s’ajoute au prix de vente des produits qui le portent : un article à 1 550 rattaché à un tableau de valeur 100 se vend 1 650 en caisse. Le supplément est réappliqué à chaque réception, qui recalcule le prix depuis celui du fournisseur augmenté du tableau.',
            etapes: ['Créer ou modifier le tableau (code, valeur)', 'Enregistrer'],
            resultatAttendu: 'Le tableau est disponible pour y associer des produits, dont le prix de vente sera majoré de sa valeur.',
          },
          {
            id: 'RFD-08',
            titre: 'Associer ou dissocier des produits à un tableau',
            besoin:
              'Appliquer en masse une majoration de prix aux produits concernés, ou la lever si elle ne s’applique plus — une taxe ne vise jamais un article isolé mais une catégorie entière.',
            fonctionnement:
              'Un écran à deux colonnes présente les produits non rattachés d’un côté et les produits déjà rattachés de l’autre ; chaque produit, ou la totalité, peut être déplacé d’une colonne à l’autre.',
            etapes: [
              'Ouvrir le tableau',
              'Rechercher un produit dans la colonne des produits non rattachés',
              'Le déplacer vers la colonne des produits associés (ou inversement)',
            ],
            resultatAttendu:
              'Le produit déplacé apparaît désormais rattaché, ou détaché, du tableau — et son prix de vente en caisse est majoré, ou non, de la valeur de celui-ci.',
          },
        ],
      },
      {
        nom: 'Remises catalogue',
        accesCode: 'remises',
        scenarios: [
          {
            id: 'RFD-09',
            titre: 'Définir les taux de remise d’un code remise',
            besoin:
              'Fixer, pour un code de remise donné, le pourcentage de réduction applicable selon que la vente se fait avec ou sans ordonnance.',
            fonctionnement:
              'Chaque code de remise porte deux taux indépendants — un pour les ventes avec ordonnance et un pour les ventes sans ordonnance — appliqués automatiquement aux produits qui lui sont rattachés.',
            etapes: [
              'Créer ou modifier un code de remise',
              'Renseigner le taux pour la vente avec ordonnance et/ou sans ordonnance',
              'Enregistrer',
            ],
            resultatAttendu: 'Le code de remise applique désormais les taux définis aux produits qui lui sont rattachés.',
          },
          {
            id: 'RFD-10',
            titre: 'Affecter en masse des produits à un code de remise',
            besoin:
              'Rattacher rapidement un grand nombre de produits, par exemple tout un rayon, à un code de remise, sans les modifier un par un.',
            fonctionnement:
              'Les produits peuvent être filtrés par rayon ou recherchés par nom, sélectionnés individuellement ou tous à la fois, puis rattachés en une seule action au code de remise choisi.',
            etapes: [
              'Ouvrir la gestion des codes de remise',
              'Filtrer les produits par rayon ou par recherche',
              'Sélectionner les produits (ou tout sélectionner)',
              'Rattacher au code de remise',
            ],
            resultatAttendu: 'Les produits sélectionnés sont rattachés au code de remise choisi.',
          },
        ],
      },
      {
        nom: 'Promotions',
        accesCode: 'promotions',
        description:
          'Des remises datées sur une liste d’articles, appliquées par le comptoir sans aucune saisie, et qui s’arrêtent seules à leur échéance.',
        scenarios: [
          {
            id: 'RFD-22',
            titre: 'Créer et valider une promotion',
            besoin:
              'Lancer une opération commerciale — « −15 % sur les pansements jusqu’à la fin du mois » — sans compter sur la mémoire de chaque caissier.',
            fonctionnement:
              'La promotion se prépare en brouillon : mécanique (pourcentage, montant par unité ou prix fixe par article), période, seuil « à partir de N unités », plafonds par ticket et « dans la limite de N unités », et liste d’articles. Un médicament à prix administré et un article vendu au prix d’achat ou en dessous sont acceptés, mais signalés — dans la liste des articles, dans la liste des promotions, et par une confirmation à la validation : c’est au pharmacien d’en décider. Elle ne s’applique qu’une fois validée, aux ventes au comptant, aux ventes carnet et aux lignes non remboursées d’une vente assurance.',
            etapes: [
              'Ouvrir « Nouvelle promotion » et saisir le libellé, le taux et la date de fin',
              'Rechercher l’article et vérifier son prix en promotion',
              'Enregistrer en brouillon',
              'Valider la promotion',
            ],
            resultatAttendu: 'La promotion apparaît « En cours » dans la liste : le comptoir l’appliquera dès la vente suivante.',
          },
          {
            id: 'RFD-23',
            titre: 'Une promotion s’applique au comptoir sans saisie',
            besoin:
              'Faire payer le prix promotionnel sans qu’un caissier ait à se souvenir de l’opération ni à saisir une remise à la main.',
            fonctionnement:
              'À chaque changement du panier, le comptoir cherche les promotions validées du magasin, en vigueur à la date de la vente, qui couvrent l’article. Il retient la plus avantageuse pour le client et pose la remise sur la ligne. Une remise saisie à la main n’est jamais écrasée. Le libellé de la promotion est imprimé sur le ticket.',
            prerequis: 'Une promotion validée et en cours sur l’article vendu (RFD-22).',
            etapes: ['Ajouter l’article en promotion au panier', 'Lire la ligne : prix normal barré, prix remisé et nom de la promotion'],
            resultatAttendu:
              'La ligne affiche le montant normal barré, le montant remisé et le libellé de la promotion, sans aucune saisie.',
          },
          {
            id: 'RFD-24',
            titre: 'Une promotion s’arrête d’elle-même à son échéance',
            besoin: 'Ne pas continuer à vendre au prix promotionnel parce que personne n’a pensé à arrêter l’opération.',
            fonctionnement:
              'L’état « à venir, en cours, terminée » n’est pas enregistré : il se lit sur les dates à chaque vente. Le lendemain de la date de fin, la promotion passe d’elle-même à « Terminée » et le comptoir revient au prix normal, sans tâche planifiée ni intervention — même si le serveur est resté éteint à minuit.',
            prerequis: 'Une promotion validée dont la date de fin est passée.',
            etapes: [
              'Consulter la liste des promotions : l’opération est « Terminée »',
              'Ajouter l’article au panier : il est vendu au prix normal',
            ],
            resultatAttendu: 'La promotion échue est « Terminée » et ne remise plus aucune vente.',
          },
          {
            id: 'RFD-25',
            titre: 'Imprimer les étiquettes de rayon d’une promotion',
            besoin: 'Montrer la promotion en rayon : une promotion que la cliente ne voit pas ne fait rien vendre.',
            fonctionnement:
              'Une étiquette « PROMO » par article remisé, avec le prix normal barré, le prix remisé et la date de fin (et le seuil « dès N » s’il y en a un), sur tous les formats de planche et de rouleau. Seule une promotion validée, en cours ou à venir, s’étiquette : afficher un prix que la caisse ne ferait pas payer est refusé.',
            prerequis: 'Une promotion validée, en cours ou à venir.',
            etapes: ['Ouvrir les étiquettes de rayon de la promotion', 'Choisir le format et le nombre d’étiquettes, puis imprimer'],
            resultatAttendu: 'Le PDF des étiquettes « PROMO » est produit, une étiquette par article et par exemplaire demandé.',
          },
          {
            id: 'RFD-26',
            titre: 'Une offre « 2 achetés + 1 offert » au comptoir',
            besoin: 'Proposer « le troisième offert » sur une gamme sans que le caissier ait à compter ni à saisir une ligne gratuite.',
            fonctionnement:
              'L’offre N+M met en commun les unités de tous ses articles : la cliente peut mêler deux références. Par groupe de N+M unités, les M moins chères sont offertes ; les unités en surplus restent au prix normal. La remise du groupe se répartit sur toutes ses lignes, au prorata de leur montant : rendre ensuite l’article payé ne laisse pas l’article offert gratuit. Les unités gratuites du fournisseur ne sont jamais employées. L’étiquette de rayon porte le prix normal et l’offre en toutes lettres.',
            prerequis: 'Une offre N+M validée et en cours sur l’article vendu.',
            etapes: ['Ajouter deux unités : le groupe est incomplet, rien n’est offert', 'Ajouter la troisième : une unité est offerte'],
            resultatAttendu:
              'Avec trois unités, la ligne affiche le montant normal barré, le prix de deux unités et le libellé de l’offre.',
          },
          {
            id: 'RFD-27',
            titre: 'Vendre un pack en scannant son étiquette',
            besoin:
              'Vendre ensemble des articles différents à un prix de lot (« pansements + sparadrap = 2 000 F »), emballés par l’officine, sans saisir chaque article ni calculer la remise.',
            fonctionnement:
              'Le pack n’est pas un article stocké : chaque article garde sa ligne, sort de son propre stock et garde sa TVA. Le pack porte un code-barres, imprimé sur l’étiquette collée sur l’emballage. Au scan, le comptoir ajoute ses articles l’un après l’autre, à leur quantité. Le serveur reconnaît le pack complet et répartit la remise entre les lignes, au prorata de leur montant et au franc près. Un pack incomplet ne remise rien ; deux packs complets, deux fois. Saisis un à un, les articles sont reconnus de la même façon.',
            prerequis: 'Un pack validé et en cours, son étiquette imprimée (Étiquettes du pack).',
            etapes: [
              'Scanner l’étiquette du pack dans le champ produit',
              'Lire les lignes : chaque article porte le pack, et le tout fait le prix du pack',
            ],
            resultatAttendu: 'Les articles du pack sont au panier, chacun sur sa ligne, et leur total remisé est le prix du pack.',
          },
          {
            id: 'RFD-28',
            titre: 'Mettre tout un rayon en promotion',
            besoin: 'Lancer « −10 % sur tout le rayon accessoires » sans rechercher les articles un par un.',
            fonctionnement:
              'Sous la recherche d’article, une liste propose les rayons du magasin et les familles, avec leur nombre d’articles actifs. « Ajouter ses articles » les verse dans la liste de la promotion, sans doublon ; les médicaments à prix administré y entrent, signalés par un badge, et « Les retirer » les enlève d’un clic si on ne veut pas les promouvoir. C’est la liste qui s’enregistre, pas le rayon : chaque article passe les contrôles ordinaires, et un article rangé plus tard dans le rayon n’entre pas dans une promotion déjà validée. Si des articles tomberaient sous leur prix d’achat, « Les retirer » les enlève d’un clic.',
            prerequis: 'Un rayon qui range des articles à prix libre.',
            etapes: [
              'Ouvrir « Nouvelle promotion » et saisir le libellé, le taux et la date de fin',
              'Choisir le rayon et cliquer « Ajouter ses articles »',
              'Retirer les articles qui seraient vendus à perte, puis enregistrer en brouillon',
            ],
            resultatAttendu: 'Le brouillon porte tous les articles promouvables du rayon, et seulement eux.',
          },
          {
            id: 'RFD-29',
            titre: 'Une remise dès un montant d’achat',
            besoin:
              'Récompenser un panier plutôt qu’un article : « −10 % sur les soins dès 20 000 F d’achat », sans que le caissier ait à additionner ni à saisir la remise.',
            fonctionnement:
              'Le seuil se lit sur le prix normal des articles de la promotion présents dans le panier, pas sur tout le ticket : un article hors de la promotion ne l’aide pas à l’atteindre et n’est pas remisé. Atteint, le taux vaut pour tout ce montant, pas pour l’excédent. La remise est répartie sur les lignes au prorata de leur montant, au franc près : chacune garde sa TVA exacte, et un article rendu emporte sa part. Si un article est déjà mieux remisé par une autre promotion, la remise de panier ne s’applique que si elle fait gagner davantage. En rayon, l’étiquette porte le prix normal et « −10 % dès 20 000 CFA d’achat ».',
            prerequis: 'Une remise dès un montant d’achat validée et en cours, sur des articles à prix libre.',
            etapes: [
              'Ajouter des articles de l’opération sous le seuil : rien n’est remisé',
              'Ajouter l’article qui franchit le seuil : toutes les lignes de l’opération sont remisées',
            ],
            resultatAttendu: 'Les lignes de l’opération portent la promotion, et leur remise totale fait le taux de leur montant.',
          },
          {
            id: 'RFD-30',
            titre: 'Une promotion cumulable avec la remise produit',
            besoin:
              'Deux remises peuvent viser le même article : la remise produit (la « grille »), remise habituelle de l’officine que le caissier choisit pour la vente — un client fidèle, par exemple —, et la promotion, opération datée, souvent à l’initiative d’un laboratoire. Un client qui a déjà sa remise habituelle doit-il profiter en plus de la promotion du moment ? Par défaut non : empiler les remises est la première cause de perte de marge. Mais quand l’opération doit toucher tout le monde — une promotion financée par le laboratoire, comme « −10 % sur les pansements » —, le pharmacien la déclare cumulable : elle s’ajoute alors à la remise produit sans que l’une efface l’autre, et sans risquer de vendre à perte.',
            fonctionnement:
              'Par défaut, une promotion ne s’applique pas à une ligne déjà remisée par le caissier. Cochée « Cumulable avec la remise produit de la vente », elle s’applique après elle, sur le prix déjà remisé : la remise de la ligne est la somme des deux. Exemple : un article à 10 000 F, une remise produit de 5 % et une promotion cumulable de −10 %. La remise produit passe d’abord (500 F, reste 9 500 F), puis la promotion sur ce prix (950 F) : le client paie 8 550 F et la ligne porte 1 450 F de remise. Au comptoir, la promotion cède ce qu’il faut pour que l’article reste vendu au-dessus de son prix d’achat ; la remise du caissier n’est jamais réduite. Seules les promotions en pourcentage, en montant ou à prix fixe se cumulent : une offre N+M, un pack ou une remise par seuil d’achat ne s’appliquent jamais à une ligne remisée par la grille, et répartissent leur remise sur les prix normaux. Le cumul ne joue qu’avec la remise produit : une ligne porte toujours une seule promotion, la plus avantageuse pour le client. Chaque part est enregistrée séparément, ce qui permet au journal des remises de dire ce que chacune a coûté (VTE-79).',
            prerequis: 'Une promotion cumulable, validée et en cours ; une remise produit (grille) paramétrée.',
            etapes: ['Ajouter l’article en promotion au panier', 'Choisir la remise produit de la vente'],
            resultatAttendu: 'La ligne garde sa promotion, et sa remise s’ajoute à celle de la grille.',
          },
          {
            id: 'RFD-31',
            titre: 'Le bilan d’une promotion',
            besoin:
              'Savoir, à la fin d’une opération (ou en cours de route), ce qu’elle a coûté et ce qu’elle a rapporté, pour décider de la reconduire.',
            fonctionnement:
              'Le détail d’une promotion porte son bilan dès son premier jour : le coût de l’opération (la remise des lignes qu’elle a posées) et les unités remisées, les tickets et les clients identifiés qui en ont profité ; puis, pour ses articles, toutes ventes confondues, les unités vendues, le chiffre d’affaires net et la marge, comparés à la période précédente de même durée — celle qui finit la veille de l’opération. Seules les ventes clôturées et non annulées du magasin comptent ; une vente dépôt, qui est un transfert, n’entre pas. La marge déduit le coût d’achat enregistré à la vente. « Exporter » donne le même bilan en CSV, une ligne par article, avec le droit d’export.',
            prerequis: 'Une promotion validée, commencée.',
            etapes: ['Ouvrir le détail de la promotion', 'Lire le bilan', 'Exporter le bilan'],
            resultatAttendu: 'Le bilan compare l’opération à la période précédente ; le fichier CSV liste chaque article.',
          },
          {
            id: 'RFD-32',
            titre: 'Le journal des promotions, depuis le module',
            besoin: 'Passer de la liste des opérations à ce qu’elles ont remisé, ticket par ticket, sans changer d’écran.',
            fonctionnement:
              'Le module Promotions a deux onglets : la liste des promotions, puis leur journal. Ce journal est celui de Gestion Courante ▸ Journal des remises, onglet Promotions : les mêmes lignes, les mêmes filtres, le même export. Chaque onglet suit ses propres droits : on peut ouvrir le journal sans pouvoir créer de promotion.',
            prerequis: 'Une promotion appliquée à des ventes clôturées.',
            etapes: ['Ouvrir le module Promotions', 'Ouvrir l’onglet « Journal »', 'Choisir la période'],
            resultatAttendu: 'Le journal liste les lignes remisées par les promotions sur la période, avec le nom de chaque opération.',
          },
        ],
      },
      {
        nom: 'Rayons',
        accesCode: 'rayon',
        scenarios: [
          {
            id: 'RFD-11',
            titre: 'Créer ou modifier un rayon',
            besoin: 'Structurer l’implantation physique de l’officine pour le rangement, les inventaires par rayon et le reporting.',
            fonctionnement:
              'Un rayon est rattaché à un stockage et peut être qualifié par un type de zone (ambiant, froid, OTC, ordonnance, toxique, réserve, para) et une position, utiles pour organiser l’implantation et cibler les inventaires.',
            etapes: ['Créer ou modifier le rayon (code, libellé, stockage, type de zone, position)', 'Enregistrer'],
            resultatAttendu: 'Le rayon est disponible pour être assigné aux fiches produit et aux inventaires.',
          },
          {
            id: 'RFD-12',
            titre: 'Affecter des produits à un rayon depuis sa fiche',
            besoin: 'Composer ou compléter le contenu d’un rayon directement depuis sa fiche, sans repasser par chaque fiche produit.',
            fonctionnement:
              'Une recherche produit directement accessible depuis la fiche du rayon permet de l’affecter immédiatement à ce rayon.',
            etapes: ['Ouvrir la fiche du rayon', 'Rechercher un produit', 'Le sélectionner pour l’affecter au rayon'],
            resultatAttendu: 'Le produit apparaît dans la liste des produits du rayon.',
          },
          {
            id: 'RFD-13',
            titre: 'Déplacer ou retirer des produits d’un rayon',
            besoin: 'Réorganiser le contenu d’un rayon — déplacement vers un autre emplacement, retrait — individuellement ou en lot.',
            fonctionnement:
              'Un ou plusieurs produits sélectionnés peuvent être déplacés en une seule action vers un autre rayon ; si un produit choisi est déjà présent dans le rayon de destination, l’application le signale et propose de choisir un autre emplacement plutôt que de créer un doublon.',
            etapes: [
              'Ouvrir la fiche du rayon',
              'Sélectionner un ou plusieurs produits',
              'Choisir "Déplacer" et sélectionner le rayon de destination',
            ],
            resultatAttendu:
              'Les produits déplacés apparaissent dans le rayon de destination et ont disparu du rayon d’origine ; un déplacement vers un rayon où le produit existe déjà est signalé avant confirmation.',
          },
          {
            id: 'RFD-14',
            titre: 'Cloner un rayon ou son affectation produits vers un autre stockage',
            besoin:
              'Reproduire rapidement l’organisation d’un stockage (officine ou dépôt) sur un autre, sans ressaisir chaque rayon ou chaque affectation.',
            fonctionnement:
              'Le clonage peut porter soit sur la liste des rayons elle-même, soit sur l’affectation des produits d’un rayon donné vers les rayons correspondants d’autres stockages.',
            etapes: [
              'Choisir "Cloner les rayons" ou "Cloner vers" depuis la fiche d’un rayon',
              'Sélectionner le stockage cible',
              'Valider',
            ],
            resultatAttendu: 'Les rayons, ou les affectations produits, sont reproduits sur le stockage cible.',
          },
          {
            id: 'RFD-15',
            titre: 'Importer ou exporter les rayons et leurs affectations produits',
            besoin: 'Charger en masse une nouvelle implantation ou en extraire un état des lieux, sans saisie manuelle rayon par rayon.',
            fonctionnement:
              'Les rayons peuvent être importés ou exportés au niveau de l’officine ; les affectations produit-rayon peuvent elles aussi être importées par fichier pour un stockage donné.',
            etapes: [
              'Ouvrir la liste des rayons du stockage concerné',
              'Lancer l’import ou l’export',
              'Sélectionner le fichier (en import)',
            ],
            resultatAttendu:
              'Les rayons ou leurs affectations produits importés apparaissent dans la liste ; l’export produit un fichier reprenant l’état actuel.',
          },
          {
            id: 'RFD-16',
            titre: 'Lancer un inventaire ciblé depuis la fiche rayon',
            besoin:
              'Déclencher rapidement un inventaire physique limité à un seul rayon, sans passer par l’écran général de création d’inventaire.',
            fonctionnement: 'L’inventaire créé est automatiquement pré-rempli avec le stockage et le rayon concernés.',
            etapes: ['Ouvrir la fiche du rayon', 'Lancer "Inventaire"', 'Confirmer la création'],
            resultatAttendu: 'Un inventaire est créé, limité au rayon choisi, prêt à être renseigné.',
          },
        ],
      },
      {
        nom: 'Officines & dépôts',
        accesCode: 'depot.liste-depots',
        scenarios: [
          {
            id: 'RFD-17',
            titre: 'Créer ou modifier une officine/un dépôt',
            besoin: 'Déclarer un nouveau point de stockage (dépôt secondaire, nouvelle officine) avant de pouvoir y vendre ou y stocker.',
            fonctionnement:
              'Chaque officine ou dépôt porte son propre stock, distinct des autres entités, utilisé par les ventes dépôt, la répartition de stock et les inventaires.',
            etapes: ['Créer ou modifier l’officine ou le dépôt', 'Enregistrer'],
            resultatAttendu: 'L’officine ou le dépôt est disponible pour la vente, le stock et les inventaires.',
          },
        ],
      },
      {
        nom: 'Fournisseurs — fiche partenaire',
        accesCode: 'fournisseurs',
        scenarios: [
          {
            id: 'RFD-18',
            titre: 'Créer une fiche fournisseur complète',
            besoin:
              'Déclarer un fournisseur avant de pouvoir lui passer des commandes, avec toutes les informations nécessaires au suivi commercial.',
            fonctionnement:
              'La fiche fournisseur centralise ses coordonnées, son délai de livraison habituel, sa fréquence de commande, ses conditions de crédit (nombre de jours avant échéance, seuil critique) ainsi que le palier et le taux de remise de fin d’année négociés.',
            etapes: ['Créer un nouveau fournisseur', 'Renseigner ses coordonnées, délais et conditions commerciales', 'Enregistrer'],
            resultatAttendu: 'Le fournisseur est disponible pour la commande, la réception et le suivi de compte.',
          },
          {
            id: 'RFD-19',
            titre: 'Rattacher une agence à un fournisseur principal',
            besoin: 'Gérer un fournisseur qui dispose de plusieurs agences ou dépôts locaux, sans dupliquer sa fiche principale.',
            fonctionnement:
              'Une agence est une fiche fournisseur à part entière, rattachée à un fournisseur principal ; elle apparaît regroupée sous ce dernier dans la liste.',
            etapes: ['Ouvrir la fiche du fournisseur principal', 'Ajouter une nouvelle agence', 'Renseigner ses informations propres'],
            resultatAttendu: 'L’agence apparaît rattachée à son fournisseur principal dans la liste des fournisseurs.',
          },
          {
            id: 'RFD-20',
            titre: 'Importer des fournisseurs en masse',
            besoin: 'Charger rapidement un grand nombre de fournisseurs (migration, nouveau groupement d’achat) sans saisie manuelle.',
            fonctionnement: 'Le fichier importé crée ou met à jour les fiches fournisseurs correspondantes.',
            etapes: ['Lancer l’import de fournisseurs', 'Sélectionner le fichier', 'Consulter le résultat'],
            resultatAttendu: 'Les fournisseurs du fichier apparaissent dans la liste.',
          },
          {
            id: 'RFD-21',
            titre: 'Supprimer un fournisseur (et ses agences)',
            besoin: 'Retirer un fournisseur qui n’est plus utilisé.',
            fonctionnement:
              'La suppression d’un fournisseur principal supprime également toutes les agences qui lui sont rattachées ; l’utilisateur en est averti avant de confirmer.',
            etapes: ['Ouvrir la liste des fournisseurs', 'Lancer la suppression du fournisseur', 'Confirmer'],
            resultatAttendu: 'Le fournisseur, et ses agences le cas échéant, est supprimé de la liste.',
          },
        ],
      },
    ],
  },
  {
    id: 'STK',
    nom: 'Stock & Inventaire',
    icone: 'fa-solid fa-box',
    description:
      'Une maîtrise physique et financière du stock : PharmaSmart trace chaque correction, accélère les inventaires, sécurise les lots et les péremptions, organise les destructions et rééquilibre les quantités entre rayon, réserve, officines et dépôts.',
    fonctionnalites: [
      {
        nom: 'Ajustement de stock',
        accesCode: 'ajustements',
        scenarios: [
          {
            id: 'STK-01',
            titre: 'Préparer puis clôturer un ajustement de stock',
            besoin: 'Corriger un stock théorique erroné (casse, perte, erreur de saisie) sans passer par une vente ou une commande.',
            fonctionnement:
              'Une quantité positive prépare une entrée et une quantité négative une sortie. Tant que l’ajustement est en cours de saisie, ses lignes peuvent être corrigées ou supprimées sans modifier le stock. La clôture, avec un commentaire obligatoire, applique tous les mouvements et conserve l’auteur, la date, le motif, le stock avant et le stock après. Un ajustement clôturé n’est ensuite ni modifiable ni annulable depuis l’historique ; une erreur doit être compensée par un nouvel ajustement inverse.',
            etapes: [
              'Créer un nouvel ajustement',
              'Choisir un motif et rechercher le produit',
              'Saisir une quantité positive pour une entrée ou négative pour une sortie',
              'Ajouter la ligne et, si nécessaire, corriger ou supprimer les lignes avant validation',
              'Cliquer sur « Clôturer », saisir le commentaire obligatoire puis valider',
            ],
            resultatAttendu:
              'Les mouvements sont appliqués au stock uniquement à la clôture et l’ajustement validé devient consultable et exportable en PDF dans l’historique, sans action de modification ni d’annulation.',
          },
          {
            id: 'STK-02',
            titre: 'Ajuster un produit dans un stockage donné',
            besoin:
              'Corriger uniquement le stock de l’emplacement physique concerné, par exemple le rayon ou la réserve, sans affecter les autres stockages du produit.',
            fonctionnement:
              'Le sélecteur « Emplacement » propose les stockages accessibles à l’utilisateur et présélectionne le stock principal. La recherche produit et le stock affiché sont rattachés à l’emplacement choisi. Chaque ligne mémorise ce stockage : à la clôture, seule sa fiche de stock est créditée ou débitée. Les emplacements configurés peuvent inclure le rayon principal, la réserve, les toxiques ou la quarantaine.',
            etapes: [
              'Créer un nouvel ajustement',
              'Choisir l’emplacement cible dans « Emplacement »',
              'Rechercher le produit dans ce stockage',
              'Contrôler le stock actuel et le stock calculé après mouvement',
              'Saisir le motif et la quantité, ajouter la ligne puis clôturer l’ajustement',
            ],
            resultatAttendu:
              'La quantité est corrigée uniquement dans le stockage sélectionné ; les stocks du même produit dans les autres emplacements restent inchangés.',
          },
          {
            id: 'STK-03',
            titre: 'Ajuster un produit géré par lot',
            besoin:
              'Conserver la cohérence entre le stock global de l’emplacement et les quantités des lots lors d’une correction manuelle.',
            fonctionnement:
              'Lorsque la gestion des lots est activée, la sélection d’un produit et la saisie d’une quantité positive affichent les lots disponibles avec leur numéro, leur péremption et leur quantité. Le lot choisi est crédité dans l’emplacement ciblé. Si aucun lot n’est choisi, l’entrée est affectée automatiquement au dernier lot reçu. Pour une sortie négative, aucun lot n’est choisi manuellement : les lots sont débités automatiquement selon l’ordre FEFO, en commençant par la péremption la plus proche.',
            prerequis: 'La gestion des lots est activée et le produit possède au moins un lot enregistré.',
            etapes: [
              'Choisir l’emplacement, le motif et le produit',
              'Saisir une quantité positive pour afficher le choix du lot',
              'Sélectionner le lot à créditer en contrôlant son numéro et sa date de péremption',
              'Ajouter la ligne puis clôturer l’ajustement',
              'Pour une sortie, saisir une quantité négative et laisser l’application répartir automatiquement le débit en FEFO',
            ],
            resultatAttendu:
              'Le stock de l’emplacement et les quantités des lots restent synchronisés ; le lot sélectionné est crédité en entrée et les lots les plus proches de la péremption sont débités en priorité en sortie.',
          },
          {
            id: 'STK-46',
            titre: 'Repérer les écarts de stock à régulariser',
            besoin:
              'Savoir quels produits ont un stock négatif que les avoirs clients n’expliquent pas, pour les corriger avant qu’ils ne faussent les commandes et la valorisation.',
            fonctionnement:
              'Un stock négatif est normal tant qu’il correspond aux avoirs ouverts : c’est la marchandise due aux clients. La liste « Écarts à régulariser » ne retient que les produits dont le stock, réserve comprise, descend plus bas. Pour chacun, elle montre le stock, la quantité due aux avoirs et l’écart non expliqué, les plus grands en tête.',
            etapes: [
              'Ouvrir l’historique des ajustements',
              'Cliquer sur « Écarts à régulariser »',
              'Lire ce que compte une colonne avec son bouton ⓘ, à la souris ou au clavier',
              'Corriger chaque écart par un nouvel ajustement ou à l’inventaire',
            ],
            resultatAttendu: 'Seuls les produits dont le stock négatif dépasse les avoirs ouverts apparaissent, avec l’écart à corriger.',
          },
        ],
      },
      {
        nom: 'Inventaire — création et saisie',
        accesCode: 'inventaire.en-cours',
        description: 'Onglet "En cours".',
        scenarios: [
          {
            id: 'STK-04',
            titre: 'Créer un inventaire sur un périmètre donné',
            besoin:
              'Choisir précisément ce qui doit être compté (toute l’officine, un rayon, une famille, ou une catégorie ciblée comme les périmés ou les produits sous seuil) plutôt que de tout recompter systématiquement.',
            fonctionnement:
              'L’inventaire fige un périmètre à compter parmi plusieurs catégories possibles (officine entière, emplacement, rayon, famille, produits périmés, alerte péremption, vendus/invendus sur une période, sous seuil, en rupture) sans encore impacter le stock.',
            etapes: ['Créer un inventaire', 'Choisir le périmètre (officine, rayon, famille, ou catégorie ciblée)', 'Valider la création'],
            resultatAttendu: 'L’inventaire est créé avec les produits du périmètre choisi, en statut "créé".',
          },
          {
            id: 'STK-05',
            titre: 'Saisir les quantités comptées manuellement',
            besoin: 'Enregistrer le comptage physique produit par produit.',
            fonctionnement:
              'Chaque produit du périmètre peut recevoir une quantité comptée saisie manuellement, sans impact sur le stock réel tant que l’inventaire n’est pas clôturé.',
            etapes: ['Ouvrir l’inventaire en cours', 'Saisir la quantité comptée pour chaque produit'],
            resultatAttendu: 'La quantité comptée est enregistrée sur la ligne, sans modifier le stock réel.',
          },
          {
            id: 'STK-06',
            titre: 'Saisir les quantités comptées par scan',
            besoin: 'Accélérer le comptage et éviter les erreurs de recherche produit en scannant directement le code-barres.',
            fonctionnement:
              'Le comptage par scan se fait depuis l’APPLICATION MOBILE d’inventaire, douchette en main dans les rayons : le code scanné identifie le produit et incrémente sa quantité comptée. Les comptages remontent par synchronisation (`/store-inventory-lines/batch`), et l’écran de bureau signale leur arrivée — « Des comptages ont été enregistrés depuis un autre poste » — pour se rafraîchir. Le poste de bureau, lui, n’a pas de mode scan : on y saisit (STK-05) ou on importe (STK-26).',
            etapes: ['Ouvrir l’inventaire en cours en mode scan', 'Scanner chaque produit compté'],
            resultatAttendu: 'Chaque scan incrémente la quantité comptée de la bonne ligne d’inventaire.',
            // Masqué : le scan d'inventaire vit dans l'application MOBILE, hors du périmètre
            // des captures de bureau. Le poste desktop n'a pas de mode scan — il saisit
            // (STK-05) ou importe (STK-26) — et les comptages mobiles y arrivent par
            // synchronisation, signalés par le bandeau « comptages enregistrés depuis un
            // autre poste ».
            hidden: true,
          },
          {
            id: 'STK-07',
            titre: 'Suivre la progression d’un inventaire en cours',
            besoin: 'Savoir combien de lignes restent à compter avant de pouvoir clôturer.',
            fonctionnement:
              'L’onglet "En cours" affiche l’avancement du comptage (lignes comptées / total) pour chaque inventaire non clôturé.',
            etapes: ['Ouvrir l’onglet "En cours"', 'Consulter la progression de l’inventaire'],
            resultatAttendu: 'La progression affichée correspond au nombre réel de lignes déjà comptées.',
          },
          {
            id: 'STK-08',
            titre: 'Supprimer un inventaire non clôturé',
            besoin: 'Annuler un inventaire créé par erreur ou abandonné avant sa clôture.',
            fonctionnement:
              'La suppression retire l’inventaire et ses lignes de comptage, sans jamais avoir impacté le stock réel puisqu’il n’a pas été clôturé.',
            prerequis: 'L’inventaire n’est pas clôturé.',
            etapes: [
              'Repérer l’inventaire non clôturé dans la liste',
              'Lancer la suppression et lire la confirmation, qui nomme l’inventaire',
              'Confirmer et vérifier qu’il a quitté la liste',
            ],
            resultatAttendu: 'L’inventaire disparaît de la liste, sans aucun impact sur le stock.',
          },
          {
            id: 'STK-24',
            titre: 'Compter en mode "à l’aveugle"',
            besoin:
              'Empêcher que le compteur soit influencé par la quantité théorique affichée, pour fiabiliser la détection des écarts réels (vol, erreur) plutôt que de faire confiance au système.',
            fonctionnement:
              'En mode "à l’aveugle", la colonne quantité théorique est masquée pendant la saisie du comptage ; elle ne réapparaît qu’à la clôture, au moment de la comparaison avec le compté.',
            etapes: [
              'Créer ou ouvrir un inventaire en mode "à l’aveugle"',
              'Saisir les quantités comptées sans voir la quantité théorique',
            ],
            resultatAttendu: 'Aucune quantité théorique n’est visible pendant la saisie ; l’écart n’apparaît qu’à la clôture.',
          },
          {
            id: 'STK-25',
            titre: 'Compter au niveau du lot',
            besoin:
              'Pour les produits en gestion de lot, vérifier que le stock physique correspond bien lot par lot (numéro de lot, péremption), pas seulement en quantité globale par produit.',
            fonctionnement:
              'Quand l’inventaire porte sur des produits en gestion de lot, la saisie du comptage se fait par lot individuel plutôt que par quantité globale du produit.',
            prerequis: 'Le périmètre de l’inventaire inclut des produits en gestion de lot.',
            etapes: ['Ouvrir l’inventaire sur un produit en gestion de lot', 'Saisir la quantité comptée pour chaque lot'],
            resultatAttendu: 'Chaque lot du produit porte sa propre quantité comptée, distincte des autres lots du même produit.',
          },
          {
            id: 'STK-26',
            titre: 'Importer les quantités comptées depuis un fichier',
            besoin:
              'Renseigner en masse les quantités comptées (ex. relevées avec un terminal externe) plutôt que de tout ressaisir manuellement ligne par ligne.',
            fonctionnement:
              'Le fichier importé vient renseigner la quantité comptée des lignes de l’inventaire correspondantes, en complément de la saisie manuelle ou du scan.',
            prerequis: 'Un fichier de comptage au format attendu est disponible.',
            etapes: ['Ouvrir l’inventaire en cours', 'Importer le fichier de comptage', 'Vérifier les quantités importées'],
            resultatAttendu: 'Les quantités comptées des lignes concernées sont mises à jour à partir du fichier importé.',
          },
        ],
      },
      {
        nom: 'Inventaire tournant (planning)',
        accesCode: 'inventaire.tournant',
        description: 'Onglet "Tournant".',
        scenarios: [
          {
            id: 'STK-09',
            titre: 'Créer un planning d’inventaire tournant',
            besoin:
              'Répartir la charge de comptage dans le temps (par rayon/famille) plutôt que de tout recompter en une seule fois, tout en gardant une couverture régulière de l’ensemble du stock.',
            fonctionnement:
              'Le planning définit un périmètre (rayon/famille) et une périodicité, à partir desquels des inventaires seront générés automatiquement.',
            etapes: ['Ouvrir l’onglet "Tournant"', 'Créer un planning (rayon/famille, périodicité)', 'Enregistrer'],
            resultatAttendu: 'Le planning est créé et prêt à générer des inventaires selon sa périodicité.',
          },
          {
            id: 'STK-10',
            titre: 'Vérifier la génération automatique des inventaires planifiés',
            besoin: 'S’assurer que le planning produit bien les inventaires attendus, sans doublon ni oubli.',
            fonctionnement:
              'Le planning génère automatiquement des inventaires selon la périodicité et le périmètre définis, en évitant de recréer un inventaire déjà généré pour la même échéance.',
            etapes: [
              'Consulter le suivi du planning (exécutions passées, prochaine échéance)',
              'Déclencher l’échéance avec « Exécuter maintenant » plutôt que de l’attendre',
              'Vérifier l’inventaire généré dans l’onglet « En cours »',
            ],
            resultatAttendu: 'Un inventaire est généré pour l’échéance, sans doublon si l’échéance a déjà été traitée.',
          },
          {
            id: 'STK-11',
            titre: 'Modifier ou désactiver un planning tournant',
            besoin: 'Ajuster la périodicité ou le périmètre d’un planning, ou le suspendre temporairement.',
            fonctionnement: 'Un planning désactivé ne génère plus de nouveaux inventaires tant qu’il n’est pas réactivé.',
            etapes: [
              'Repérer le planning et son état (actif ou inactif)',
              'Ouvrir sa modification : le formulaire reprend les réglages en place',
              'Le désactiver, puis le réactiver — il conserve son historique d’exécutions',
            ],
            resultatAttendu: 'Le planning reflète la modification, ou cesse de générer des inventaires s’il est désactivé.',
          },
          {
            id: 'STK-28',
            titre: 'Planifier un tournant par classification ABC (Pareto) avec rotation automatique',
            besoin:
              'Prioriser le comptage des produits à forte valeur (classe A) plus souvent que les produits à faible enjeu (classe C), plutôt qu’une simple rotation par rayon ou famille.',
            fonctionnement:
              'En plus du rayon/famille, le planning peut cibler une classe de la classification ABC/Pareto ; à chaque génération, le planning avance automatiquement au rayon, à la famille ou à la classe suivante de la liste, garantissant une couverture complète dans le temps sans intervention manuelle.',
            etapes: [
              'Créer un planning avec critère "Classification ABC"',
              'Laisser le planning générer plusieurs échéances successives',
              'Vérifier que le périmètre couvert avance à chaque génération',
            ],
            resultatAttendu:
              'Chaque échéance porte sur la classe (ou le rayon/famille) suivante de la rotation, sans répéter deux fois le même périmètre avant d’avoir couvert tous les autres.',
          },
          {
            id: 'STK-29',
            titre: 'Assigner un employé responsable à un planning tournant',
            besoin:
              'Savoir qui doit réaliser chaque comptage généré par le planning, sans avoir à réassigner manuellement chaque inventaire.',
            fonctionnement:
              'Le planning porte un employé désigné ; chaque inventaire qu’il génère est automatiquement assigné à cet employé.',
            etapes: ['Créer ou modifier un planning', 'Désigner l’employé responsable', 'Vérifier qu’un inventaire généré lui est assigné'],
            resultatAttendu: 'L’inventaire généré par le planning porte l’employé désigné comme responsable.',
          },
          {
            id: 'STK-30',
            titre: 'Consulter le tableau de bord de l’inventaire tournant',
            besoin:
              'Avoir une vue d’ensemble de l’activité de comptage tournant (couverture réelle, échéances à venir) plutôt que de parcourir chaque planning individuellement.',
            fonctionnement:
              'Le tableau de bord agrège le nombre de plannings actifs, le nombre d’inventaires réalisés sur le mois, le taux de couverture du stock et les prochaines échéances.',
            etapes: ['Ouvrir le tableau de bord de l’inventaire tournant', 'Consulter les indicateurs et les prochaines échéances'],
            resultatAttendu:
              'Les indicateurs affichés (plannings actifs, inventaires du mois, taux de couverture, prochaines échéances) reflètent l’état réel des plannings.',
          },
        ],
      },
      {
        nom: 'Clôture d’inventaire et analyse des écarts',
        accesCode: 'inventaire.clotures',
        description: 'Qualification des écarts par cause.',
        scenarios: [
          {
            id: 'STK-12',
            titre: 'Clôturer un inventaire',
            besoin: 'Réconcilier le stock informatique avec le comptage physique de façon définitive.',
            fonctionnement:
              'La clôture compare, produit par produit, la quantité théorique à la quantité comptée, puis régularise le stock au résultat du comptage.',
            prerequis: 'Un inventaire "en cours" a été entièrement compté.',
            etapes: ['Ouvrir l’inventaire entièrement compté', 'Lancer la clôture'],
            resultatAttendu: 'Le stock est régularisé au résultat du comptage et l’inventaire passe au statut clôturé.',
          },
          {
            id: 'STK-13',
            titre: 'Qualifier la cause de chaque écart constaté',
            besoin:
              'Comprendre pourquoi un produit a un écart (casse, vol, erreur de réception, erreur de saisie, péremption) pour agir sur la cause racine plutôt que subir l’écart.',
            fonctionnement:
              'Chaque ligne en écart peut être qualifiée d’une cause (casse/dommage, vol, erreur de réception, erreur de saisie, péremption, cause inconnue) et d’un commentaire ; la valeur monétaire de l’écart est calculée à partir du dernier prix unitaire connu.',
            prerequis: 'Un inventaire clôturé présente des écarts.',
            etapes: [
              'Ouvrir l’analyse des écarts de l’inventaire clôturé',
              'Qualifier chaque ligne en écart avec une cause et un commentaire',
              'Enregistrer l’analyse',
            ],
            resultatAttendu:
              'Chaque ligne en écart porte une cause et un commentaire ; la valeur de l’écart est correctement calculée à partir du dernier prix connu.',
          },
          {
            id: 'STK-14',
            titre: 'Consulter le résumé des écarts par cause ',
            besoin:
              'Identifier la cause dominante des pertes (casse ? vol ? erreurs de réception ?) pour orienter les actions correctives.',
            fonctionnement: 'Le résumé agrège, pour l’inventaire, le nombre de lignes et la valeur totale des écarts par cause qualifiée.',
            prerequis: 'Les écarts de l’inventaire ont été qualifiés.',
            etapes: ['Ouvrir le résumé des écarts de l’inventaire', 'Consulter la répartition par cause'],
            resultatAttendu:
              'Le nombre de lignes et la valeur totale affichés par cause correspondent exactement aux qualifications enregistrées.',
          },
          {
            id: 'STK-15',
            titre: 'Consulter la valorisation globale d’un inventaire clôturé',
            besoin: 'Connaître la valeur totale du stock inventorié, avant et après régularisation.',
            fonctionnement:
              'La valorisation globale agrège la valeur des lignes de l’inventaire à partir des quantités comptées et des derniers prix connus.',
            prerequis: 'L’inventaire est clôturé.',
            etapes: ['Ouvrir l’inventaire clôturé', 'Consulter la valorisation globale'],
            resultatAttendu: 'La valeur globale affichée correspond à la somme des valeurs des lignes de l’inventaire.',
          },
          {
            id: 'STK-16',
            titre: 'Consulter la valorisation par famille, rayon ou emplacement',
            besoin: 'Savoir où se concentre la valeur du stock (quelle famille, quel rayon) plutôt qu’un seul chiffre global.',
            fonctionnement:
              'La valorisation peut être regroupée par famille, par rayon ou par emplacement de stockage, selon le regroupement choisi.',
            prerequis: 'L’inventaire est clôturé.',
            etapes: ['Ouvrir la valorisation de l’inventaire clôturé', 'Choisir le regroupement (famille, rayon, emplacement)'],
            resultatAttendu: 'La valeur affichée par groupe correspond à la somme des lignes appartenant réellement à ce groupe.',
          },
          {
            id: 'STK-17',
            titre: 'Exporter un inventaire clôturé',
            besoin: 'Conserver ou transmettre (comptabilité, direction) un justificatif détaillé de l’inventaire réalisé.',
            fonctionnement:
              'L’export reprend, pour chaque produit inventorié, la quantité théorique, la quantité comptée et l’écart tels qu’ils ont été figés à la clôture.',
            etapes: ['Sélectionner un inventaire clôturé', 'Lancer l’export'],
            resultatAttendu: 'Le fichier exporté contient les quantités théoriques, comptées et les écarts pour chaque produit.',
          },
          {
            id: 'STK-27',
            titre: 'Filtrer et regrouper un export d’inventaire',
            besoin:
              'Adapter le fichier exporté à son destinataire (ex. seulement un rayon pour un responsable rayon, regroupé par famille pour la comptabilité) plutôt qu’un seul export brut identique pour tous les usages.',
            fonctionnement:
              'L’export accepte un filtre par emplacement/rayon et un regroupement (par rayon, par famille, ou aucun), en plus de l’option gestion de lot.',
            etapes: [
              'Ouvrir l’export d’un inventaire',
              'Choisir le filtre d’emplacement/rayon et le regroupement souhaités',
              'Lancer l’export',
            ],
            resultatAttendu: 'Le fichier exporté ne contient que le périmètre filtré, organisé selon le regroupement choisi.',
          },
          {
            id: 'STK-31',
            titre: 'Restreindre l’accès à l’inventaire par autorisation',
            besoin:
              'Empêcher un utilisateur non habilité de consulter ou clôturer les inventaires, données sensibles pour la valorisation du stock.',
            fonctionnement:
              'L’accès à l’écran inventaire (et la clôture en particulier) est soumis à un privilège dédié ; un utilisateur sans ce privilège ne peut pas y accéder.',
            prerequis: 'Un utilisateur sans le privilège requis tente d’accéder à l’inventaire.',
            etapes: ['Se connecter avec un compte sans le privilège inventaire', 'Tenter d’accéder à l’écran inventaire ou de clôturer'],
            resultatAttendu: 'L’accès ou l’action est refusé pour l’utilisateur non habilité.',
          },
        ],
      },
      {
        nom: 'Gestion des péremptions — consultation et filtres',
        accesCode: 'peremptions.lot-perimes',
        description: 'Liste des lots périmés ou proches de péremption.',
        scenarios: [
          {
            id: 'STK-18',
            titre: 'Consulter les produits proches de péremption',
            besoin:
              'Anticiper les pertes financières en identifiant à temps les produits qui vont périmer, pour les vendre en priorité ou les retourner au fournisseur.',
            fonctionnement:
              'La liste croise les lots en stock avec leur date de péremption et calcule le nombre de jours restants, avec un code visuel d’alerte selon l’urgence (déjà périmé, périme aujourd’hui, à échéance).',
            prerequis: 'Des lots avec date de péremption proche existent en stock.',
            etapes: ['Ouvrir "Gestion des péremptions"', 'Consulter la liste triée par échéance'],
            resultatAttendu: 'Les produits concernés apparaissent avec le nombre de jours restants et une alerte visuelle.',
          },
          {
            id: 'STK-32',
            titre: 'Filtrer la liste des péremptions par officine, rayon, fournisseur, famille ou date',
            besoin:
              'Cibler un sous-ensemble précis de produits périmés (ex. seulement un rayon, ou un fournisseur pour préparer ses retours) plutôt que de parcourir toute la liste.',
            fonctionnement:
              'Des filtres avancés combinables (officine, emplacement/storage, fournisseur, famille de produit, rayon, période, recherche texte) affinent la liste affichée.',
            etapes: [
              'Ouvrir les filtres avancés de "Gestion des péremptions"',
              'Combiner un ou plusieurs critères',
              'Consulter la liste filtrée',
            ],
            resultatAttendu: 'Seuls les produits correspondant à tous les critères sélectionnés apparaissent dans la liste.',
          },
          {
            id: 'STK-33',
            titre: 'Utiliser les raccourcis "Déjà périmés" et "À échéance sous 30 jours"',
            besoin: 'Accéder en un clic aux deux vues les plus utilisées au quotidien, sans reconstruire les filtres à chaque fois.',
            fonctionnement:
              'Deux raccourcis appliquent directement un filtre prédéfini : produits dont la péremption est dépassée, ou produits périmant dans les 30 prochains jours.',
            etapes: ['Cliquer sur l’indicateur « Nbre de produits périmés » ou « Prochaines péremptions 30j » du bandeau'],
            resultatAttendu: 'La liste se filtre instantanément selon le raccourci choisi, sans configuration manuelle.',
          },
          {
            id: 'STK-34',
            titre: 'Choisir l’emplacement d’un lot périmé présent dans plusieurs stockages',
            besoin:
              'Traiter correctement un lot dont le même numéro existe physiquement dans plusieurs emplacements (officine et dépôt, par exemple), sans mélanger leurs quantités.',
            fonctionnement:
              'Si un lot périmé est réparti sur plusieurs emplacements, une sélection de l’emplacement concerné est exigée avant toute action de retrait ou de retour ; un lot mono-emplacement ne demande pas cette étape.',
            prerequis: 'Le lot est présent dans plusieurs emplacements de stockage.',
            etapes: [
              'Sélectionner un lot périmé présent dans plusieurs emplacements',
              'Choisir l’emplacement concerné avant de lancer le retrait ou le retour',
            ],
            resultatAttendu:
              'L’action ne peut être lancée qu’une fois l’emplacement choisi ; elle ne porte que sur la quantité de cet emplacement précis.',
          },
          {
            id: 'STK-35',
            titre: 'Exporter la liste des péremptions (PDF, Excel, CSV)',
            besoin: 'Transmettre ou archiver la liste des produits périmés ou proches péremption, selon les filtres appliqués.',
            fonctionnement: 'L’export reprend la liste telle que filtrée à l’écran, dans le format choisi (PDF, Excel ou CSV).',
            etapes: ['Filtrer la liste des péremptions selon le besoin', 'Choisir le format d’export souhaité'],
            resultatAttendu: 'Le fichier exporté correspond exactement à la liste filtrée affichée à l’écran.',
          },
        ],
      },
      {
        nom: 'Gestion des péremptions — retrait et retour fournisseur',
        accesCode: 'peremptions.lot-perimes',
        scenarios: [
          {
            id: 'STK-36',
            titre: 'Retirer un lot périmé du stock sans retour fournisseur',
            besoin: 'Sortir du stock un lot périmé qui ne peut pas (ou plus) être retourné au fournisseur, en constatant la perte.',
            fonctionnement:
              'Le retrait décrémente le stock du lot périmé sans créer de retour fournisseur ni d’avoir ; l’action est irréversible et demande confirmation.',
            prerequis: 'Le produit est périmé et présent dans la liste.',
            etapes: ['Sélectionner un lot périmé', 'Lancer "Retirer du stock"', 'Confirmer'],
            resultatAttendu: 'Le stock du lot est décrémenté, sans retour fournisseur créé.',
          },
          {
            id: 'STK-37',
            titre: 'Retirer plusieurs lots périmés du stock en une seule fois',
            besoin: 'Traiter en masse un lot important de produits périmés constatés en même temps, sans les retirer un par un.',
            fonctionnement:
              'Le retrait groupé affiche un récapitulatif (nombre de lots, quantité totale, valeur d’achat estimée) avant confirmation, puis décrémente le stock de tous les lots sélectionnés.',
            prerequis: 'Plusieurs lots périmés sont sélectionnés.',
            etapes: [
              'Sélectionner plusieurs lots périmés',
              'Lancer le retrait groupé',
              'Vérifier le récapitulatif (quantité, valeur estimée)',
              'Confirmer',
            ],
            resultatAttendu: 'Le stock de tous les lots sélectionnés est décrémenté, conformément au récapitulatif validé.',
          },
          {
            id: 'STK-19',
            titre: 'Créer un retour fournisseur depuis un lot périmé',
            besoin:
              'Récupérer un avoir auprès du fournisseur pour un lot périmé plutôt que de simplement constater la perte, en retrouvant automatiquement sa commande d’origine.',
            fonctionnement:
              'À l’ouverture, la commande et le fournisseur d’origine du lot sont résolus automatiquement : si un seul fournisseur est identifié, le formulaire est prérempli ; si plusieurs fournisseurs sont possibles, un choix est demandé ; si aucune commande source n’est trouvée, la référence peut être saisie manuellement ; si aucun fournisseur n’est associé au produit, la création est bloquée avec une invitation à compléter la fiche produit. La quantité à retourner est plafonnée à celle du lot, et l’avoir estimé (quantité × prix d’achat) est affiché avant validation.',
            prerequis: 'Le produit est périmé et présent dans la liste ; un motif de retour existe.',
            etapes: [
              'Depuis la liste des péremptions, sélectionner un lot',
              'Lancer "Créer un retour"',
              'Choisir le motif et ajuster la quantité si besoin',
              'Résoudre le fournisseur/la commande si demandé',
              'Valider',
            ],
            resultatAttendu:
              'Un retour fournisseur est créé avec ce lot et son motif ; le stock périmé est sorti ; les cas particuliers (fournisseur multiple, commande introuvable, fournisseur inconnu) sont gérés sans blocage silencieux.',
          },
          {
            id: 'STK-38',
            titre: 'Créer un retour fournisseur groupé depuis plusieurs lots périmés',
            besoin:
              'Constituer un seul retour fournisseur pour plusieurs lots périmés à la fois, avec un unique motif, plutôt que de répéter la création lot par lot.',
            fonctionnement:
              'Chaque lot sélectionné peut être inclus ou exclu et sa quantité ajustée individuellement (plafonnée à la quantité du lot) ; un motif unique s’applique à tout le lot groupé, et l’avoir total estimé est calculé sur les lignes incluses. Le traitement se fait ligne par ligne côté serveur : un échec sur une ligne n’empêche pas la création des retours pour les autres.',
            prerequis: 'Plusieurs lots périmés sont sélectionnés ; un motif de retour existe.',
            etapes: [
              'Sélectionner plusieurs lots périmés',
              'Lancer le retour groupé',
              'Ajuster les quantités et inclure/exclure des lignes si besoin',
              'Choisir le motif commun',
              'Valider',
            ],
            resultatAttendu:
              'Un retour fournisseur est créé pour chaque ligne incluse traitée avec succès ; le résultat indique précisément le nombre de retours créés et le nombre d’échecs.',
          },
        ],
      },
      {
        nom: 'Gestion des péremptions — déclaration manuelle',
        accesCode: 'peremptions.lot-perimes',
        accesSuffixe: 'déclaration manuelle de produits périmés',
        description: 'Pour les produits périmés constatés physiquement, hors suivi de lot informatique.',
        scenarios: [
          {
            id: 'STK-39',
            titre: 'Déclarer manuellement un produit périmé constaté physiquement',
            besoin:
              'Enregistrer un produit périmé découvert lors d’un contrôle physique (rayon, réserve) mais dont le lot n’est pas forcément suivi individuellement dans le système.',
            fonctionnement:
              'La déclaration recherche le produit, puis demande le numéro de lot, la date de péremption et la quantité ; la quantité saisie est plafonnée au stock total actuellement disponible pour ce produit.',
            prerequis: 'Le produit a du stock disponible.',
            etapes: [
              'Rechercher le produit',
              'Saisir le numéro de lot et la date de péremption',
              'Saisir la quantité constatée périmée',
              'Ajouter à la liste en cours',
            ],
            resultatAttendu: 'La ligne apparaît dans la liste en cours de constitution, sans encore impacter le stock.',
          },
          {
            id: 'STK-40',
            titre: 'Modifier ou retirer une ligne avant clôture de la déclaration',
            besoin:
              'Corriger une erreur de saisie (mauvaise quantité, ligne ajoutée par erreur) avant que la déclaration ne devienne définitive.',
            fonctionnement:
              'Tant que la déclaration n’est pas clôturée, chaque ligne saisie reste modifiable ou supprimable individuellement, sans impact sur le stock.',
            etapes: ['Ouvrir la liste en cours de constitution', 'Modifier la quantité d’une ligne, ou la supprimer'],
            resultatAttendu: 'La ligne reflète la correction ou disparaît de la liste, sans impact sur le stock.',
          },
          {
            id: 'STK-41',
            titre: 'Clôturer une déclaration de produits périmés',
            besoin: 'Rendre définitive la déclaration de périmés constatés, en retirant réellement les quantités du stock.',
            fonctionnement:
              'La clôture retire définitivement du stock toutes les quantités déclarées dans la liste en cours ; l’opération est irréversible et demande confirmation explicite.',
            prerequis: 'Au moins une ligne a été ajoutée à la déclaration en cours.',
            etapes: ['Ouvrir la liste en cours de constitution', 'Lancer la clôture', 'Confirmer'],
            resultatAttendu: 'Les quantités déclarées sont définitivement retirées du stock, et la liste en cours est vidée.',
          },
        ],
      },
      {
        nom: 'Lots à détruire',
        accesCode: 'peremptions.lot-a-detruire',
        description: 'Suivi et exécution de la destruction physique des produits périmés retirés du stock.',
        scenarios: [
          {
            id: 'STK-42',
            titre: 'Consulter et filtrer les lots à détruire',
            besoin:
              'Suivre les lots périmés retirés du stock jusqu’à leur destruction physique effective, en distinguant ce qui reste à détruire de ce qui l’a déjà été.',
            fonctionnement:
              'La liste des lots à détruire est filtrable par statut (déjà détruits / à détruire / tout), et par les mêmes critères que la liste des péremptions (officine, rayon, fournisseur, date, recherche), avec un résumé chiffré  de la quantité et de la valeur concernées.',
            etapes: ['Ouvrir "Lots à détruire"', 'Filtrer par statut et par critère si besoin', 'Consulter le résumé chiffré'],
            resultatAttendu: 'La liste et le résumé chiffré affichés correspondent exactement au filtre appliqué.',
          },
          {
            id: 'STK-43',
            titre: 'Marquer un lot comme détruit',
            besoin: 'Attester qu’un lot périmé a bien été physiquement détruit, pour clore son suivi.',
            fonctionnement: 'La destruction d’un lot est définitive et demande une confirmation explicite avant d’être enregistrée.',
            prerequis: 'Le lot est au statut "à détruire".',
            etapes: ['Sélectionner un lot à détruire', 'Confirmer la destruction'],
            resultatAttendu: 'Le lot passe au statut "détruit" et n’apparaît plus dans les lots restant à traiter.',
          },
          {
            id: 'STK-44',
            titre: 'Marquer plusieurs lots comme détruits en une seule fois',
            besoin: 'Traiter en une fois une session de destruction physique portant sur plusieurs lots, sans les valider un par un.',
            fonctionnement:
              'La destruction groupée affiche un récapitulatif (nombre de lots, quantité totale, valeur d’achat estimée) avant une confirmation explicite, l’action étant irréversible.',
            prerequis: 'Plusieurs lots au statut "à détruire" sont sélectionnés.',
            etapes: [
              'Sélectionner plusieurs lots à détruire',
              'Lancer la destruction groupée',
              'Vérifier le récapitulatif (quantité, valeur estimée)',
              'Confirmer',
            ],
            resultatAttendu: 'Tous les lots sélectionnés passent au statut "détruit", conformément au récapitulatif validé.',
          },
          {
            id: 'STK-45',
            titre: 'Exporter le procès-verbal de destruction (PDF, Excel, CSV)',
            besoin:
              'Disposer d’un justificatif officiel de destruction à archiver ou présenter à un contrôle réglementaire, en plus d’un export de données simple.',
            fonctionnement:
              'L’export PDF génère un document de type procès-verbal de destruction reprenant les lots filtrés ; des exports Excel et CSV bruts sont également disponibles pour un usage tableur.',
            etapes: ['Filtrer les lots à détruire selon le périmètre souhaité', 'Lancer l’export PDF, Excel ou CSV'],
            resultatAttendu: 'Le document généré (PV en PDF, ou fichier Excel/CSV) reprend exactement les lots filtrés à l’écran.',
          },
        ],
      },
      {
        nom: 'Déconditionnement',
        accesCode: 'catalogue',
        accesSuffixe: 'produit déconditionnable ▸ action « Déconditionner »',
        scenarios: [
          {
            id: 'STK-20',
            titre: 'Déconditionner une boîte en unités',
            besoin: 'Vendre à l’unité un produit normalement conditionné en boîte, sans casser la cohérence des stocks des deux formes.',
            fonctionnement:
              'Le déconditionnement retire une quantité de boîtes du stock du produit conditionné et ajoute au stock du produit unitaire la quantité d’unités correspondante (selon le facteur de conversion défini).',
            etapes: ['Sélectionner le produit conditionné', 'Lancer le déconditionnement', 'Valider la quantité d’unités générées'],
            resultatAttendu: 'Le stock du produit conditionné diminue et le stock du produit unitaire augmente en cohérence.',
          },
          {
            id: 'STK-21',
            titre: 'Bloquer un déconditionnement en stock insuffisant',
            besoin: 'Empêcher de déconditionner plus de boîtes que ce qui est réellement en stock.',
            fonctionnement:
              'La quantité de boîtes à déconditionner est vérifiée par rapport au stock disponible du produit conditionné avant toute validation.',
            prerequis: 'Le stock du produit conditionné est insuffisant pour la quantité demandée.',
            etapes: [
              'Ouvrir le déconditionnement d’un produit conditionné',
              'Saisir une quantité supérieure au stock disponible et constater le refus immédiat',
            ],
            resultatAttendu: 'L’opération est refusée avec un message explicite.',
          },
        ],
      },
      {
        nom: 'Répartition de stock entre officines/dépôts',
        accesCode: 'depot.stock-depot',
        scenarios: [
          {
            id: 'STK-22',
            titre: 'Suivre le stock détenu par un dépôt',
            besoin:
              'Rééquilibrer le stock entre deux entités (ex. officine en rupture, dépôt en surstock) sans passer par une commande fournisseur.',
            fonctionnement:
              'Le stock d’un dépôt se consulte dépôt par dépôt, produit par produit, avec sa valorisation d’achat. Il ne provient pas d’une commande fournisseur mais d’un TRANSFERT depuis l’officine — la vente dépôt (VTE-29), qui dessaisit l’officine sans encaissement ni chiffre d’affaires — et le retour dépôt fait le chemin inverse. Chaque mouvement est tracé des deux côtés.',
            etapes: [
              'Ouvrir le stock des dépôts',
              'Choisir le dépôt et consulter ce qu’il détient',
              'Constater les deux sens du transfert : alimenter le dépôt, ou reprendre',
            ],
            resultatAttendu: 'Le stock source diminue, le stock destination augmente, le mouvement est tracé.',
          },
          {
            id: 'STK-23',
            titre: 'Bloquer une répartition en stock source insuffisant',
            besoin: 'Empêcher de transférer plus de quantité que ce qui est réellement disponible dans l’entité source.',
            fonctionnement: 'La quantité à transférer est vérifiée par rapport au stock disponible de l’entité source avant validation.',
            prerequis: 'Le stock source est insuffisant pour la quantité demandée.',
            etapes: ['Tenter une répartition supérieure au stock disponible de la source'],
            // Masqué : le transfert vers un dépôt passe par la vente dépôt, dont le contrôle
            // de stock est celui du comptoir — déjà couvert par VTE-41, qui montre le refus
            // ET le forçage réservé aux habilités. Le redécrire ici ferait croire à un
            // second mécanisme.
            hidden: true,
            resultatAttendu: 'L’opération est refusée avec un message explicite.',
          },
          {
            id: 'STK-47',
            titre: 'Reprendre de la marchandise laissée en dépôt',
            besoin:
              'Récupérer un produit qui dort chez le dépositaire plutôt que de le racheter au grossiste, ou le reprendre avant qu’il ne se périme.',
            fonctionnement:
              'Le retour fait le chemin inverse de la vente dépôt : le dépôt se dessaisit, l’officine reprend, et rien n’est encaissé puisque rien n’avait été payé. Seuls les produits que le dépôt détient réellement sont proposés, chacun avec la quantité dont il dispose. Un seul enregistrement déplace le stock des deux côtés et laisse à chaque entité son propre mouvement, de sorte que l’historique du dépôt suit son stock aussi fidèlement que celui de l’officine.',
            etapes: [
              'Ouvrir le stock des dépôts et demander un retour',
              'Choisir le dépôt concerné : la liste se limite à ce qu’il détient',
              'Rechercher le produit, saisir la quantité reprise et l’ajouter au retour',
              'Enregistrer le retour',
            ],
            resultatAttendu:
              'Le stock du dépôt diminue, celui de l’officine augmente, et chaque côté porte son propre mouvement dans l’historique.',
          },
        ],
      },
    ],
  },
  {
    id: 'CLI',
    nom: 'Clients & Différés',
    icone: 'fa-solid fa-users',
    description:
      'Une relation client suivie sans perdre de vue la trésorerie : PharmaSmart centralise les achats, avoirs et ventes à crédit, mesure l’encours, facilite les encaissements et conserve une preuve claire de chaque règlement.',
    fonctionnalites: [
      {
        nom: 'Fiche client — création, édition, suppression',
        accesCode: 'customer',
        scenarios: [
          {
            id: 'CLI-01',
            titre: 'Créer une fiche client',
            besoin:
              'Identifier un client pour lui appliquer des règles spécifiques (remise, tiers payant, compte différé) et constituer son historique d’achats.',
            fonctionnement:
              'La fiche client centralise son identité et son éventuel tiers payant ; dès sa création, il devient sélectionnable en vente et chaque vente réalisée pour lui vient enrichir son historique.',
            etapes: ['Renseigner nom, contact, tiers payant/assurance éventuelle', 'Enregistrer'],
            resultatAttendu: 'Le client est sélectionnable en vente et son historique se constitue dès la première vente.',
          },
          {
            id: 'CLI-02',
            titre: 'Créer un client "non assuré" simplifié',
            besoin: 'Enregistrer rapidement un client de passage sans tiers payant, avec un minimum d’informations.',
            fonctionnement:
              'Une fiche allégée ("uninsured") ne demande que les informations essentielles, sans les champs liés à un tiers payant.',
            etapes: ['Ouvrir la création rapide client', 'Renseigner les informations minimales', 'Enregistrer'],
            resultatAttendu: 'Le client est créé et sélectionnable en vente, sans tiers payant associé.',
          },
          {
            id: 'CLI-03',
            titre: 'Modifier une fiche client',
            besoin: 'Corriger ou actualiser les coordonnées ou le tiers payant d’un client existant.',
            fonctionnement:
              'La modification s’applique pour les ventes futures ; l’historique des ventes déjà réalisées n’est pas recalculé.',
            etapes: ['Ouvrir la fiche client', 'Modifier les champs concernés', 'Enregistrer'],
            resultatAttendu: 'La fiche reflète la modification, sans altérer l’historique des ventes passées.',
          },
          {
            id: 'CLI-04',
            titre: 'Supprimer une fiche client',
            besoin: 'Retirer un client créé par erreur ou en doublon.',
            fonctionnement: 'La suppression est bloquée si le client est déjà référencé par des ventes, avoirs ou différés existants.',
            prerequis: 'Le client n’a aucune vente, avoir ou différé associé.',
            etapes: ['Ouvrir la fiche client', 'Lancer la suppression'],
            resultatAttendu: 'Le client est supprimé s’il n’a aucun historique associé ; sinon la suppression est refusée.',
          },
          {
            id: 'CLI-05',
            titre: 'Rechercher un client',
            besoin: 'Retrouver rapidement un client au comptoir ou dans le back-office.',
            fonctionnement: 'La recherche filtre les clients par nom ou identifiant.',
            etapes: ['Ouvrir la recherche client', 'Saisir un critère'],
            resultatAttendu: 'Les résultats correspondent exactement au critère saisi.',
          },
          {
            id: 'CLI-06',
            titre: 'Importer des clients en masse (JSON)',
            besoin: 'Créer un grand nombre de clients sans saisie manuelle un par un (migration, reprise de données).',
            fonctionnement: 'Le fichier JSON importé est analysé et chaque client valide est créé ; les entrées invalides sont signalées.',
            etapes: ['Préparer le fichier JSON', 'Lancer l’import', 'Consulter le résultat'],
            resultatAttendu: 'Les clients valides sont créés ; les entrées invalides sont signalées sans bloquer le reste de l’import.',
            // Masqué : l'import existe côté composant — `openJsonImport()` et son service —
            // mais AUCUN bouton ne l'appelle dans le gabarit de la liste des clients. La
            // fonction est donc inatteignable : rien à parcourir tant qu'un point d'entrée
            // n'est pas rétabli.
            hidden: true,
          },
        ],
      },
      {
        nom: 'Panneau détail client — historique et avoirs',
        accesCode: 'customer',
        accesSuffixe: 'client sélectionné ▸ panneau de détail',
        description: "customer-detail : onglet historique d'achats + onglet avoirs.",
        scenarios: [
          {
            id: 'CLI-07',
            titre: "Consulter l'historique d'achats d'un client",
            besoin:
              'Retrouver ce qu’un client a déjà acheté (suivi thérapeutique, réclamation, ré-achat) sans rechercher dans le journal général des ventes.',
            fonctionnement: 'L’historique liste toutes les ventes rattachées au client, triées du plus récent au plus ancien.',
            etapes: ['Ouvrir la fiche client', 'Consulter l’onglet historique d’achats'],
            resultatAttendu: 'L’historique affiché liste exactement les ventes réellement rattachées au client.',
          },
          {
            id: 'CLI-08',
            titre: 'Consulter le détail d’une vente depuis l’historique client',
            besoin: 'Vérifier précisément ce qui a été vendu lors d’une visite passée (réclamation, suivi).',
            fonctionnement:
              'La sélection d’une vente dans l’historique affiche le détail exact de ses lignes, tel qu’enregistré à la vente d’origine.',
            etapes: ['Ouvrir l’historique du client', 'Sélectionner une vente'],
            resultatAttendu: 'Le détail affiché correspond exactement aux lignes réellement vendues.',
          },
          {
            id: 'CLI-09',
            titre: "Consulter les avoirs ouverts d'un client",
            besoin: 'Savoir combien de crédit un client a encore à consommer (issu de retours) avant sa prochaine visite.',
            fonctionnement:
              'Seuls les avoirs au statut "ouvert" et non expirés sont comptabilisés dans le solde total présenté ; les avoirs soldés ou expirés n’y figurent plus mais restent consultables dans l’historique.',
            etapes: ['Ouvrir la fiche client', 'Consulter l’onglet des avoirs'],
            resultatAttendu: 'Seuls les avoirs ouverts et non expirés sont comptés dans le solde total affiché.',
          },
          {
            id: 'CLI-10',
            titre: 'Imprimer un avoir client',
            besoin: 'Remettre un justificatif papier au client pour son avoir.',
            fonctionnement: 'Le PDF généré reprend fidèlement le montant, le motif et la date d’expiration de l’avoir.',
            etapes: ['Ouvrir l’avoir dans la fiche client', 'Lancer l’impression'],
            resultatAttendu: 'Le PDF imprimé est fidèle aux informations de l’avoir.',
          },
        ],
      },
      {
        nom: 'Comptes différés — consultation',
        accesCode: 'differes.differes',
        description: 'Onglet "Différés".',
        scenarios: [
          {
            id: 'CLI-11',
            titre: 'Consulter la liste des clients ayant un compte différé',
            besoin: 'Avoir une vue d’ensemble de tous les clients ayant des ventes à crédit en cours, avant de prioriser les relances.',
            fonctionnement: 'La liste ne retient que les clients ayant au moins une vente en compte différé, avec leur solde respectif.',
            etapes: ['Ouvrir l’onglet "Différés"', 'Consulter la liste des clients'],
            resultatAttendu: 'Seuls les clients ayant un solde différé réel apparaissent dans la liste.',
          },
          {
            id: 'CLI-12',
            titre: "Consulter le solde différé d'un client",
            besoin:
              'Savoir combien un client doit encore à la pharmacie sur ses ventes à crédit, avant de lui accorder une nouvelle vente différée.',
            fonctionnement: 'Le solde différé est calculé comme la somme des ventes en compte différé non encore réglées par ce client.',
            etapes: ['Ouvrir l’onglet "Différés"', 'Sélectionner un client'],
            resultatAttendu: 'Le solde affiché correspond exactement aux ventes différées non réglées de ce client.',
          },
          {
            id: 'CLI-13',
            titre: 'Cibler les comptes différés en cours ou soldés',
            besoin: 'Concentrer les relances sur les créances encore ouvertes tout en conservant l’accès aux comptes déjà apurés.',
            fonctionnement:
              'La liste se filtre par état "En cours" ou "Soldé", par client et par période ; le panneau détail ventile ensuite chaque vente entre montant initial, montant payé et restant dû.',
            etapes: [
              'Ouvrir les différés',
              'Choisir "En cours" ou "Soldé"',
              'Affiner éventuellement par client et période',
              'Ouvrir un compte pour consulter ses ventes',
            ],
            resultatAttendu:
              'La liste et le détail correspondent au périmètre de créances demandé, avec une ventilation fidèle du payé et du restant.',
          },
          {
            id: 'CLI-14',
            titre: 'Consulter le résumé  des comptes différés',
            besoin: 'Obtenir en un coup d’œil le montant total dû par l’ensemble des clients à crédit, ou pour un client sur une période.',
            fonctionnement: 'Le résumé agrège les montants dus, réglés et en attente, globalement ou pour un client et une période donnés.',
            etapes: ['Ouvrir le résumé des différés', 'Sélectionner un client et/ou une période si besoin'],
            resultatAttendu:
              'Les montants agrégés correspondent exactement aux ventes différées réellement en base sur le périmètre choisi.',
          },
        ],
      },
      {
        nom: 'Comptes différés — règlements',
        accesCode: 'differes.historique',
        description: 'Onglet "Historique des règlements différés".',
        scenarios: [
          {
            id: 'CLI-15',
            titre: 'Enregistrer un règlement sur un compte différé',
            besoin: 'Constater qu’un client a réglé (en totalité ou en partie) ses achats à crédit, pour mettre à jour son solde.',
            fonctionnement:
              'Le formulaire propose le solde total par défaut, accepte un règlement partiel et exige un mode de paiement. Le montant doit rester compris entre 5 et 10 000 000. Après validation, le compte et son historique sont rechargés ; lorsqu’il est entièrement soldé, le client quitte naturellement la vue des créances en cours.',
            etapes: ['Sélectionner le client à régler', 'Choisir le mode, la date et le montant du versement', 'Valider'],
            resultatAttendu:
              'Le solde différé diminue du montant réglé, le règlement apparaît dans l’historique et un compte soldé ne reste plus présenté comme une créance ouverte.',
          },
          {
            id: 'CLI-16',
            titre: 'Imprimer le reçu d’un règlement différé',
            besoin: 'Remettre un justificatif de paiement au client après un règlement sur son compte différé.',
            fonctionnement:
              'Le reçu (imprimante classique ou ticket ESC/POS pour le mode desktop) reprend fidèlement le montant réglé et le solde restant.',
            prerequis: 'Un règlement différé vient d’être enregistré.',
            etapes: ['Depuis le règlement enregistré, lancer l’impression du reçu'],
            resultatAttendu: 'Le reçu imprimé est fidèle au règlement enregistré.',
          },
          {
            id: 'CLI-17',
            titre: "Consulter l'historique des règlements différés d'un client",
            besoin: 'Vérifier tous les paiements déjà effectués par un client sur son compte différé.',
            fonctionnement:
              'L’historique est filtrable par client et période, agrège le total encaissé et le solde restant par client, puis déplie chaque versement avec son mode, le montant attendu, le montant versé, la date et l’opérateur. Chaque reçu peut être réimprimé.',
            etapes: [
              'Ouvrir "Historique règlements"',
              'Filtrer par client et période',
              'Déplier un client pour consulter ses versements',
              'Réimprimer un reçu si nécessaire',
            ],
            resultatAttendu:
              'Les encaissements et leur détail correspondent aux règlements enregistrés, avec un justificatif réimprimable pour chaque versement.',
          },
          {
            id: 'CLI-18',
            titre: 'Exporter les différés et leur historique en PDF',
            besoin: 'Transmettre à la comptabilité ou à la direction un état des créances clients à crédit.',
            fonctionnement:
              'Un export PDF est disponible depuis la liste des différés et depuis l’historique des règlements ; il reprend la période, le client et l’état sélectionnés dans l’écran concerné.',
            etapes: ['Filtrer la liste des différés ou l’historique des règlements', 'Lancer l’export PDF'],
            resultatAttendu: 'Le PDF généré correspond au périmètre de créances ou d’encaissements sélectionné.',
          },
          {
            id: 'CLI-19',
            titre: 'Sécuriser un règlement par chèque ou virement',
            besoin: 'Conserver les informations bancaires indispensables au suivi d’un paiement non encaissé en espèces.',
            fonctionnement:
              'Le choix du chèque ou du virement affiche les informations bancaires. Le nom de la banque est obligatoire dans les deux cas et le code ou numéro est en plus exigé pour un chèque, avant que le règlement puisse être validé.',
            etapes: [
              'Ouvrir l’onglet "Régler" du compte client',
              'Choisir chèque ou virement',
              'Renseigner les informations bancaires demandées',
              'Valider',
            ],
            resultatAttendu: 'Le règlement n’est accepté qu’avec les informations obligatoires correspondant au mode choisi.',
          },
          {
            id: 'CLI-20',
            titre: 'Calculer immédiatement la monnaie à rendre sur un règlement en espèces',
            besoin: 'Éviter une erreur de caisse lorsqu’un client remet un montant supérieur au solde de son compte différé.',
            fonctionnement:
              'Lorsque le montant saisi dépasse le restant dû, la différence est calculée en temps réel et affichée clairement comme monnaie à rendre avant la validation.',
            prerequis: 'Le règlement est effectué en espèces avec un montant remis supérieur au solde.',
            etapes: [
              'Ouvrir le règlement du compte différé',
              'Saisir le montant remis par le client',
              'Vérifier la monnaie affichée avant de valider',
            ],
            resultatAttendu: 'La monnaie à rendre correspond exactement à la différence entre le montant saisi et le solde dû.',
          },
          {
            id: 'CLI-21',
            titre: 'Consulter l’historique des règlements différés',
            besoin:
              'Retrouver qui a réglé, quand et combien, pour justifier un encaissement auprès de la caisse ou répondre à un client qui conteste son solde.',
            fonctionnement:
              'L’onglet « Historique règlements » regroupe les versements par client sur la période choisie : total encaissé, solde restant et nombre de règlements. Chaque ligne se déplie sur le détail des versements, avec leur date et leur mode de paiement.',
            etapes: [
              'Ouvrir l’onglet « Historique règlements »',
              'Choisir la période, et un client si besoin',
              'Déplier une ligne pour consulter le détail de ses versements',
            ],
            resultatAttendu:
              'Les règlements listés correspondent aux versements enregistrés sur la période, et le total encaissé de chaque client égale la somme de ses versements.',
          },
        ],
      },
    ],
  },
  {
    id: 'CPT',
    nom: 'Comptabilité & Finances',
    icone: 'fa-solid fa-wallet',
    description:
      'Une lecture financière directement exploitable : PharmaSmart rapproche chiffre d’affaires, créances, dettes, TVA, caisse et achats, puis produit les états et exports nécessaires au pilotage de l’officine et aux échanges avec l’expert-comptable.',
    fonctionnalites: [
      {
        nom: 'Tableau de bord financier',
        accesCode: 'comptabilite',
        scenarios: [
          {
            id: 'CPT-01',
            titre: 'Consulter les indicateurs consolidés du tableau de bord financier',
            besoin:
              'Donner à la direction une vision synthétique de la santé financière sans consulter chaque module (ventes, règlements, comptes fournisseurs) séparément.',
            fonctionnement:
              'Le tableau de bord réunit le tableau de bord du chiffre d’affaires, le total des dettes fournisseurs avec le nombre d’échéances dépassées, et les créances tiers payant en attente avec le nombre de factures impayées depuis plus de 30 jours. Les cartes sont actionnables : elles ouvrent directement les comptes fournisseurs ou la facturation.',
            etapes: [
              'Ouvrir l’onglet "Dashboard Financier"',
              'Analyser le CA, les dettes, les échéances dépassées et les créances tiers payant',
              'Cliquer sur une carte d’exposition pour ouvrir son écran de traitement',
            ],
            resultatAttendu:
              'Les montants et compteurs correspondent aux données financières réelles, et chaque carte actionnable conduit au bon portefeuille de dettes ou de créances.',
            // Masqué : l'écran existe (`app-finances-dashboard`, `app-export-comptable`) mais
            // aucune navigation ne le rend. La migration V1.6.1 a dissous le module Finances
            // — comptes fournisseurs et remises RFA sont partis dans « facturation », où ils
            // fonctionnent ; déclaration TVA et export comptable dans « mvt-caisse », dont le
            // gabarit affiche ses propres onglets en dur et ne les rend jamais. Le gabarit
            // `finances-layout`, qui saurait les afficher, interroge des codes de navigation
            // `finances.*` qu'aucune migration ne crée. Réorganisation laissée à mi-chemin :
            // décider où ces deux écrans doivent vivre relève du produit.
            hidden: true,
          },
        ],
      },
      {
        nom: 'Déclaration TVA',
        accesCode: 'comptabilite.taxe-report',
        scenarios: [
          {
            id: 'CPT-02',
            titre: 'Éditer le rapport de TVA collectée sur une période',
            besoin:
              'Disposer des bases HT et de la TVA collectée, taux par taux, pour préparer la déclaration fiscale périodique sans recalcul manuel.',
            fonctionnement:
              'Le rapport ventile les ventes de la période par taux de TVA : base HT, TVA collectée et total TTC, avec une ligne de total. Le périmètre peut être limité à un type de vente, et le regroupement se fait au jour ou au mois. La TVA déductible sur les achats n’est pas couverte par cet écran : elle se lit dans les factures fournisseurs.',
            etapes: [
              'Ouvrir l’onglet "Rapport TVA"',
              'Sélectionner la période et, si nécessaire, le type de vente',
              'Lancer le calcul',
              'Contrôler le détail par taux et la ligne de total',
            ],
            resultatAttendu:
              'Chaque taux présent sur la période porte sa base HT, sa TVA et son TTC, et la ligne de total est la somme exacte des lignes affichées.',
          },
          {
            id: 'CPT-03',
            titre: 'Exporter la déclaration de TVA en PDF',
            besoin: 'Produire un document imprimable/archivable pour la déclaration fiscale.',
            fonctionnement: 'Le PDF reprend fidèlement les lignes de TVA collectée/déductible par taux telles que calculées à l’écran.',
            etapes: ['Générer la déclaration', 'Lancer l’export PDF'],
            resultatAttendu: 'Le PDF exporté est fidèle aux montants affichés à l’écran.',
          },
        ],
      },
      {
        nom: 'Export comptable',
        accesCode: 'comptabilite',
        description: 'Un dossier à la carte pour l’expert-comptable, généré sans retraitement manuel des données de gestion.',
        scenarios: [
          {
            id: 'CPT-04',
            titre: 'Générer un export à la carte pour l’expert-comptable',
            besoin: 'Transmettre les données de gestion à un cabinet comptable ou à un logiciel externe, dans un format exploitable.',
            fonctionnement:
              'Pour la période choisie, l’utilisateur compose le dossier en incluant ou non les ventes par famille avec CA et TVA, les achats par fournisseur, les mouvements de caisse, les créances et règlements tiers payant, les différés clients et la TVA collectée, déductible et nette. Le résultat est disponible en Excel, en CSV SYSCOHADA ou en PDF récapitulatif ; aucun export ne peut être lancé si toutes les rubriques sont décochées.',
            etapes: [
              'Ouvrir "Export comptable"',
              'Choisir la période',
              'Cocher les rubriques à transmettre',
              'Sélectionner Excel, CSV SYSCOHADA ou PDF récapitulatif',
            ],
            resultatAttendu:
              'Le fichier téléchargé respecte la période, le format et les seules rubriques sélectionnées ; l’action reste désactivée lorsqu’aucun contenu n’est choisi.',
            // Masqué : l'écran existe (`app-finances-dashboard`, `app-export-comptable`) mais
            // aucune navigation ne le rend. La migration V1.6.1 a dissous le module Finances
            // — comptes fournisseurs et remises RFA sont partis dans « facturation », où ils
            // fonctionnent ; déclaration TVA et export comptable dans « mvt-caisse », dont le
            // gabarit affiche ses propres onglets en dur et ne les rend jamais. Le gabarit
            // `finances-layout`, qui saurait les afficher, interroge des codes de navigation
            // `finances.*` qu'aucune migration ne crée. Réorganisation laissée à mi-chemin :
            // décider où ces deux écrans doivent vivre relève du produit.
            hidden: true,
          },
        ],
      },
      {
        nom: 'Balance des mouvements de caisse',
        accesCode: 'comptabilite.balance',
        scenarios: [
          {
            id: 'CPT-05',
            titre: 'Consulter la balance des mouvements de caisse sur une période',
            besoin:
              'Vérifier la cohérence globale des entrées/sorties de caisse hors ventes, sur une période donnée (contrôle de gestion).',
            fonctionnement:
              'La balance additionne tous les mouvements de caisse (entrées et sorties, tous types confondus) enregistrés sur la période pour produire un solde de contrôle.',
            etapes: ['Ouvrir l’onglet "Balance"', 'Sélectionner une période'],
            resultatAttendu:
              'Le solde de balance correspond à la somme des mouvements de caisse (entrées/sorties) réellement enregistrés sur la période.',
          },
        ],
      },
      {
        nom: 'Tableau du pharmacien',
        accesCode: 'comptabilite.tableau-pharmacien',
        description: 'Indicateur réglementaire officinal.',
        scenarios: [
          {
            id: 'CPT-06',
            titre: 'Consulter le tableau du pharmacien (comptant, crédit, remises, montant net, avoirs)',
            besoin:
              'Répondre à une obligation réglementaire propre à l’exercice officinal, sans reconstituer manuellement le tableau à partir des ventes.',
            fonctionnement:
              'Le tableau ventile pour chaque jour ou mois : les ventes au comptant, les ventes à crédit, les remises accordées, le montant net, le nombre de clients servis, les avoirs émis et les achats nets, en respectant le format réglementaire.',
            etapes: ['Ouvrir l’onglet "Tableau pharmacien"', 'Sélectionner la période', 'Choisir le regroupement journalier ou mensuel'],
            resultatAttendu:
              'Chaque colonne (comptant, crédit, remise, montant net, nb clients, avoirs, achats nets) correspond aux données réelles de vente/achat de la période.',
          },
          {
            id: 'CPT-07',
            titre: 'Consulter les ratios Vente/Achat et Achat/Vente',
            besoin:
              'Évaluer la marge globale de l’officine (rapport entre ce qui est vendu et ce qui est acheté) directement depuis le tableau réglementaire.',
            fonctionnement:
              'Le ratio Vente/Achat est le montant net des ventes divisé par les achats nets de la même période ; le ratio Achat/Vente en est l’inverse — les deux sont calculés à partir des mêmes montants nets affichés sur la ligne.',
            etapes: ['Ouvrir le tableau du pharmacien', 'Consulter les colonnes "Ratio V/A" et "Ratio A/V"'],
            resultatAttendu:
              'Les deux ratios affichés sont cohérents entre eux (inverses l’un de l’autre) et avec les montants nets de vente/achat de la ligne.',
          },
          {
            id: 'CPT-08',
            titre: 'Exporter le tableau du pharmacien en Excel',
            besoin: 'Archiver ou transmettre le tableau réglementaire pour contrôle ou obligation légale.',
            fonctionnement:
              'L’export Excel reprend fidèlement toutes les colonnes (dont les ratios) telles qu’affichées à l’écran pour la période et le regroupement choisis.',
            etapes: ['Ouvrir le tableau du pharmacien', 'Lancer l’export Excel'],
            resultatAttendu: 'Le fichier Excel exporté contient exactement les mêmes lignes et colonnes que l’écran.',
          },
        ],
      },
      {
        nom: 'Récapitulatif de caisse consolidé',
        accesCode: 'comptabilite.recapitulatif-caisse',
        description: 'Consolidation multi-caisses.',
        scenarios: [
          {
            id: 'CPT-09',
            titre: 'Consulter le récapitulatif de caisse consolidé sur plusieurs postes de vente',
            besoin:
              'Obtenir une synthèse multi-caisses de l’activité de caisse sur une période, sans additionner manuellement chaque ticket Z.',
            fonctionnement:
              'Le récapitulatif consolide automatiquement tous les ticket Z des caisses concernées émis sur la période sélectionnée, par mode de paiement.',
            etapes: ['Ouvrir l’onglet "Récapitulatif caisse"', 'Sélectionner une période multi-caisses'],
            resultatAttendu:
              'Le récapitulatif consolide correctement les ticket Z de toutes les caisses de la période, sans en omettre ni en compter deux fois.',
          },
          {
            id: 'CPT-15',
            titre: 'Envoyer le récapitulatif de caisse par email',
            besoin:
              'Transmettre le récapitulatif de caisse à distance (comptable, siège) sans passer par une impression ou un export manuel.',
            fonctionnement:
              'L’envoi utilise l’adresse email configurée sur la fiche de l’officine ; si aucune adresse valide n’est renseignée, l’envoi est bloqué avec un message invitant à la compléter.',
            prerequis: 'Une adresse email valide est renseignée sur la fiche de l’officine.',
            etapes: ['Ouvrir le récapitulatif de caisse sur la période souhaitée', 'Choisir "Mail"'],
            resultatAttendu:
              'Le récapitulatif est envoyé par email à l’adresse de l’officine, avec confirmation à l’écran ; sans adresse valide, l’envoi est refusé avec un message explicite.',
          },
        ],
      },
      {
        nom: 'Rapport d’activité consolidé',
        accesCode: 'comptabilite.raport-activite',
        description: 'Chiffre d’affaires, recettes, achats, mouvements de caisse, tiers payant.',
        scenarios: [
          {
            id: 'CPT-10',
            titre: 'Consulter le chiffre d’affaires et les recettes du rapport d’activité',
            besoin: 'Obtenir un chiffre d’affaires de référence pour une période, avec le détail des recettes qui le composent.',
            fonctionnement:
              'Le chiffre d’affaires et la liste des recettes sont calculés à partir des mêmes ventes que le journal des ventes, sur la période sélectionnée.',
            etapes: ['Ouvrir le rapport d’activité', 'Sélectionner une période', 'Consulter le chiffre d’affaires et les recettes'],
            resultatAttendu: 'Le chiffre d’affaires et les recettes affichés correspondent aux ventes réelles de la période.',
          },
          {
            id: 'CPT-11',
            titre: 'Consulter les achats par groupe de fournisseurs',
            besoin: 'Voir la répartition des achats de la période par fournisseur, sans ouvrir chaque compte fournisseur individuellement.',
            fonctionnement: 'Les achats de la période sont regroupés par fournisseur pour produire un montant total par groupe.',
            etapes: ['Ouvrir le rapport d’activité', 'Consulter les achats groupés par fournisseur'],
            resultatAttendu: 'Le montant par fournisseur correspond aux commandes réellement réceptionnées sur la période.',
          },
          {
            id: 'CPT-12',
            titre: 'Consulter les mouvements de caisse du rapport d’activité',
            besoin: 'Vérifier les mouvements de caisse hors vente sur la période, dans le même rapport que le reste de l’activité.',
            fonctionnement: 'La liste reprend tous les mouvements de caisse (entrées/sorties) enregistrés sur la période sélectionnée.',
            etapes: ['Ouvrir le rapport d’activité', 'Consulter les mouvements de caisse'],
            resultatAttendu: 'Les mouvements affichés correspondent à ceux réellement enregistrés sur la période.',
          },
          {
            id: 'CPT-13',
            titre: 'Consulter les achats et règlements liés aux tiers payants',
            besoin: 'Suivre dans un même rapport les créances tiers payant et les règlements reçus, sur la période.',
            fonctionnement:
              'Deux listes distinctes recensent respectivement les ventes prises en charge par un tiers payant et les règlements tiers payant reçus sur la période, chacune filtrable par recherche.',
            etapes: [
              'Ouvrir le rapport d’activité',
              'Consulter les onglets achats tiers payant et règlements tiers payant',
              'Filtrer par recherche si besoin',
            ],
            resultatAttendu: 'Les deux listes correspondent exactement aux ventes et règlements tiers payant réels de la période.',
          },
          {
            id: 'CPT-14',
            titre: 'Exporter le rapport d’activité en PDF',
            besoin:
              'Transmettre une synthèse complète de l’activité (CA, achats, caisse, tiers payant) à la direction ou à la comptabilité.',
            fonctionnement:
              'Le PDF consolide toutes les sections du rapport d’activité (chiffre d’affaires, achats, mouvements de caisse, tiers payant) pour la période sélectionnée.',
            etapes: ['Ouvrir le rapport d’activité', 'Lancer l’export PDF'],
            resultatAttendu: 'Le PDF exporté reprend fidèlement toutes les sections du rapport pour la période choisie.',
          },
        ],
      },
    ],
  },
  {
    id: 'RPT',
    nom: 'Rapports & Analytique',
    icone: 'fa-solid fa-chart-bar',
    description:
      'Une véritable tour de contrôle de l’officine : PharmaSmart transforme ventes, stocks, clients, fournisseurs et créances en indicateurs visuels, comparaisons et analyses actionnables pour protéger la marge, réduire l’immobilisation et anticiper les décisions.',
    fonctionnalites: [
      {
        nom: 'Rapports ventes & clients',
        accesCode: 'rapport-ventes',
        scenarios: [
          {
            id: 'RPT-01',
            titre: 'Tableau de bord du chiffre d’affaires',
            besoin:
              'Suivre l’évolution du chiffre d’affaires dans le temps en un coup d’œil, avec ses principaux angles de lecture (mode de paiement, familles de produits).',
            fonctionnement:
              'Le CA est agrégé par période (raccourcis Aujourd’hui / 7 jours / 30 jours / Cette année, ou période personnalisée) à partir des ventes clôturées, avec une courbe de tendance. Le tableau de bord affiche aussi la répartition du CA par mode de paiement (camembert), la répartition du CA et de la marge brute par famille de produits (top 10, en barres), et l’évolution du panier moyen sur 12 mois glissants — ce dernier indicateur reste indépendant du filtre de période choisi ailleurs sur l’écran. Un bouton "Rafraîchir" relance le recalcul des données agrégées côté serveur.',
            etapes: [
              'Ouvrir le rapport',
              'Sélectionner une période (raccourci ou personnalisée)',
              'Consulter les répartitions par mode de paiement et par famille',
            ],
            resultatAttendu:
              'Le CA, les répartitions par mode de paiement/famille et le panier moyen glissant affichés correspondent exactement aux ventes clôturées réelles.',
          },
          {
            id: 'RPT-37',
            titre: 'Exporter le tableau de bord du chiffre d’affaires',
            besoin: 'Transmettre ou archiver le tableau de bord CA sous forme de document ou de fichier de données.',
            fonctionnement:
              'Trois exports distincts sont proposés : un PDF du tableau de bord dans son ensemble, et un Excel ou un CSV du résumé quotidien du CA.',
            etapes: ['Ouvrir le tableau de bord CA', 'Choisir l’export PDF, Excel ou CSV'],
            resultatAttendu:
              'Le fichier généré correspond au tableau de bord (PDF) ou au résumé quotidien (Excel/CSV) tel qu’affiché à l’écran.',
          },
          {
            id: 'RPT-02',
            titre: 'Synthèse des ventes',
            besoin:
              'Obtenir, jour par jour, les indicateurs de synthèse d’une période (CA, nombre de tickets, panier moyen) sans dépouiller le journal, et pouvoir isoler un type de vente précis.',
            fonctionnement:
              'Les indicateurs sont recalculés, pour chaque jour de la période, à partir des mêmes ventes clôturées que le journal des ventes. Un filtre par type de vente (Tous / Vente ordonnancée / Vente au comptant / Ventes dépôt) restreint le calcul à ce seul type.',
            etapes: ['Ouvrir le rapport', 'Sélectionner une période', 'Filtrer éventuellement par type de vente'],
            resultatAttendu:
              'CA, nombre de tickets et panier moyen affichés pour chaque jour correspondent au détail du journal des ventes de ce jour, pour le type de vente sélectionné.',
          },
          {
            id: 'RPT-03',
            titre: 'Ventes par vendeur',
            besoin: 'Comparer la performance commerciale entre vendeurs/caissiers.',
            fonctionnement: 'Le CA et le nombre de ventes sont ventilés par utilisateur ayant réalisé l’encaissement.',
            etapes: ['Ouvrir le rapport', 'Sélectionner une période'],
            resultatAttendu:
              'Le total par vendeur correspond à la somme de ses ventes réelles sur la période, et la somme de tous les vendeurs égale le CA total.',
          },
          {
            id: 'RPT-04',
            titre: 'Prévision des ventes',
            besoin:
              'Anticiper le chiffre d’affaires ou les volumes de vente à venir pour mieux planifier achats et effectifs, en choisissant une méthode de calcul adaptée au comportement de vente du produit ou de la période.',
            fonctionnement:
              'Trois méthodes de prévision sont sélectionnables (régression linéaire, moyenne mobile, modèle saisonnier), sur un horizon configurable (3, 6 ou 12 mois). Le graphique affiche, en plus de la courbe prévue, un intervalle de confiance à 95% (bornes haute et basse) ; un tiroir d’aide explique la méthodologie de chaque méthode.',
            etapes: [
              'Ouvrir le rapport',
              'Choisir la méthode de prévision et l’horizon souhaités',
              'Consulter la prévision et son intervalle de confiance',
            ],
            resultatAttendu:
              'La prévision et son intervalle de confiance affichés sont cohérents avec la méthode choisie et la tendance observée sur l’historique de vente.',
          },
          {
            id: 'RPT-05',
            titre: 'Saisonnalité des ventes',
            besoin:
              'Identifier les périodes de l’année (mois, jours de semaine) où l’activité est structurellement plus forte ou plus faible.',
            fonctionnement:
              'Les ventes historiques sont agrégées par sous-période récurrente (mois de l’année, jour de la semaine) pour dégager un profil de saisonnalité.',
            etapes: ['Ouvrir le rapport', 'Consulter le profil de saisonnalité'],
            resultatAttendu: 'Le profil affiché reflète des pics/creux réellement observables dans l’historique des ventes.',
          },
          {
            id: 'RPT-06',
            titre: 'Meilleures ventes',
            besoin:
              'Savoir quels produits génèrent le plus de chiffre d’affaires ou de volume, pour prioriser leur disponibilité, et repérer les produits qui montent ou descendent dans le classement.',
            fonctionnement:
              'Deux classements sont calculés en parallèle (par CA et par quantité vendue), sur un Top N configurable (10/20/50/100). Chaque produit affiche son évolution de rang par rapport au mois précédent (flèche de progression/régression, ou repère "nouveau" s’il n’apparaissait pas dans le classement précédent).',
            etapes: [
              'Ouvrir le rapport',
              'Sélectionner une période et la taille du classement (Top 10/20/50/100)',
              'Consulter le classement par CA ou par quantité et son évolution vs le mois précédent',
            ],
            resultatAttendu:
              'Le classement, les quantités/CA et l’évolution de rang affichés correspondent aux ventes réellement enregistrées sur la période et le mois précédent.',
          },
          {
            id: 'RPT-08',
            titre: 'Segmentation clients',
            besoin: 'Regrouper les clients selon leur comportement d’achat (fréquence, montant) pour cibler des actions commerciales.',
            fonctionnement:
              'Les clients sont répartis en segments selon des critères de fréquence et de montant d’achat calculés sur leur historique.',
            etapes: ['Ouvrir le rapport', 'Consulter la répartition par segment'],
            resultatAttendu: 'Chaque client apparaît dans le segment cohérent avec son historique d’achat réel.',
            // Masqué : doublon de RPT-32. Les deux scénarios décrivent le même écran —
            // « Segmentation Clients » du pôle Partenaires —, RPT-32 en donnant la lecture
            // complète (segments RFM, récence, fréquence, montant). Illustrer deux fois le
            // même écran alourdirait le manuel sans rien y ajouter.
            hidden: true,
          },
          {
            id: 'RPT-09',
            titre: 'Fidélisation clients',
            besoin: 'Mesurer la part de clients qui reviennent d’une période à l’autre, pour évaluer la fidélisation.',
            fonctionnement:
              'Le taux de rétention compare les clients actifs sur une période aux clients qui étaient déjà actifs sur la période précédente.',
            etapes: ['Ouvrir le rapport', 'Comparer deux périodes successives'],
            resultatAttendu: 'Le taux de rétention affiché correspond au recoupement réel des clients actifs entre les deux périodes.',
          },
          {
            id: 'RPT-10',
            titre: 'Analyse du panier',
            besoin:
              'Identifier les produits fréquemment achetés ensemble, pour optimiser l’implantation ou les ventes croisées, en ne retenant que les associations statistiquement significatives.',
            fonctionnement:
              'Les lignes de vente sont analysées par ticket, sur une fenêtre par défaut de 6 mois, pour détecter des règles d’association mesurées par trois métriques : le support (fréquence de la combinaison), la confiance (probabilité d’acheter B sachant A) et le lift (force de l’association par rapport au hasard). Les seuils minimums de support et de confiance sont réglables par l’utilisateur, et le lift comme la confiance sont affichés avec un code de sévérité coloré.',
            etapes: [
              'Ouvrir le rapport',
              'Ajuster les seuils de support et de confiance si besoin',
              'Consulter les associations de produits retenues et leur lift',
            ],
            resultatAttendu:
              'Les associations affichées respectent les seuils de support/confiance choisis et leurs métriques (support, confiance, lift) sont cohérentes avec les tickets de vente réels.',
          },
          {
            id: 'RPT-11',
            titre: 'Substitution par génériques',
            besoin: 'Mesurer la part de substitution des princeps par des génériques, pour le suivi pharmaceutique et économique.',
            fonctionnement:
              'Le taux de substitution compare les ventes de génériques aux ventes totales sur les molécules ayant un équivalent générique.',
            etapes: ['Ouvrir le rapport', 'Sélectionner une période'],
            resultatAttendu:
              'Le taux affiché correspond aux ventes réelles de génériques rapportées aux ventes totales des molécules concernées.',
          },
          {
            id: 'RPT-12',
            titre: 'Analyse comparative de périodes',
            besoin:
              'Comparer directement deux périodes (ex. ce mois vs le mois dernier, ou vs l’an dernier) sans calcul manuel, selon différents angles (global, type de vente, famille, fournisseur).',
            fonctionnement:
              'Les mêmes indicateurs sont calculés sur deux périodes et affichés côte à côte avec leur écart, selon 3 vues sélectionnables : globale — qui porte aussi la comparaison par type de vente —, par famille de produits, ou par fournisseur ; le type de comparaison (mensuel/annuel) et l’année de référence sont configurables. Les tableaux par famille et par fournisseur sont triables sur chaque colonne, dans les deux sens.',
            etapes: [
              'Ouvrir le rapport',
              'Choisir la vue (globale, par famille, par fournisseur)',
              'Sélectionner le type de comparaison et l’année de référence',
              'Trier les tableaux si besoin',
            ],
            resultatAttendu:
              'Les valeurs et l’écart affichés dans chaque vue correspondent exactement aux données réelles des deux périodes comparées.',
          },
          {
            id: 'RPT-38',
            titre: 'Exporter l’analyse comparative de périodes',
            besoin: 'Transmettre ou archiver la comparaison de périodes telle que configurée à l’écran.',
            fonctionnement:
              'L’export PDF reprend la vue active (globale, type de vente, famille ou fournisseur) avec les deux périodes comparées.',
            etapes: ['Configurer la vue et les périodes à comparer', 'Lancer l’export PDF'],
            resultatAttendu: 'Le PDF généré correspond exactement à la vue et aux périodes affichées à l’écran.',
          },
          {
            id: 'RPT-13',
            titre: 'Analyse des avoirs',
            besoin:
              'Suivre le volume et le motif des avoirs clients émis, pour détecter une dérive (produits souvent retournés, avoirs trop fréquents).',
            fonctionnement: 'Les avoirs clients émis sur la période sont agrégés par motif et par produit.',
            etapes: ['Ouvrir le rapport', 'Sélectionner une période'],
            resultatAttendu: 'Le volume d’avoirs affiché correspond aux avoirs réellement émis sur la période.',
            // Masqué : l'écran existe et fonctionne, mais la migration V1.8.1 a désactivé son
            // entrée de navigation (`actif = FALSE`) en même temps que celles des rapports
            // Situation Créances, Différés Clients et Avoirs TP. Aucun autre écran ne
            // l'héberge : il n'est donc atteignable par aucun chemin. Le suivi des créances
            // et des différés se fait aujourd'hui depuis les modules Facturation et Différés,
            // et le vieillissement des créances tiers payant depuis l'onglet « Créances TP ».
            hidden: true,
          },
          {
            id: 'RPT-14',
            titre: 'Analyse des remises',
            besoin: 'Mesurer l’impact financier des remises accordées, pour ajuster la politique commerciale.',
            fonctionnement:
              'Les montants remisés sur les ventes de la période sont agrégés, éventuellement par type de remise (produit/client) ou par produit.',
            etapes: ['Ouvrir le rapport', 'Sélectionner une période'],
            resultatAttendu:
              'Le montant total remisé correspond à la somme des remises réellement appliquées sur les ventes de la période.',
          },
        ],
      },
      {
        nom: 'Rapports stock',
        accesCode: 'rapport-stock',
        description:
          'De l’alerte opérationnelle à la valeur immobilisée, les rapports stock permettent de détecter, comprendre puis traiter les risques de rupture, surstock, faible rotation et perte de marge.',
        scenarios: [
          {
            id: 'RPT-16',
            titre: 'Classement ABC du stock',
            besoin: 'Identifier les produits qui représentent l’essentiel de la valeur ou des ventes, pour prioriser leur suivi.',
            fonctionnement:
              'Les produits sont classés en catégories A/B/C selon leur contribution cumulée à la valeur des ventes ou du stock (les A concentrant l’essentiel de la valeur avec le moins de références).',
            etapes: ['Ouvrir le rapport', 'Consulter la répartition A/B/C'],
            resultatAttendu: 'Le classement A/B/C reflète correctement la contribution réelle de chaque produit à la valeur totale.',
          },
          {
            id: 'RPT-17',
            titre: 'Analyse Pareto',
            besoin:
              'Visualiser la loi des 80/20 appliquée au catalogue (une minorité de produits qui fait l’essentiel du chiffre d’affaires).',
            fonctionnement:
              'Les produits sont triés par contribution décroissante au CA, avec une courbe cumulée permettant de repérer le seuil des 80%.',
            etapes: [
              'Ouvrir "Analyse ABC"',
              'Choisir l’onglet "Par chiffre d’affaires (Pareto)"',
              'Filtrer éventuellement par famille ou classe Pareto',
              'Consulter la courbe cumulée ou les 50 premiers contributeurs',
            ],
            resultatAttendu: 'La courbe cumulée reflète fidèlement la répartition réelle du CA entre les produits.',
          },
          {
            id: 'RPT-18',
            titre: 'Alertes de stock',
            besoin:
              'Repérer en un seul endroit les produits en rupture, sous leur seuil ou proches de la péremption, afin de traiter les urgences avant qu’elles ne coûtent une vente ou une perte.',
            fonctionnement:
              'Trois compteurs séparent les ruptures, les stocks bas et les produits proches de péremption. Un filtre multisélection permet de combiner ces catégories ; le tableau paginé précise le produit, son CIP, la quantité, le seuil minimum et la date de péremption, puis le périmètre filtré peut être exporté en PDF.',
            etapes: [
              'Ouvrir "Alertes de Stock"',
              'Comparer les trois compteurs',
              'Sélectionner un ou plusieurs types d’alerte',
              'Consulter le détail ou exporter le PDF',
            ],
            resultatAttendu: 'Les compteurs, les lignes et le PDF correspondent aux alertes réelles et aux types sélectionnés.',
          },
          {
            id: 'RPT-19',
            titre: 'Récapitulatif des produits vendus et invendus',
            besoin:
              'Identifier, sur une période, ce qui se vend bien (pour ne pas en manquer) et ce qui ne se vend pas du tout (surstock dormant, produit à retirer du référencement).',
            fonctionnement:
              'Deux onglets (Vendus / Invendus) présentent un résumé chiffré puis le détail produit par produit, avec un jeu de filtres avancés riche : période, texte, heure de début/fin, opérateur de caisse, rayon, fournisseur, seuil de stock (comparaison configurable : inférieur/supérieur/égal/≥/≤/seuil mini atteint), rupture de stock, quantité vendue minimale, vente à perte (prix unitaire sous le prix d’achat). La marge (%) de chaque produit est affichée avec une sévérité colorée selon son niveau. Les produits filtrés peuvent directement servir de base à un nouvel inventaire ou à une suggestion de réapprovisionnement.',
            etapes: [
              'Ouvrir le rapport',
              'Choisir l’onglet Vendus ou Invendus',
              'Affiner avec les filtres avancés si besoin',
              'Consulter le résumé et le détail par produit',
            ],
            resultatAttendu:
              'Les produits et montants affichés dans chaque onglet correspondent exactement aux critères de filtre appliqués.',
          },
          {
            id: 'RPT-35',
            titre: 'Créer un inventaire ou une suggestion de réapprovisionnement depuis le récapitulatif',
            besoin:
              'Agir directement sur les produits identifiés (à vérifier en stock, à réapprovisionner) sans ressaisir leur liste ailleurs.',
            fonctionnement:
              'Les produits actuellement filtrés dans le récapitulatif peuvent être envoyés en une action vers la création d’un inventaire, ou vers une suggestion de réapprovisionnement (suggestion de quantité vendue sur l’onglet Vendus).',
            prerequis: 'Le récapitulatif affiche au moins un produit filtré.',
            etapes: ['Filtrer le récapitulatif sur le périmètre voulu', 'Lancer "Créer un inventaire" ou "Créer une suggestion"'],
            resultatAttendu: 'L’inventaire ou la suggestion créé reprend exactement les produits filtrés au moment de l’action.',
          },
          {
            id: 'RPT-20',
            titre: 'Rotation du stock',
            besoin:
              'Identifier les produits qui tournent vite (à réapprovisionner souvent) de ceux qui dorment en stock (risque de péremption/immobilisation).',
            fonctionnement:
              'La rotation est calculée comme le rapport entre les quantités vendues sur une période et le stock moyen détenu sur cette même période.',
            etapes: [
              'Ouvrir "Analyse ABC"',
              'Choisir l’onglet "Par rotation"',
              'Filtrer par catégorie de rotation ou classification ABC',
              'Exporter le PDF si nécessaire',
            ],
            resultatAttendu:
              'La rotation calculée est cohérente avec les ventes réelles et le stock moyen réellement détenu sur la période.',
          },
          {
            id: 'RPT-36',
            titre: 'Analyser la démarque et ses motifs',
            besoin:
              'Quantifier la perte financière due à la démarque (casse, vol, péremption...) et savoir quel motif pèse le plus, pour agir sur la cause dominante.',
            fonctionnement:
              'Sur une période (par défaut depuis le 1ᵉʳ janvier de l’année en cours), la valeur totale de la démarque est agrégée puis répartie par motif, chaque motif affichant sa part en pourcentage de la valeur totale.',
            etapes: ['Ouvrir le rapport', 'Sélectionner une période', 'Consulter la répartition de la démarque par motif'],
            resultatAttendu:
              'La valeur totale et la répartition par motif correspondent aux démarques réellement enregistrées sur la période.',
          },
          {
            id: 'RPT-21',
            titre: 'Valorisation du stock',
            besoin: 'Connaître la valeur financière totale du stock détenu, pour le bilan ou le pilotage de trésorerie immobilisée.',
            fonctionnement:
              'Le rapport consolide la valeur d’achat, la valeur de vente, la marge potentielle et le taux de marge moyen, avec le nombre de produits concernés. Le détail produit expose quantités, prix unitaires et valorisations ; les filtres famille et rayon recalculent simultanément le tableau et les KPI, exportables en PDF.',
            etapes: [
              'Ouvrir "Valorisation du Stock"',
              'Filtrer éventuellement par famille et rayon',
              'Comparer valeurs d’achat, de vente et marge potentielle',
              'Exporter le PDF',
            ],
            resultatAttendu: 'Les KPI, le détail et le PDF correspondent au stock réel et au périmètre famille/rayon sélectionné.',
          },
        ],
      },
      {
        nom: 'Rapports finances & créances',
        accesCode: 'rapport-finance',
        scenarios: [
          {
            id: 'RPT-22',
            titre: 'Rapports financiers généraux',
            besoin: 'Disposer d’une vue générale des indicateurs financiers (CA, marge, encaissements) sur une période.',
            fonctionnement: 'Les indicateurs sont recalculés à partir des ventes, règlements et achats de la période sélectionnée.',
            etapes: ['Ouvrir le rapport', 'Sélectionner une période'],
            resultatAttendu: 'Les indicateurs affichés sont cohérents avec les ventes, règlements et achats réels de la période.',
            hidden: true,
          },
          {
            id: 'RPT-23',
            titre: 'Créances',
            besoin: 'Savoir combien reste dû à la pharmacie, tous types de créances confondus (tiers payant, différés).',
            fonctionnement:
              'Le montant total de créances agrège les factures tiers payant non soldées et les ventes différées non réglées.',
            etapes: ['Ouvrir le rapport', 'Consulter le total des créances'],
            resultatAttendu: 'Le total affiché correspond à la somme des factures et ventes différées réellement non soldées.',
            hidden: true,
          },
          {
            id: 'RPT-24',
            titre: 'Situation des créances',
            besoin: 'Voir la répartition des créances par organisme ou par client, pas seulement un total global.',
            fonctionnement:
              'La situation consolide les encours tiers payant non réglés par groupe, avec le nombre de factures et les montants répartis en tranches 0–30, 31–60, 61–90 et plus de 90 jours. Les KPI isolent le total, la zone de surveillance 31–90 jours et le risque supérieur à 90 jours avec sa part du total ; un PDF restitue cet état.',
            etapes: [
              'Ouvrir "Situation Créances"',
              'Comparer le total, la surveillance et le risque supérieur à 90 jours',
              'Analyser la ventilation par groupe tiers payant',
              'Exporter le PDF',
            ],
            resultatAttendu:
              'Les compteurs, les tranches d’ancienneté, les totaux par groupe et le PDF correspondent aux factures réellement non réglées.',
            // Masqué : l'écran existe et fonctionne, mais la migration V1.8.1 a désactivé son
            // entrée de navigation (`actif = FALSE`) en même temps que celles des rapports
            // Situation Créances, Différés Clients et Avoirs TP. Aucun autre écran ne
            // l'héberge : il n'est donc atteignable par aucun chemin. Le suivi des créances
            // et des différés se fait aujourd'hui depuis les modules Facturation et Différés,
            // et le vieillissement des créances tiers payant depuis l'onglet « Créances TP ».
            hidden: true,
          },
          {
            id: 'RPT-25',
            titre: 'Vieillissement des créances tiers payant',
            besoin: 'Distinguer les créances récentes de celles qui traînent depuis longtemps, pour prioriser les relances.',
            fonctionnement:
              'Les créances non soldées sont réparties par tranche d’ancienneté (ex. 0-30j, 31-60j, 61-90j, +90j) depuis leur date de facturation.',
            etapes: ['Ouvrir le rapport', 'Consulter la répartition par tranche d’ancienneté'],
            resultatAttendu: 'Chaque créance apparaît dans la tranche correspondant réellement à son ancienneté.',
          },
          {
            id: 'RPT-26',
            titre: 'Vieillissement des ventes différées',
            besoin: 'Même logique que le vieillissement des créances tiers payant, mais pour les ventes à crédit aux clients.',
            fonctionnement: 'Les ventes différées non réglées sont réparties par tranche d’ancienneté depuis leur date de vente.',
            etapes: ['Ouvrir le rapport', 'Consulter la répartition par tranche d’ancienneté'],
            resultatAttendu: 'Chaque vente différée apparaît dans la tranche correspondant réellement à son ancienneté.',
            // Masqué : l'écran existe et fonctionne, mais la migration V1.8.1 a désactivé son
            // entrée de navigation (`actif = FALSE`) en même temps que celles des rapports
            // Situation Créances, Différés Clients et Avoirs TP. Aucun autre écran ne
            // l'héberge : il n'est donc atteignable par aucun chemin. Le suivi des créances
            // et des différés se fait aujourd'hui depuis les modules Facturation et Différés,
            // et le vieillissement des créances tiers payant depuis l'onglet « Créances TP ».
            hidden: true,
          },
          {
            id: 'RPT-27',
            titre: 'Taux de recouvrement tiers payant',
            besoin: 'Mesurer l’efficacité du recouvrement auprès des tiers payants (est-ce qu’on est bien payé, et dans les temps).',
            fonctionnement:
              'Le taux de recouvrement rapporte les montants effectivement réglés par les tiers payants aux montants facturés sur la période.',
            etapes: ['Ouvrir le rapport', 'Sélectionner une période'],
            resultatAttendu: 'Le taux affiché correspond exactement aux règlements reçus rapportés aux montants facturés de la période.',
          },
          {
            id: 'RPT-28',
            titre: 'Concentration des payeurs',
            besoin: 'Évaluer le risque de dépendance envers un petit nombre de gros tiers payants.',
            fonctionnement:
              'La part du chiffre d’affaires tiers payant est ventilée par organisme, pour repérer une éventuelle sur-concentration.',
            etapes: ['Ouvrir le rapport', 'Consulter la part de chaque tiers payant dans le CA tiers payant total'],
            resultatAttendu: 'La répartition affichée correspond au CA réellement généré par chaque tiers payant.',
          },
          {
            id: 'RPT-29',
            titre: 'Compte de résultat analytique',
            besoin:
              'Comparer la contribution et la marge des différents segments de vente et familles de produits, sur une année et dans le temps.',
            fonctionnement:
              'La vue instantanée ventile le CA, le coût d’achat, la marge brute, le taux de marge et le nombre de transactions par segment (comptant, assurance, carnet), puis par famille. La vue évolution trace le taux de marge de chaque segment ou famille dans le temps ; l’année est sélectionnable et le tableau famille triable par CA, marge brute ou taux de marge.',
            etapes: [
              'Ouvrir "Marges & Résultat"',
              'Choisir l’année',
              'Basculer entre segments et familles',
              'Trier les familles ou afficher la vue évolution',
            ],
            resultatAttendu:
              'Les totaux et tendances de CA, coût et marge correspondent aux ventes de l’année et à l’angle d’analyse sélectionné.',
          },
          {
            id: 'RPT-30',
            titre: 'Trésorerie et BFR',
            besoin:
              'Évaluer le besoin en fonds de roulement et les délais moyens de rotation du stock, de recouvrement client et de paiement fournisseur.',
            fonctionnement:
              'Le BFR est calculé comme la valeur du stock plus les créances tiers payant, moins les dettes fournisseurs. Trois délais moyens complètent l’analyse : le DIO (délai de rotation du stock, stock/coût des ventes annualisé ×365), le DSO (délai de recouvrement client, créances/CA tiers payant annualisé ×365) et le DPO (délai de paiement fournisseur, dettes/achats annualisés ×365) ; leur combinaison (DIO + DSO − DPO) donne le cycle de conversion de trésorerie.',
            etapes: [
              'Ouvrir le rapport',
              'Consulter le BFR et les délais DIO/DSO/DPO',
              'Consulter l’évolution mensuelle des créances émises et achats reçus',
            ],
            resultatAttendu: 'Le BFR et les délais affichés sont cohérents avec le stock, les créances et les dettes réellement en base.',
          },
          {
            id: 'RPT-31',
            titre: 'Analyse de rentabilité',
            besoin: 'Identifier les produits ou familles les plus rentables, au-delà du seul volume de vente.',
            fonctionnement:
              'Le rapport détaille la marge produit et consolide le CA total, la marge brute globale, le taux moyen ainsi que les volumes de produits à marge insuffisante ou confortable. La recherche, le filtre famille et le raccourci des marges inférieures à 10 % permettent de cibler immédiatement les références qui détruisent la rentabilité.',
            etapes: [
              'Ouvrir "Analyse de Rentabilité"',
              'Rechercher un produit ou filtrer par famille',
              'Afficher les produits à faible marge',
              'Comparer les KPI et le détail paginé',
            ],
            resultatAttendu: 'Les produits ciblés, leurs marges et les KPI agrégés correspondent aux prix d’achat et de vente enregistrés.',
          },
          {
            id: 'RPT-39',
            titre: 'Analyse des avoirs de facturation',
            besoin:
              'Avoir une vue consolidée des avoirs émis sur une période (montants, statuts, taux d’imputation), plutôt que de les consulter facture par facture.',
            fonctionnement:
              'Le rapport agrège les avoirs sur la période choisie : montant total des avoirs actifs (émis + imputés), montant imputé, taux d’imputation, et ventilation par statut (brouillon, émis, imputé, annulé) avec compteur et montant par statut.',
            etapes: ['Ouvrir le rapport', 'Sélectionner une période', 'Consulter les KPI et la ventilation par statut'],
            resultatAttendu:
              'Les montants et compteurs par statut correspondent exactement aux avoirs de facturation réellement émis sur la période.',
            // Masqué : l'écran existe et fonctionne, mais la migration V1.8.1 a désactivé son
            // entrée de navigation (`actif = FALSE`) en même temps que celles des rapports
            // Situation Créances, Différés Clients et Avoirs TP. Aucun autre écran ne
            // l'héberge : il n'est donc atteignable par aucun chemin. Le suivi des créances
            // et des différés se fait aujourd'hui depuis les modules Facturation et Différés,
            // et le vieillissement des créances tiers payant depuis l'onglet « Créances TP ».
            hidden: true,
          },
        ],
      },
      {
        nom: 'Rapports partenaires',
        accesCode: 'rapport-partners',
        scenarios: [
          {
            id: 'RPT-32',
            titre: 'Segmentation clients RFM',
            besoin:
              'Distinguer les clients selon leur valeur réelle (récence, fréquence, montant des achats) pour prioriser les actions commerciales — cibler les meilleurs clients, relancer ceux qui décrochent.',
            fonctionnement:
              'Chaque client reçoit un score RFM (Récence/Fréquence/Montant) qui le classe dans une des 7 catégories (Champion, Fidèle, Gros dépensier, Actif, À risque, Besoin d’attention, Inactif), avec sa dépense annuelle, son panier moyen et le nombre de jours depuis son dernier achat (avec un code couleur d’urgence croissant).',
            etapes: [
              'Ouvrir le rapport de segmentation clients',
              'Filtrer par classification, ou utiliser un raccourci ("Champions" ou "À risque")',
              'Consulter les indicateurs par client',
            ],
            resultatAttendu:
              'La classification, la dépense et la récence affichées pour chaque client correspondent à son historique d’achat réel.',
          },
          {
            id: 'RPT-45',
            titre: 'Exporter la segmentation clients en PDF',
            besoin: 'Transmettre ou archiver la segmentation clients telle que filtrée à l’écran.',
            fonctionnement: 'L’export PDF reprend la liste des clients filtrée (classification), avec leurs indicateurs RFM.',
            etapes: ['Filtrer la segmentation selon le besoin', 'Lancer l’export PDF'],
            resultatAttendu: 'Le PDF généré correspond exactement à la liste filtrée affichée à l’écran.',
          },
          {
            id: 'RPT-33',
            titre: 'Performance fournisseur',
            besoin: 'Identifier les fournisseurs fiables (délais tenus, taux de service) pour orienter les futurs choix d’achat.',
            fonctionnement:
              'Le rapport rapproche les achats sur 30 jours et 12 mois, le nombre de commandes, le délai moyen avec ses bornes mini/maxi, le taux de conformité et un score de performance. Il permet d’isoler le Top 10 par volume, les scores excellents, moyens ou faibles et les problèmes de livraison, puis de rechercher par nom, code ou contact.',
            etapes: [
              'Ouvrir "Performance Fournisseurs"',
              'Choisir un segment de performance ou rechercher un partenaire',
              'Comparer volumes, délais, conformité et score',
            ],
            resultatAttendu: 'Les KPI et le classement correspondent aux commandes et réceptions réelles de chaque fournisseur.',
          },
          {
            id: 'RPT-47',
            titre: 'Comparer l’évolution des fournisseurs à la période précédente',
            besoin: 'Détecter une dégradation ou une amélioration fournisseur que la seule photographie actuelle ne permet pas de voir.',
            fonctionnement:
              'La vue "Évolution N vs N-1" compare, fournisseur par fournisseur, les montants d’achat sous forme de barres et les délais moyens sous forme de courbes entre la période actuelle et la précédente.',
            etapes: [
              'Ouvrir la performance fournisseurs',
              'Choisir "Évolution N vs N-1"',
              'Comparer les montants et les délais des deux périodes',
            ],
            resultatAttendu:
              'Les graphiques mettent en évidence les variations réelles de volume d’achat et de délai moyen entre N et N-1.',
          },
        ],
      },
      {
        nom: 'Export des rapports',
        accesCode: 'rapports',
        accesSuffixe: 'rapport affiché ▸ bouton d’export',
        scenarios: [
          {
            id: 'RPT-34',
            titre: 'Exporter les rapports proposant un format de restitution',
            besoin: 'Partager un rapport avec une personne n’ayant pas accès à l’application, ou l’archiver pour une échéance donnée.',
            fonctionnement:
              'Les formats dépendent du rapport : PDF, Excel ou CSV pour le tableau de bord CA ; PDF pour les comparatifs, alertes, valorisation, rotation, segmentation et situation des créances ; PDF ou Excel pour le récapitulatif des produits vendus et invendus. Les filtres du rapport sont transmis au service d’export lorsqu’ils sont proposés par l’écran.',
            etapes: [
              'Configurer le rapport et ses filtres',
              'Choisir l’un des formats réellement proposé par cet écran',
              'Télécharger ou ouvrir le document généré',
            ],
            resultatAttendu:
              'Le fichier est généré dans un format disponible sur le rapport et restitue le périmètre demandé sans promettre un format absent de l’écran.',
          },
        ],
      },
      {
        nom: 'Menu Exports — éditions et exports de données',
        accesCode: 'exports',
        description:
          'Les éditions et les extractions de données au même endroit : réglées sur place et téléchargées aussitôt, ou enregistrées en modèle et programmées.',
        scenarios: [
          {
            id: 'RPT-49',
            titre: 'Éditer le journal des remises depuis le menu Exports',
            besoin: 'Sortir le journal des remises sans ouvrir son écran, avec les autres éditions de fin de mois.',
            fonctionnement:
              'Le catalogue propose l’édition « Journal des remises, promotions et UG », en PDF, Excel ou CSV, à qui a les droits du journal. Ses réglages : la période ; une partie (Promotions, Remises produit, UG), ou aucune pour la synthèse et les trois journaux ; la nature de la vente, le caissier, le vendeur et la promotion. Le fichier est celui de l’écran du journal.',
            prerequis: 'Les droits du journal des remises.',
            etapes: [
              'Ouvrir le menu Exports',
              'Préparer l’export « Journal des remises, promotions et UG »',
              'Choisir la période, la partie et le format, puis cliquer « Exporter »',
            ],
            resultatAttendu: 'Le fichier se télécharge aussitôt, dans le format choisi.',
          },
          {
            id: 'RPT-50',
            titre: 'Programmer l’export des lignes remisées',
            besoin:
              'Recevoir chaque mois, sans y penser, le détail des lignes remisées et des UG, pour suivre la politique commerciale ou le contrôle de gestion.',
            fonctionnement:
              'L’export de données « Lignes remisées et UG » donne une ligne par ligne de vente portant une promotion, une remise produit ou des UG : la part de chaque remise, la valeur des UG. Enregistré comme modèle, il se règle une fois — période relative, filtres (famille, nature de la vente, vendeur, caissier, promotion, magasin), format — et se programme chaque jour, semaine ou mois, à une heure donnée. Le fichier arrive dans l’historique de l’auteur du modèle ; « Exporter maintenant » le produit aussitôt.',
            prerequis: 'Le droit d’export.',
            etapes: [
              'Préparer l’export « Lignes remisées et UG » et cliquer « Enregistrer comme modèle »',
              'Nommer le modèle, choisir la fréquence et l’heure, puis enregistrer',
              'Cliquer « Exporter maintenant » et ouvrir l’historique',
            ],
            resultatAttendu:
              'Le modèle affiche sa programmation et sa prochaine exécution ; le fichier produit apparaît dans l’historique.',
          },
        ],
      },
      {
        nom: 'Accès aux rapports selon le profil',
        accesCode: 'nav-manager',
        description: 'Les données stratégiques restent réservées aux collaborateurs qui en ont réellement besoin.',
        scenarios: [
          {
            id: 'RPT-48',
            titre: 'Cloisonner les familles et sous-rapports par permission',
            besoin:
              'Protéger les indicateurs sensibles de chiffre d’affaires, marge, stock, clients et fournisseurs sans imposer le même niveau d’accès à tous les métiers.',
            fonctionnement:
              'Les quatre familles de rapports — ventes, stock, partenaires et finance — sont protégées à l’entrée par le contrôle d’authentification et leur sujet d’autorisation. À l’intérieur, chaque onglet vérifie en plus sa propre permission d’affichage : un utilisateur peut donc accéder à une famille sans voir tous ses sous-rapports.',
            etapes: [
              'Configurer des droits de rapports différents sur deux rôles',
              'Se connecter avec chaque profil',
              'Comparer les familles et onglets visibles',
              'Tenter d’ouvrir une famille non autorisée',
            ],
            resultatAttendu:
              'Chaque profil ne voit et n’ouvre que les familles et sous-rapports explicitement autorisés par ses permissions.',
          },
        ],
      },
      {
        nom: 'Rapports automatiques par email',
        acces: 'Pas encore livré : aucune entrée de menu ne l’expose (fonctionnalité de la feuille de route).',
        roadmap: true,
        scenarios: [
          {
            id: 'RPT-46',
            titre: 'Planifier l’envoi automatique périodique d’un rapport par email',
            besoin:
              'Recevoir régulièrement un rapport clé (chiffre d’affaires, alertes stock, créances tiers payant, analyse comparative) sans avoir à se connecter à l’application pour le générer manuellement.',
            fonctionnement:
              'Une planification définit un rapport, une fréquence (quotidienne, hebdomadaire, mensuelle) et une liste de destinataires ; le rapport est régénéré automatiquement à l’échéance et envoyé par email aux destinataires configurés.',
            etapes: [
              'Créer une planification pour un rapport',
              'Choisir la fréquence et les destinataires',
              'Attendre l’échéance et vérifier la réception',
            ],
            resultatAttendu: 'Le rapport est généré et envoyé automatiquement à l’échéance prévue, aux destinataires configurés.',
            // Masqué : la planification existe côté serveur (`ScheduledReportResource`,
            // `ScheduledReportService`) et le service front est écrit, mais AUCUN écran ne
            // l'appelle — ni liste des planifications, ni formulaire de création. La
            // fonctionnalité n'est donc pas utilisable par un pharmacien : elle attend son
            // interface.
            hidden: true,
          },
        ],
      },
    ],
  },
  {
    id: 'MOB',
    nom: 'Web, Desktop & Applications mobiles',
    icone: 'fa-solid fa-mobile',
    description:
      "PharmaSmart accompagne chaque métier sur le support le plus efficace : l'application Web centralise toute la gestion depuis un navigateur, tandis que le client Desktop transforme les postes Windows de vente, commande, réception ou stock en espaces de travail dédiés, stables et connectés aux périphériques locaux. Les applications Android spécialisées prolongent enfin la vente et le pilotage en mobilité — autour des mêmes données serveur.",
    fonctionnalites: [
      {
        nom: 'Une plateforme, plusieurs modes d’utilisation',
        acces: 'Hors menu : navigateur web, application Desktop Windows ou applications Android, au choix du poste.',
        description:
          'Un socle fonctionnel central, accessible sans sacrifier les usages spécialisés du comptoir, de l’officine ou du pharmacien en déplacement.',
        scenarios: [
          {
            id: 'MOB-01',
            titre: 'Utiliser PharmaSmart depuis un navigateur Web',
            besoin:
              "Accéder à la gestion complète de l'officine depuis les postes autorisés sans installer un client lourd sur chacun d'eux.",
            fonctionnement:
              "L'application Web s'ouvre directement dans le navigateur et communique avec le serveur PharmaSmart. Ce mode donne accès aux modules centraux — ventes, achats, produits, stock, facturation, clients, comptabilité, rapports et administration — selon les droits de l'utilisateur.",
            prerequis: 'Disposer d’un navigateur, d’un accès réseau au serveur PharmaSmart et d’un compte autorisé.',
            etapes: ["Ouvrir l'adresse Web de PharmaSmart", 'S’authentifier', 'Accéder aux modules autorisés depuis le menu'],
            resultatAttendu:
              "L'utilisateur retrouve son environnement métier et ses droits depuis le navigateur, sans installation Desktop obligatoire.",
          },
          {
            id: 'MOB-02',
            titre: 'Retrouver la même application métier dans le client Desktop',
            besoin:
              "Équiper un poste de caisse ou d'arrière-guichet d'une application Windows dédiée sans maintenir une seconde interface fonctionnelle.",
            fonctionnement:
              "Le client Desktop reprend la même application métier que le mode Web dans une fenêtre Windows dédiée. Les règles métier, écrans, droits et données restent donc cohérents, avec en plus l'accès direct aux équipements locaux qui ne sont pas disponibles depuis un navigateur classique.",
            prerequis: 'Installer l’édition Desktop et configurer l’accès au backend PharmaSmart.',
            etapes: [
              'Lancer PharmaSmart Desktop',
              'Attendre le contrôle de disponibilité du serveur',
              'Se connecter et ouvrir un module métier',
            ],
            resultatAttendu:
              'Les fonctionnalités centrales sont identiques au Web, enrichies par les capacités matérielles du poste Windows.',
          },
          {
            id: 'MOB-03',
            titre: 'Partager les données entre Web, Desktop et Android',
            besoin: 'Éviter les doubles saisies et les informations divergentes entre le comptoir, l’officine et le pilotage mobile.',
            fonctionnement:
              "Le Web, le Desktop, la vente Android et le reporting Android consomment les API du même backend : ventes, stock consulté et indicateurs proviennent donc du référentiel central. L'accès Android est authentifié par jeton JWT et chaque client permet de configurer l'adresse de son serveur. Le comptage Android rejoindra ce même socle dès l'alignement de ses routes d'inventaire, présenté séparément dans la roadmap.",
            prerequis: 'Les terminaux doivent joindre le même serveur PharmaSmart et utiliser des comptes valides.',
            etapes: [
              'Configurer le serveur sur chaque support',
              'S’authentifier',
              'Consulter ou réaliser une opération depuis le support adapté',
            ],
            resultatAttendu:
              'Les clients actuellement raccordés travaillent sur les données centrales plutôt que sur un référentiel métier indépendant.',
          },
        ],
      },
      {
        nom: 'Application Desktop — poste Windows intégré',
        acces: 'Application « PharmaSmart Desktop », installée sur le poste Windows (hors navigateur).',
        description:
          "Le mode recommandé pour les postes sollicités toute la journée : un espace de travail PharmaSmart identifiable et sans distraction, toute la richesse fonctionnelle du Web et l'accès direct aux imprimantes, scanners et afficheurs du poste.",
        scenarios: [
          {
            id: 'MOB-04',
            titre: 'Connecter le client Desktop à un backend local ou réseau',
            besoin:
              "Adapter le déploiement à une installation monoposte, à un serveur local d'officine ou à un serveur accessible sur le réseau.",
            fonctionnement:
              "Au démarrage, le client Desktop retrouve l'adresse du serveur configuré et contrôle sa disponibilité. S'il ne répond pas immédiatement, plusieurs tentatives progressives sont effectuées avant d'informer clairement l'utilisateur que le serveur est disponible ou reste inaccessible.",
            etapes: [
              "Configurer l'adresse ou le port du backend",
              'Lancer le client Desktop',
              'Consulter le statut de connexion présenté par l’application',
            ],
            resultatAttendu: "Le client utilise le serveur configuré et signale clairement si celui-ci n'est pas accessible.",
          },
          {
            id: 'MOB-05',
            titre: 'Imprimer directement sur les imprimantes Windows',
            besoin:
              "Produire rapidement tickets et documents depuis le poste de caisse, sans dépendre uniquement de la boîte de dialogue d'impression du navigateur.",
            fonctionnement:
              "Le client Desktop détecte les imprimantes installées et l'imprimante par défaut. Il prend en charge les documents sous forme d'image ainsi que l'impression thermique directe, plus compacte et rapide pour les tickets ; les pages multiples sont envoyées successivement pour préserver la stabilité du périphérique.",
            prerequis: 'Une imprimante compatible doit être installée et accessible sur le poste Windows.',
            etapes: [
              'Ouvrir un document ou ticket imprimable',
              'Choisir l’imprimante disponible si nécessaire',
              'Lancer l’impression Desktop',
            ],
            resultatAttendu:
              "Le document est transmis à l'imprimante Windows choisie, avec un circuit ESC/POS optimisé lorsqu'il est utilisé.",
          },
          {
            id: 'MOB-06',
            titre: 'Exploiter différents modèles de douchettes code-barres USB',
            besoin: 'Fiabiliser la lecture des codes-barres sur les postes équipés de modèles de scanners différents.',
            fonctionnement:
              'Le client Desktop distingue les douchettes reconnues comme un clavier de celles qui utilisent un port série. Pour ces dernières, il peut détecter le port, écouter les codes lus et surveiller les reconnexions USB ; un mécanisme Windows de secours prend le relais lorsque la connexion standard échoue.',
            prerequis: 'Brancher une douchette USB compatible et configurer le périphérique du poste si elle utilise un port série.',
            etapes: ['Brancher la douchette', 'Détecter son mode USB', 'Scanner un code dans un écran acceptant la saisie code-barres'],
            resultatAttendu:
              'Le code est capturé selon le mode réel du scanner et une reconnexion USB peut être détectée sans relancer toute l’application.',
          },
          {
            id: 'MOB-07',
            titre: 'Piloter un afficheur client depuis le poste Desktop',
            besoin: 'Rendre le panier et les montants visibles par le client au comptoir pour renforcer transparence et confiance.',
            fonctionnement:
              "Le client Desktop gère les afficheurs connectés par port série, USB ou réseau. Le poste peut détecter les connexions disponibles, tester l'afficheur et lui transmettre les messages prévus par le parcours de vente, notamment l'accueil et les informations du panier.",
            prerequis: 'Activer et configurer un afficheur client compatible sur le poste de vente.',
            etapes: ['Configurer le type de connexion et le périphérique', 'Tester la connexion', 'Ouvrir ou réaliser une vente'],
            resultatAttendu: "L'afficheur connecté reçoit les messages envoyés par PharmaSmart pendant le parcours de vente.",
          },
          {
            id: 'MOB-08',
            titre: 'Installer PharmaSmart Desktop avec un package Windows dédié',
            besoin: 'Déployer une application identifiable et administrable comme un logiciel de bureau sur les postes de l’officine.',
            fonctionnement:
              "L'édition Desktop dispose d'installateurs Windows en français, d'une fenêtre redimensionnable avec des dimensions minimales adaptées au logiciel et d'outils d'installation pour configurer le serveur local et les sauvegardes selon l'édition déployée.",
            prerequis: 'Disposer du package Desktop correspondant à l’architecture de déploiement retenue.',
            etapes: ['Exécuter l’installateur Windows', 'Suivre la configuration proposée', 'Lancer PharmaSmart depuis le poste'],
            resultatAttendu:
              'PharmaSmart est installé comme application Desktop et prêt à être relié au serveur prévu pour ce déploiement.',
          },
          {
            id: 'MOB-24',
            titre: 'Dédier un espace de travail aux ventes, commandes ou opérations de stock',
            besoin:
              "Maintenir l'utilisateur concentré sur son activité PharmaSmart et éviter qu'un onglet métier soit perdu, mélangé ou fermé au milieu d'autres sites ouverts dans le navigateur.",
            fonctionnement:
              "Le client Desktop ouvre PharmaSmart dans sa propre fenêtre Windows, sans barre d'adresse, onglets ni extensions de navigateur visibles. La fenêtre est redimensionnable, centrée et protégée par une taille minimale de 1 024 × 768 ; sa barre de titre intégrée affiche le module courant et fournit les commandes réduire, agrandir, fermer et, si nécessaire, ouvrir une autre fenêtre PharmaSmart. Le vendeur, l'acheteur ou le magasinier dispose ainsi d'un outil clairement séparé de sa navigation personnelle.",
            prerequis: 'Installer le client Desktop sur le poste de travail concerné.',
            etapes: [
              'Lancer PharmaSmart Desktop',
              'Agrandir ou adapter la fenêtre au poste',
              'Ouvrir l’espace Vente, Commande, Réception ou Stock',
              'Utiliser une seconde fenêtre uniquement si deux tâches doivent rester visibles',
            ],
            resultatAttendu:
              "Le travail métier reste dans une fenêtre dédiée, identifiable dans Windows et indépendante des onglets du navigateur de l'utilisateur.",
          },
          {
            id: 'MOB-27',
            titre: 'Sécuriser le démarrage et la continuité du serveur local sous Windows',
            besoin: "Éviter qu'un poste autonome ou serveur d'officine dépende d'un lancement manuel fragile avant le début des ventes.",
            fonctionnement:
              "Selon l'édition déployée, le serveur local peut être lancé et surveillé par l'application ou installé comme service Windows à démarrage automatique. Le lancement vérifie d'abord la disponibilité de la base de données, affiche sa progression puis contrôle le bon fonctionnement du serveur. Le service Windows conserve des journaux et applique des tentatives de redémarrage en cas d'échec.",
            prerequis: 'Utiliser une édition Desktop avec backend local intégré ou service Windows configuré.',
            etapes: [
              'Configurer la base et le port serveur',
              'Installer ou démarrer le backend local',
              'Lancer PharmaSmart Desktop',
              'Consulter le statut ou les journaux si le serveur reste indisponible',
            ],
            resultatAttendu:
              "Le serveur local démarre dans un ordre contrôlé, signale clairement son état et bénéficie d'une reprise automatique adaptée au déploiement Windows.",
          },
        ],
      },
      {
        nom: 'PharmaSmart Sales Android — vente mobile',
        acces: 'Application Android « PharmaSmart Sales », installée sur le terminal de vente.',
        description:
          'Un point de vente Android relié au backend central, adapté aux terminaux tactiles et aux appareils Sunmi avec imprimante intégrée.',
        scenarios: [
          {
            id: 'MOB-09',
            titre: 'Se connecter au point de vente Android',
            besoin:
              'Autoriser un vendeur à utiliser un terminal mobile tout en conservant une session sécurisée et rattachée au serveur de l’officine.',
            fonctionnement:
              "L'application permet de configurer le serveur, authentifie l'utilisateur et joint le jeton JWT Bearer à chaque appel. Une réponse 401 déclenche la gestion centralisée de fin de session ; les erreurs de délai ou d'absence de réseau sont distinguées pour fournir un retour exploitable.",
            etapes: ["Configurer l'adresse du serveur", 'Saisir les identifiants', 'Valider la connexion'],
            resultatAttendu: 'Le vendeur accède aux écrans mobiles avec une session authentifiée sur le backend PharmaSmart choisi.',
          },
          {
            id: 'MOB-10',
            titre: 'Réaliser une vente comptant, assurance ou carnet sur Android',
            besoin: 'Encaisser depuis un terminal tactile sans réduire la vente mobile au seul paiement comptant.',
            fonctionnement:
              'Un écran unifié permet de choisir ou transformer la nature de vente entre comptant, assurance et carnet. Les lignes, le client, les tiers payants et les paiements sont transmis aux endpoints de vente du backend, qui réalise les calculs et la finalisation transactionnelle.',
            prerequis: 'Être connecté et disposer des données client ou tiers payant requises par la nature de vente.',
            etapes: [
              'Choisir le type de vente',
              'Construire le panier et renseigner le client si nécessaire',
              'Renseigner le règlement puis finaliser',
            ],
            resultatAttendu: 'La vente mobile est enregistrée dans PharmaSmart avec sa nature, ses lignes, son client et ses règlements.',
          },
          {
            id: 'MOB-11',
            titre: 'Rechercher les produits et construire le panier mobile',
            besoin: 'Servir rapidement le client depuis un écran tactile tout en conservant les contrôles du point de vente central.',
            fonctionnement:
              "La recherche produit alimente une liste sélectionnable ; le panier permet d'ajouter, retirer et modifier les quantités. Les contrôles de stock, le forçage autorisé, la modification de prix sous contrôle et le déconditionnement s'appuient sur les règles et autorisations du backend.",
            etapes: ['Rechercher un produit', 'L’ajouter au panier', 'Ajuster sa quantité ou traiter le contrôle demandé'],
            resultatAttendu: 'Le panier reflète les produits et quantités validés, avec les mêmes sécurités métier que le serveur.',
          },
          {
            id: 'MOB-12',
            titre: 'Renseigner un assuré, ses ayants droit et ses tiers payants',
            besoin: 'Traiter une ordonnance assurée directement sur le terminal sans revenir sur un poste Web pour compléter le dossier.',
            fonctionnement:
              "Le parcours mobile recherche ou crée le client, permet de sélectionner un ayant droit, charge ses tiers payants principal et complémentaires et recueille les numéros de bon. Les taux peuvent être ajustés uniquement par le parcours d'autorisation prévu.",
            prerequis: 'Choisir une vente assurance et disposer des informations de prise en charge.',
            etapes: [
              'Rechercher ou créer l’assuré',
              'Choisir l’ayant droit',
              'Contrôler les tiers payants et saisir les références de bon',
            ],
            resultatAttendu: 'La vente contient le bénéficiaire et les prises en charge nécessaires au calcul serveur.',
          },
          {
            id: 'MOB-13',
            titre: 'Mettre une vente mobile en attente et la reprendre',
            besoin: 'Libérer le terminal lorsqu’un client doit compléter son dossier ou son achat, sans perdre le panier déjà saisi.',
            fonctionnement:
              'Les ventes en cours et préventes sont accessibles dans des listes dédiées. Une vente comptant ou assurance peut être mise en attente, rechargée par son identifiant et sa date, puis finalisée ou supprimée selon le parcours autorisé.',
            etapes: ['Construire une vente', 'Choisir la mise en attente', 'Retrouver la prévente et la rouvrir'],
            resultatAttendu: 'Le panier et les informations enregistrées sont retrouvés pour poursuivre le service.',
          },
          {
            id: 'MOB-14',
            titre: 'Appliquer une remise et sécuriser les opérations sensibles sur Android',
            besoin: 'Conserver la politique commerciale et les contrôles anti-erreur même lorsque la vente est effectuée sur mobile.',
            fonctionnement:
              "Le terminal charge les remises configurées et propose les parcours d'autorisation pour les actions sensibles. La suppression de ligne, le forçage de stock, la modification de prix, certaines remises et le déconditionnement ne contournent pas les permissions du backend.",
            etapes: [
              'Choisir une remise ou une action sensible',
              'Fournir l’autorisation lorsqu’elle est exigée',
              'Vérifier le panier recalculé',
            ],
            resultatAttendu: 'Seules les actions autorisées sont appliquées et les montants de la vente sont actualisés.',
          },
          {
            id: 'MOB-15',
            titre: 'Imprimer et réimprimer un ticket sur un terminal Sunmi',
            besoin: 'Remettre immédiatement un justificatif au client depuis un terminal Android tout-en-un.',
            fonctionnement:
              "Sur un appareil Sunmi compatible, l'application se connecte au service d'impression intégré et compose le ticket avec les informations du point de vente, de la vente, du caissier, des lignes et des règlements. Un ticket peut être imprimé après la vente ou réimprimé depuis son détail, sur papier 58 ou 80 mm selon la configuration du service.",
            prerequis: 'Utiliser un terminal Sunmi disposant de son service d’impression opérationnel.',
            etapes: ['Finaliser ou ouvrir le détail d’une vente', 'Choisir l’impression du ticket', 'Récupérer le justificatif'],
            resultatAttendu: 'Le ticket correspondant à la vente est produit par l’imprimante intégrée du terminal.',
          },
        ],
      },
      {
        nom: 'PharmaSmart Mobile Reports — pilotage Android',
        acces: 'Application Android « PharmaSmart Mobile Reports », sur le téléphone ou la tablette du pharmacien.',
        description:
          "Les indicateurs essentiels, alertes et analyses de l'officine restent consultables par le pharmacien depuis un téléphone ou une tablette Android.",
        scenarios: [
          {
            id: 'MOB-16',
            titre: 'Piloter l’activité depuis le tableau de bord mobile',
            besoin: "Suivre les résultats du jour sans rester devant le poste d'administration de l'officine.",
            fonctionnement:
              "Le tableau de bord réunit en une requête mobile optimisée le chiffre d'affaires du jour, sa variation et sa moyenne sur 30 jours, le nombre de transactions, le panier moyen, les alertes, les meilleurs produits et la tendance du chiffre d'affaires. Un geste de rafraîchissement recharge les données.",
            prerequis: 'Configurer le serveur et se connecter avec un compte autorisé.',
            etapes: [
              'Ouvrir le tableau de bord Android',
              'Consulter les KPI et la tendance',
              'Rafraîchir pour obtenir la situation courante',
            ],
            resultatAttendu: 'Les principaux indicateurs du backend sont présentés dans un écran mobile synthétique.',
          },
          {
            id: 'MOB-17',
            titre: 'Consulter les alertes opérationnelles sur mobile',
            besoin: 'Identifier rapidement une rupture, une péremption, un écart de caisse ou une facture en retard lors des déplacements.',
            fonctionnement:
              "La liste paginée peut être filtrée par rupture de stock, péremption, écart de caisse ou facture impayée. Une alerte rattachée à un produit ouvre sa fiche rapide afin de passer du signal à l'information utile.",
            etapes: ['Ouvrir les alertes', 'Choisir un filtre', 'Sélectionner une alerte produit pour consulter son détail'],
            resultatAttendu:
              'Les alertes du type choisi sont isolées et le contexte produit est accessible lorsqu’il est fourni par le serveur.',
          },
          {
            id: 'MOB-18',
            titre: 'Consulter les rapports de gestion depuis Android',
            besoin: "Disposer des analyses stratégiques de l'officine en réunion, en déplacement ou hors du poste de travail principal.",
            fonctionnement:
              "Le catalogue mobile donne accès au tableau pharmacien, au ticket Z, au rapport d'activité, à la balance de caisse, à la TVA, aux performances, aux créances tiers payant, à la performance fournisseurs, à la valorisation du stock, à la rentabilité, à la rotation et à l'analyse ABC/Pareto. Les écrans utilisent des endpoints mobiles à charge utile réduite et des graphiques adaptés au terminal.",
            etapes: [
              'Ouvrir le menu Rapports',
              'Choisir une analyse',
              'Définir la période ou les filtres proposés',
              'Lire les KPI, listes et graphiques',
            ],
            resultatAttendu: 'Le rapport sélectionné restitue sur mobile les données calculées par le backend PharmaSmart.',
          },
          {
            id: 'MOB-19',
            titre: 'Rechercher un produit et consulter sa situation rapide',
            besoin: 'Répondre immédiatement à une question de disponibilité ou de performance sans ouvrir le catalogue Web complet.',
            fonctionnement:
              'La recherche mobile interroge le produit par nom ou code à partir de deux caractères. La fiche rapide renvoyée par le backend rassemble notamment prix, stock, lots et statistiques de vente utiles à la décision.',
            etapes: ['Ouvrir la recherche', 'Saisir au moins deux caractères du nom ou du code', 'Choisir le produit'],
            resultatAttendu: 'La fiche synthétique du produit sélectionné est affichée avec ses informations opérationnelles.',
          },
          {
            id: 'MOB-20',
            titre: 'Consulter une liste d’actions priorisée',
            besoin: 'Transformer les données de gestion en une liste courte de sujets urgents, importants ou normaux à traiter.',
            fonctionnement:
              "Le backend mobile agrège les tâches et les classe par priorité. L'application affiche leurs compteurs, charge la liste par pages et peut orienter l'utilisateur vers la fiche d'un produit ou ouvrir le composeur téléphonique lorsqu'une action d'appel contient un numéro.",
            etapes: ['Ouvrir les tâches', 'Comparer les compteurs par priorité', 'Sélectionner une action pour accéder à son contexte'],
            resultatAttendu: "L'utilisateur identifie les sujets prioritaires et accède à l'information ou au contact associé.",
          },
        ],
      },
      {
        nom: 'Notifications mobiles de pilotage',
        acces: 'Pas encore livré : le circuit de notifications reste à raccorder (feuille de route).',
        description:
          'Le client Android contient le circuit de notifications Firebase, mais son enregistrement auprès du backend doit être raccordé avant commercialisation.',
        roadmap: true,
        scenarios: [
          {
            id: 'MOB-21',
            titre: 'Recevoir des alertes push et ouvrir directement leur contexte',
            besoin: "Être averti d'un événement critique sans devoir ouvrir régulièrement le tableau de bord mobile.",
            fonctionnement:
              'Le client sait regrouper et afficher les notifications de rupture ou stock faible, péremption, écart de caisse, facture en retard, résumé quotidien, objectif atteint et vente importante. Selon le message, un appui doit ouvrir la fiche produit, les alertes, les tâches ou les performances. La publication nécessite encore le raccordement backend des terminaux et jetons FCM.',
            etapes: [
              'Enregistrer le terminal auprès du serveur',
              'Recevoir une notification',
              'Appuyer dessus pour ouvrir le contexte correspondant',
            ],
            resultatAttendu:
              "Une fois le raccordement backend livré, la notification apparaîtra avec un badge et dirigera vers l'écran mobile pertinent.",
          },
        ],
      },
      {
        nom: 'PharmaSmart Inventory Android — comptage mobile',
        acces: 'Pas encore livré : application Android de comptage, en attente d’alignement des API (feuille de route).',
        description:
          "Le client Android de comptage, scan et synchronisation est développé ; l'alignement de ses routes avec les API d'inventaire actuelles reste nécessaire avant un déploiement opérationnel de bout en bout.",
        roadmap: true,
        scenarios: [
          {
            id: 'MOB-22',
            titre: 'Compter un inventaire par rayon avec scan code-barres',
            besoin: 'Déplacer le comptage au plus près des produits et supprimer les feuilles papier ou la ressaisie au poste fixe.',
            fonctionnement:
              "Le parcours Android prévu liste les inventaires actifs et leurs rayons. Dans le détail, la caméra lit les formats de code-barres pris en charge par ZXing, recherche le produit, retrouve sa ligne ou en prépare une nouvelle, puis saisit la quantité physique et calcule l'écart avec la quantité initiale.",
            prerequis: 'Finaliser l’alignement des endpoints Android avec les contrôleurs d’inventaire du backend.',
            etapes: ['Choisir un inventaire et un rayon', 'Scanner un produit', 'Saisir la quantité comptée', 'Valider la ligne'],
            resultatAttendu: "Après raccordement, la quantité physique et l'écart seront enregistrés sur la ligne d'inventaire centrale.",
          },
          {
            id: 'MOB-23',
            titre: 'Synchroniser les comptages et clôturer l’inventaire depuis Android',
            besoin: 'Transmettre plusieurs lignes de comptage au serveur et terminer la campagne sans revenir sur un poste Web.',
            fonctionnement:
              'Le client prévoit une synchronisation groupée des lignes, un bouton de synchronisation manuelle, une file Room de modifications locales et un travail WorkManager lorsque le réseau est disponible. Il prévoit également une clôture avec confirmation ; ces appels doivent être adaptés aux routes batch et de clôture actuellement exposées par le backend.',
            prerequis: 'Finaliser le raccordement API et l’alimentation effective de la file locale de synchronisation.',
            etapes: [
              'Compter les lignes',
              'Déclencher la synchronisation',
              'Contrôler le retour serveur',
              'Confirmer la clôture lorsque le comptage est complet',
            ],
            resultatAttendu:
              "Après raccordement, les lignes seront consolidées sur le serveur et l'inventaire complet pourra être clôturé depuis le terminal.",
          },
        ],
      },
    ],
  },
  {
    id: 'HOME',
    nom: 'Tableaux de bord d’accueil',
    icone: 'fa-solid fa-house',
    description:
      'Écran affiché à la connexion : résolution du tableau de bord selon le profil, puis son contenu (Pharmacien, Caissier, Achats).',
    fonctionnalites: [
      {
        nom: 'Résolution et configuration du tableau de bord d’accueil',
        acces: 'Écran d’accueil, affiché juste après la connexion — la configuration se fait par rôle ou par utilisateur.',
        scenarios: [
          {
            id: 'HOME-01',
            titre: 'Résoudre le tableau de bord affiché à la connexion',
            besoin:
              'Afficher automatiquement, dès la connexion, le tableau de bord adapté au métier de l’utilisateur (pharmacien titulaire, caissier, responsable achats) sans qu’il ait à naviguer pour le trouver.',
            fonctionnement:
              'Le tableau de bord affiché est celui configuré pour son rôle, sinon un tableau de bord générique de bienvenue.',
            etapes: ['Se connecter avec un utilisateur donné', 'Observer le tableau de bord affiché automatiquement'],
            resultatAttendu:
              'Le tableau de bord correspondant au rôle de l’utilisateur s’affiche dès la connexion, sans navigation de sa part — pour un pharmacien, la bande d’indicateurs de l’activité du jour.',
          },
          {
            id: 'HOME-02',
            titre: 'Définir le tableau de bord par défaut d’un rôle',
            besoin:
              'Décider, pour tout un profil métier (ex. tous les caissiers), quel tableau de bord doit s’afficher à la connexion, sans configurer chaque utilisateur un par un.',
            fonctionnement:
              'Un seul layout peut être marqué "par défaut" pour un rôle donné à la fois ; le marquer en désigne un nouveau et retire automatiquement ce statut à l’ancien.',
            prerequis: 'Droit d’administration du tableau de bord.',
            etapes: ['Ouvrir la configuration des tableaux de bord', 'Marquer un layout comme "par défaut" pour un rôle'],
            resultatAttendu:
              'Tous les utilisateurs de ce rôle sans layout personnel voient désormais ce layout à leur prochaine connexion.',
            // Masqué : la résolution fonctionne (elle est parcourue en HOME-01, HOME-04 et
            // HOME-05) mais rien ne permet de la CONFIGURER depuis l'application. Le service
            // front expose `setAsDefault` et `setDefaultForRole`, le backend les endpoints
            // correspondants — aucun écran ne les appelle. Le tableau de bord personnalisable
            // (`/dashboard`) existe lui aussi sans entrée de navigation. Aujourd'hui les
            // tableaux de bord par rôle viennent des données de référence (V1.4.9) ; poser
            // l'écran d'administration reste à faire.
            hidden: true,
          },
          {
            id: 'HOME-03',
            titre: 'Définir son propre tableau de bord personnel par défaut',
            besoin:
              'Permettre à un utilisateur de choisir un tableau de bord différent de celui de son rôle, sans affecter les autres utilisateurs du même rôle.',
            fonctionnement:
              'Un layout marqué par défaut au niveau personnel prend systématiquement le pas sur le layout par défaut du rôle pour cet utilisateur uniquement.',
            etapes: ['Ouvrir un tableau de bord disponible', 'Le définir comme tableau de bord personnel par défaut'],
            resultatAttendu:
              'Seul cet utilisateur voit désormais ce tableau de bord à la connexion, indépendamment de la configuration de son rôle.',
            // Masqué : la résolution fonctionne (elle est parcourue en HOME-01, HOME-04 et
            // HOME-05) mais rien ne permet de la CONFIGURER depuis l'application. Le service
            // front expose `setAsDefault` et `setDefaultForRole`, le backend les endpoints
            // correspondants — aucun écran ne les appelle. Le tableau de bord personnalisable
            // (`/dashboard`) existe lui aussi sans entrée de navigation. Aujourd'hui les
            // tableaux de bord par rôle viennent des données de référence (V1.4.9) ; poser
            // l'écran d'administration reste à faire.
            hidden: true,
          },
          {
            id: 'HOME-04',
            titre: 'Afficher le tableau de bord de secours si aucun n’est configuré',
            besoin: 'Éviter un écran vide ou une erreur quand ni l’utilisateur ni son rôle n’ont de tableau de bord configuré.',
            fonctionnement:
              'En l’absence de tout layout résolu (ou en cas d’erreur réseau lors de la résolution), un tableau de bord générique de bienvenue est affiché à la place, sans faire échouer la connexion.',
            prerequis: 'Aucun layout personnel ni layout de rôle par défaut n’est configuré pour l’utilisateur.',
            etapes: ['Se connecter avec un utilisateur sans tableau de bord configuré'],
            resultatAttendu: 'Un message de bienvenue générique s’affiche, invitant à utiliser le menu de navigation, sans erreur.',
          },
          {
            id: 'HOME-05',
            titre: 'Rediriger vers une route dédiée plutôt qu’afficher un composant intégré',
            besoin:
              'Envoyer directement certains profils vers un écran applicatif complet (ex. l’espace caissier ou achats) plutôt que vers une simple vue embarquée sur la page d’accueil.',
            fonctionnement:
              'Un layout peut être configuré comme "route" : au lieu d’afficher un composant sur la page d’accueil, l’utilisateur est automatiquement redirigé vers le chemin applicatif configuré (ex. `/caissier`, `/commande`).',
            prerequis: 'Le layout résolu pour l’utilisateur est configuré en mode "route".',
            etapes: ['Se connecter avec un utilisateur dont le layout est configuré en mode route'],
            resultatAttendu:
              'L’utilisateur est automatiquement redirigé vers la route configurée, sans passer par un composant affiché sur la page d’accueil.',
          },
          {
            id: 'HOME-26',
            titre: 'Exporter son accueil en PDF ou en Excel en choisissant les tuiles',
            besoin:
              'Imprimer, archiver ou transmettre l’état de l’officine tel que l’accueil le montre, sur la période choisie, sans recopier les chiffres à la main.',
            fonctionnement:
              'Comme l’export du module Pilotage, une fenêtre propose les tuiles de l’accueil, groupées par section et dans l’ordre de la grille ; toutes sont cochées la première fois, puis la dernière sélection est retenue pour cet accueil. Le serveur recharge chaque tuile comme l’écran, sur la période et la comparaison de la barre : un même chiffre, à l’écran et sur papier. L’export est refusé en entier si une tuile n’est pas permise ; une tuile en échec s’imprime « Donnée indisponible » sans arrêter le rapport. Au format Excel, une feuille « Synthèse » suit la grille, une ligne par chiffre clé (valeur, référence, évolution en vrais nombres), et chaque tableau ou graphique a sa feuille ; le format choisi est retenu.',
            prerequis: 'L’accueil affiché est un tableau de bord en tuiles.',
            etapes: [
              'Ouvrir l’accueil et cliquer sur « Exporter »',
              'Décocher une tuile puis exporter en PDF',
              'Rouvrir la fenêtre d’export',
              'Choisir le format Excel et exporter',
            ],
            resultatAttendu:
              'Un PDF « accueil-<du>-<au>.pdf » est téléchargé avec les tuiles cochées, dans l’ordre de la grille ; à la réouverture, la tuile décochée l’est toujours. En Excel, un classeur « accueil-<du>-<au>.xlsx » s’ouvre sur sa feuille « Synthèse ».',
          },
        ],
      },
      {
        nom: 'Tableau de bord Pharmacien (vue globale)',
        acces: 'Écran d’accueil, pour un utilisateur dont le tableau de bord résolu est celui du pharmacien.',
        description: 'Tableau de bord du profil Pharmacien.',
        scenarios: [
          {
            id: 'HOME-06',
            titre: 'Consulter les alertes rapides (péremptions, ruptures, urgents, ajustements, modifications de prix)',
            besoin: 'Voir en un coup d’œil, dès l’arrivée sur le tableau de bord, tout ce qui nécessite une action immédiate.',
            fonctionnement:
              'Chaque pastille n’apparaît que si son compteur est supérieur à zéro. Les cinq compteurs distinguent les péremptions, les ruptures, les produits à commander, les ajustements récents et les modifications de prix récentes. Les raccourcis validés ouvrent directement la gestion des péremptions, les suggestions de commande ou la gestion des ajustements.',
            etapes: [
              'Ouvrir le tableau de bord Pharmacien',
              'Comparer les pastilles Péremptions, Ruptures, À commander, Ajustements et Modif. Prix',
              'Utiliser un raccourci Péremptions, À commander ou Ajustements',
            ],
            resultatAttendu:
              'Aucune pastille à zéro n’encombre l’accueil ; chaque compteur positif est visible et les trois raccourcis validés ouvrent leur écran de traitement.',
          },
          {
            id: 'HOME-07',
            titre: 'Consulter la bande d’indicateurs clés (CA net, marge, créances, achats, stock, différés)',
            besoin: 'Obtenir la synthèse financière et opérationnelle du jour/de la période sans ouvrir chaque module.',
            fonctionnement:
              'La bande d’indicateurs agrège, pour la période sélectionnée : le CA net et son évolution en %, la marge brute et le taux de marge moyen, les ventes comptant et leur montant annulé, les créances tiers payant (dont la part de plus de 90 jours et le taux de recouvrement), les achats fournisseurs, la valorisation du stock (avec la marge potentielle moyenne), et l’encours des différés clients (montant accordé vs déjà remboursé).',
            etapes: [
              'Ouvrir le tableau de bord Pharmacien',
              'Sélectionner une période',
              'Comparer chaque indicateur affiché aux données du module correspondant',
            ],
            resultatAttendu:
              'Chaque indicateur de la bande correspond exactement aux données réelles du module dont il est issu (ventes, achats, stock, créances, différés) pour la période choisie.',
          },
          {
            id: 'HOME-08',
            titre: 'Consulter la répartition par mode de règlement et par tiers payant',
            besoin: 'Savoir comment les clients paient (espèces, carte...) et quels tiers payants génèrent le plus de chiffre d’affaires.',
            fonctionnement:
              'Les montants encaissés sur la période sont ventilés par mode de règlement d’une part, et par tiers payant classé du plus au moins générateur de CA d’autre part (top configurable).',
            etapes: ['Ouvrir le tableau de bord Pharmacien', 'Consulter les deux blocs "Mode de règlement" et "Ventes par tiers payant"'],
            resultatAttendu: 'Les montants par mode de règlement et par tiers payant correspondent aux encaissements réels de la période.',
          },
          {
            id: 'HOME-09',
            titre: 'Consulter le classement des fournisseurs (montant, score, délai, qualité)',
            besoin:
              'Identifier rapidement les fournisseurs les plus sollicités et évaluer leur fiabilité sans ouvrir le rapport de performance fournisseur dédié.',
            fonctionnement:
              'Les fournisseurs sont classés par montant d’achat sur la période choisie en tête du tableau de bord avec, pour chacun, un score de performance, un délai moyen de livraison et, en pied de bloc, un taux de conformité moyen et un délai moyen sur douze mois.',
            etapes: [
              'Ouvrir le tableau de bord Pharmacien',
              'Choisir la période du tableau de bord, par exemple « Année »',
              'Consulter le classement des fournisseurs',
            ],
            resultatAttendu:
              'Le classement, les scores et délais affichés correspondent aux commandes/réceptions réelles de la période choisie.',
          },
          {
            id: 'HOME-10',
            titre: 'Consulter les meilleures ventes (en valeur et en quantité) et l’analyse Pareto 20/80',
            besoin:
              'Identifier les produits qui comptent le plus, en valeur comme en volume, et visualiser la concentration du chiffre d’affaires sur quelques références.',
            fonctionnement:
              'Deux classements distincts (par montant, par quantité vendue) sont proposés avec un nombre de lignes configurable ; l’analyse Pareto ventile en plus les produits avec leur pourcentage cumulé de contribution, en quantité ou en montant selon l’onglet choisi.',
            etapes: [
              'Ouvrir le tableau de bord Pharmacien',
              'Consulter les classements "Meilleures ventes"',
              'Basculer l’onglet Pareto entre quantité et montant',
            ],
            resultatAttendu:
              'Les classements et les pourcentages cumulés affichés correspondent aux ventes réelles de la période sélectionnée.',
          },
          {
            id: 'HOME-11',
            titre: 'Basculer entre vue tabulaire et vue graphique',
            besoin: 'Adapter la présentation des données selon la préférence de lecture (tableaux précis vs graphiques visuels).',
            fonctionnement:
              'Le même jeu de données alimente indifféremment les tableaux et les graphiques (camembert, anneau, barres) ; le choix de vue ne change que la présentation, jamais les chiffres.',
            etapes: ['Ouvrir le tableau de bord Pharmacien', 'Basculer sur "Vue Graphique"'],
            resultatAttendu: 'Les valeurs représentées dans les graphiques sont rigoureusement identiques à celles des tableaux.',
          },
        ],
      },
      {
        nom: 'Badges d’alerte dans les menus',
        acces: 'Barre de navigation : pastilles portées par les entrées de menu, visibles depuis n’importe quel écran.',
        description:
          'Les urgences opérationnelles restent visibles pendant toute la navigation, sans imposer un passage préalable par le tableau de bord.',
        scenarios: [
          {
            id: 'HOME-22',
            titre: 'Afficher les compteurs critiques directement dans les menus',
            besoin:
              'Alerter l’utilisateur sur les commandes, péremptions et factures en retard depuis n’importe quel écran de l’application.',
            fonctionnement:
              'Dans la navbar comme dans la sidebar, le menu Commandes reçoit un badge rouge égal au plus grand des compteurs "ruptures" et "produits urgents SEMOIS", plutôt que leur somme, afin de ne pas compter deux fois un même besoin ; Péremptions reçoit également son compteur rouge. Dans la navbar, Facturation reçoit en plus un badge orange indiquant les factures tiers payant échues. Un badge nul ou absent n’est jamais affiché.',
            etapes: [
              'Provoquer au moins une alerte dans l’un des trois domaines',
              'Attendre le rafraîchissement des compteurs',
              'Consulter Commandes et Péremptions dans les deux navigations',
              'Consulter Facturation dans la navbar',
            ],
            resultatAttendu:
              'Commandes et Péremptions affichent le compteur attendu dans les deux navigations ; Facturation échue est signalée dans la navbar ; aucun badge à zéro n’est présenté.',
          },
          {
            id: 'HOME-23',
            titre: 'Propager les alertes aux menus parents sans perdre le détail',
            besoin: 'Faire apparaître une urgence même lorsque le sous-menu concerné est replié dans une rubrique de navigation.',
            fonctionnement:
              'Après calcul des badges des feuilles, chaque menu parent additionne les compteurs de ses enfants et affiche le total en rouge. La propagation est récursive : l’alerte reste donc visible à tous les niveaux jusqu’à l’ouverture de la rubrique, tandis que les sous-menus conservent leur propre compteur.',
            etapes: [
              'Replier une rubrique contenant un sous-menu en alerte',
              'Observer le badge du parent',
              'Déplier la rubrique et comparer le total aux badges enfants',
            ],
            resultatAttendu:
              'Le badge du parent correspond à la somme de ses enfants et permet de repérer l’urgence avant même de déplier la navigation.',
          },
          {
            id: 'HOME-24',
            titre: 'Calculer les badges à partir des règles métier réelles',
            besoin:
              'Garantir que chaque nombre affiché correspond à une situation réellement actionnable et non à une estimation visuelle.',
            fonctionnement:
              'Les ruptures proviennent des produits actifs dont le stock total est nul. Les alertes de péremption proviennent des lots disponibles arrivant à échéance sous trois mois dans la vue d’alertes stock. Les urgences SEMOIS comptent les produits ayant une VMM positive et un stock actuel inférieur au stock objectif. Les ajustements comptent les produits distincts ayant reçu un mouvement d’ajustement entrant ou sortant depuis la veille ; les modifications de prix comptent les changements de prix à la vente journalisés sur les dernières 24 heures. Enfin, une facture tiers payant est échue si elle est impayée ou partiellement payée et si sa date, augmentée du délai propre à l’organisme — 30 jours par défaut — est dépassée.',
            etapes: [
              'Créer ou identifier une donnée répondant à l’une des règles',
              'Déclencher le rafraîchissement',
              'Comparer le compteur au détail de l’écran cible',
            ],
            resultatAttendu:
              'Le compteur varie uniquement lorsque la donnée entre ou sort du périmètre métier défini, et son détail est explicable depuis l’écran de destination.',
          },
          {
            id: 'HOME-25',
            titre: 'Rafraîchir les alertes sans multiplier les appels serveur',
            besoin:
              'Conserver des badges suffisamment récents sur tous les écrans tout en protégeant les performances de l’application et de la base de données.',
            fonctionnement:
              'Le service partagé charge les huit compteurs dès son initialisation et les actualise automatiquement toutes les cinq minutes. Le tableau de bord Pharmacien force en plus un rafraîchissement toutes les deux minutes pendant qu’il est affiché. Le backend met le résultat agrégé en cache pendant cinq minutes ; en cas d’échec réseau, les dernières valeurs connues restent affichées au lieu d’être remplacées par des zéros trompeurs.',
            etapes: [
              'Ouvrir l’application et constater le chargement initial',
              'Laisser la navigation ouverte pendant un cycle de rafraîchissement',
              'Simuler une indisponibilité temporaire du serveur après un premier chargement réussi',
            ],
            resultatAttendu:
              'Les badges se mettent à jour automatiquement et une erreur temporaire conserve la dernière information disponible sans interrompre la navigation.',
          },
        ],
      },
      {
        nom: 'Tableau de bord Caissier',
        acces: 'Écran d’accueil, pour un utilisateur dont le tableau de bord résolu est celui du caissier.',
        description: 'Tableau de bord du profil Caissier.',
        scenarios: [
          {
            id: 'HOME-12',
            titre: 'Utiliser les actions rapides (nouvelle vente, mouvement de caisse, ticket Z, ouvrir/fermer caisse)',
            besoin: 'Accéder en un clic aux actions les plus fréquentes du caissier sans naviguer dans les menus.',
            fonctionnement:
              'Le bouton d’ouverture/fermeture de caisse s’adapte à l’état réel de la caisse de l’utilisateur (libellé et icône différents selon qu’elle est ouverte ou fermée).',
            etapes: ['Ouvrir le tableau de bord Caissier', 'Utiliser un des boutons d’action rapide'],
            resultatAttendu:
              'Chaque action ouvre le bon écran ; le bouton caisse reflète toujours l’état réel (ouverte/fermée) de la caisse de l’utilisateur.',
          },
          {
            id: 'HOME-13',
            titre: 'Consulter la bannière d’état de caisse (fond, encaissements espèces, espèces théoriques)',
            besoin:
              'Savoir immédiatement si sa caisse est ouverte, depuis quand, et où en est le théorique espèces sans lancer une clôture pour le vérifier.',
            fonctionnement:
              'Si la caisse est ouverte, la bannière affiche le fond d’ouverture, les encaissements en espèces déjà réalisés et les espèces théoriques (fond + encaissements) ; si elle est fermée, elle affiche la date de dernière fermeture.',
            etapes: ['Ouvrir le tableau de bord Caissier', 'Consulter la bannière d’état de caisse'],
            resultatAttendu:
              'Les montants affichés (fond, encaissements espèces, théorique) correspondent exactement à l’état réel de la caisse ouverte de l’utilisateur.',
          },
          {
            id: 'HOME-14',
            titre: 'Consulter les encaissements de sa session (par mode, carnet, différé, à recouvrer)',
            besoin: 'Faire un point rapide sur ce qui a été encaissé depuis l’ouverture de sa caisse, sans attendre la clôture.',
            fonctionnement:
              'Les encaissements de la session en cours sont ventilés par mode de paiement, puis complétés par les montants carnet et différé s’il y en a, un total encaissé, et un montant "à recouvrer" s’il existe des ventes non totalement payées.',
            etapes: ['Ouvrir le tableau de bord Caissier', 'Consulter le bloc "Encaissements — Ma session"'],
            resultatAttendu:
              'Le détail par mode et le total encaissé correspondent exactement aux ventes réellement enregistrées depuis l’ouverture de la caisse de l’utilisateur.',
          },
          {
            id: 'HOME-15',
            titre: 'Consulter les différés à relancer aujourd’hui',
            besoin: 'Savoir quels clients à crédit doivent être relancés le jour même, avec leurs coordonnées sous la main.',
            fonctionnement:
              'La liste ne retient que les échéances différées du jour, avec le montant dû, le contact du client si disponible, et un niveau d’urgence visuel.',
            etapes: ['Ouvrir le tableau de bord Caissier', 'Consulter le bloc "Différés à relancer"'],
            resultatAttendu:
              'Seules les échéances réellement dues aujourd’hui apparaissent, avec un montant total cohérent avec les ventes différées concernées.',
          },
          {
            id: 'HOME-16',
            titre: 'Consulter les livraisons attendues du jour',
            besoin: 'Anticiper les réceptions fournisseurs prévues dans la journée, sans consulter chaque commande individuellement.',
            fonctionnement:
              'La liste reprend les commandes dont une livraison est attendue le jour même, avec le fournisseur, l’heure attendue si connue, et le nombre de références concernées.',
            etapes: ['Ouvrir le tableau de bord Caissier', 'Consulter le bloc "Livraisons du jour"'],
            resultatAttendu: 'Les livraisons affichées correspondent exactement aux commandes réellement attendues ce jour.',
          },
          {
            id: 'HOME-17',
            titre: 'Consulter ses dernières transactions',
            besoin: 'Retrouver rapidement une vente que l’on vient de faire, sans ouvrir le journal des ventes complet.',
            fonctionnement:
              'La liste reprend les ventes les plus récentes de la session de l’utilisateur, avec accès direct au détail de chacune.',
            etapes: ['Ouvrir le tableau de bord Caissier', 'Consulter "Mes dernières transactions"', 'Ouvrir le détail d’une vente'],
            resultatAttendu:
              'Les transactions listées sont bien celles de la session en cours de l’utilisateur, dans l’ordre chronologique inverse.',
          },
        ],
      },
      {
        nom: 'Tableau de bord Achats & Approvisionnement',
        accesCode: 'commande.dashboard',
        acces: 'Écran d’accueil, pour un utilisateur dont le tableau de bord résolu est celui des achats.',
        description: 'Accessible aussi comme écran ordinaire du module Achats.',
        scenarios: [
          {
            id: 'HOME-18',
            titre: 'Accéder aux sections du tableau de bord Achats selon son rôle',
            besoin:
              'Ne présenter à chaque utilisateur que les sections d’achat auxquelles son rôle donne droit (dashboard, suggestions, répartition, retours, bons divers).',
            fonctionnement:
              'Chaque section de la navigation verticale (tableau de bord, commandes & réceptions, répartition & transferts, retours fournisseurs, bons d’entrée diverses) n’apparaît que si le rôle de l’utilisateur y a explicitement droit ; les sections masquées ne sont ni visibles ni accessibles par URL directe.',
            etapes: ['Se connecter avec des utilisateurs de rôles différents', 'Comparer les sections visibles dans la navigation Achats'],
            resultatAttendu: 'Chaque utilisateur ne voit que les sections auxquelles son rôle donne explicitement droit.',
          },
          {
            id: 'HOME-19',
            titre: 'Consulter les indicateurs fusionnés Commandes + Réapprovisionnement (Semois)',
            besoin: 'Voir en un seul endroit l’état des commandes en cours et l’urgence du réapprovisionnement automatique.',
            fonctionnement:
              'La bande d’indicateurs combine les données du tableau de bord des commandes (commandes en attente, bons de livraison à réceptionner) avec celles du moteur SEMOIS (nombre de produits en rupture, nombre sous seuil VMM) ; chaque indicateur est cliquable et ouvre l’écran de traitement correspondant.',
            etapes: ['Ouvrir le tableau de bord Achats', 'Consulter la bande d’indicateurs fusionnée', 'Cliquer sur un indicateur'],
            resultatAttendu:
              'Chaque indicateur correspond aux données réelles des commandes et du calcul SEMOIS, et son clic ouvre le bon écran.',
          },
          {
            id: 'HOME-20',
            titre: 'Consulter la fraîcheur du calcul VMM et le forcer si besoin',
            besoin:
              'Savoir si les suggestions affichées reposent sur un calcul récent ou périmé, et pouvoir le rafraîchir sans attendre le prochain calcul planifié.',
            fonctionnement:
              'Un badge de fraîcheur indique depuis combien de temps la VMM (Vente Mensuelle Moyenne) a été recalculée ; une action dédiée permet de forcer un recalcul immédiat plutôt que d’attendre le prochain cycle automatique.',
            etapes: ['Ouvrir le tableau de bord Achats', 'Consulter le badge de fraîcheur VMM', 'Lancer "Recalculer VMM" si nécessaire'],
            resultatAttendu:
              'Le badge reflète l’ancienneté réelle du dernier calcul, et son recalcul forcé met à jour les suggestions en conséquence.',
          },
          {
            id: 'HOME-21',
            titre: 'Lancer une commande depuis les actions rapides du tableau de bord Achats',
            besoin:
              'Déclencher directement une commande des produits urgents ou une commande manuelle, sans naviguer jusqu’à l’écran dédié.',
            fonctionnement:
              'Le bouton "Commander les urgents" ouvre directement la liste des suggestions urgentes (rupture ou sous seuil de sécurité) ; le bouton "Nouvelle commande" ouvre la création manuelle.',
            etapes: ['Ouvrir le tableau de bord Achats', 'Cliquer sur "Commander les urgents" ou "Nouvelle commande"'],
            resultatAttendu:
              'Chaque bouton ouvre directement l’écran attendu (suggestions urgentes ou création manuelle), sans étape intermédiaire superflue.',
          },
        ],
      },
    ],
  },
  {
    id: 'ADM',
    nom: 'Administration & Sécurité',
    icone: 'fa-solid fa-gear',
    description: 'Utilisateurs, rôles, droits d’accès, navigation et paramétrage général.',
    fonctionnalites: [
      {
        nom: 'Connexion et session',
        acces: 'Écran de connexion, avant toute entrée dans l’application — et menu de l’utilisateur connecté pour la déconnexion.',
        description:
          'Le premier écran que voit tout utilisateur, et le seul qu’il voit avant d’être authentifié. Deux scénarios ajoutés au cahier en écrivant les parcours : la connexion n’y figurait pas, alors qu’elle conditionne tout le reste.',
        scenarios: [
          {
            id: 'ADM-15',
            titre: 'Se connecter à l’application',
            besoin: 'Ouvrir une session de travail nominative, à laquelle seront rattachées toutes les opérations effectuées.',
            fonctionnement:
              'L’authentification délivre un jeton JWT conservé par le navigateur ; l’application ouvre ensuite le tableau de bord correspondant au rôle de l’utilisateur. Des identifiants erronés donnent un message d’erreur explicite, sans préciser lequel des deux champs est en cause.',
            etapes: [
              'Saisir le nom d’utilisateur et le mot de passe',
              'Valider la connexion',
              'Arriver sur le tableau de bord de son profil',
            ],
            resultatAttendu:
              'La session est ouverte, le nom de l’utilisateur apparaît dans la barre de navigation et les menus affichés sont ceux de son rôle.',
          },
          {
            id: 'ADM-16',
            titre: 'Fermer sa session',
            besoin:
              'Libérer le poste sans laisser une session ouverte au comptoir — la traçabilité des ventes dépend du compte réellement connecté.',
            fonctionnement:
              'La déconnexion efface le jeton du navigateur et ramène à l’écran de connexion. Toute tentative d’atteindre une adresse de l’application après déconnexion y ramène également.',
            etapes: ['Ouvrir le menu de son compte dans la barre de navigation', 'Choisir « Déconnexion »'],
            resultatAttendu:
              'L’écran de connexion réapparaît et aucun écran métier n’est accessible tant qu’une nouvelle session n’est pas ouverte.',
          },
        ],
      },
      {
        nom: 'Utilisateurs — création, édition, suppression',
        accesCode: 'utilisateurs',
        scenarios: [
          {
            id: 'ADM-01',
            titre: 'Créer un utilisateur',
            besoin: 'Donner à un nouveau collaborateur un accès à l’application, limité à son poste.',
            fonctionnement:
              'Le formulaire exige le login, le nom, le prénom ET le rôle : un compte ne peut pas être créé sans droits, ce qui évite les comptes orphelins dont personne ne sait plus ce qu’ils autorisent. Le login n’est plus modifiable ensuite.',
            etapes: ['Renseigner le login, le nom et le prénom', 'Choisir le rôle qui définit ses droits', 'Enregistrer'],
            resultatAttendu:
              'L’utilisateur apparaît dans la liste avec son rôle et le statut actif ; il peut se connecter et n’accède qu’aux menus de ce rôle.',
          },
          {
            id: 'ADM-02',
            titre: 'Changer le rôle d’un utilisateur',
            besoin:
              'Suivre un changement de poste — un vendeur qui passe caissier — sans recréer de compte ni perdre l’historique de ses opérations.',
            fonctionnement:
              'Un utilisateur porte UN rôle, et c’est lui qui détermine, via l’arbre de navigation et les droits ABAC, les menus et actions dont il dispose. Le changement s’applique à sa prochaine connexion.',
            etapes: ['Ouvrir la fiche de l’utilisateur', 'Choisir son nouveau rôle', 'Enregistrer'],
            resultatAttendu: 'La liste des utilisateurs affiche le nouveau rôle, et l’intéressé n’accède plus qu’aux menus qu’il autorise.',
          },
          {
            id: 'ADM-03',
            titre: 'Modifier la fiche d’un utilisateur',
            besoin: 'Corriger les informations d’un utilisateur ou changer ses rôles suite à un changement de poste.',
            fonctionnement:
              'La modification s’applique immédiatement ; un changement de rôle est répercuté sur les accès dès la prochaine connexion.',
            etapes: ['Ouvrir la fiche utilisateur', 'Modifier les champs concernés', 'Enregistrer'],
            resultatAttendu: 'La fiche reflète la modification, et les nouveaux droits s’appliquent à la prochaine connexion.',
          },
          {
            id: 'ADM-04',
            titre: 'Supprimer un utilisateur',
            besoin: 'Retirer l’accès d’un collaborateur qui a quitté la pharmacie.',
            fonctionnement:
              'La suppression retire le compte ; les actions déjà effectuées par cet utilisateur (ventes, mouvements) restent tracées avec son identité historique.',
            etapes: ['Ouvrir la fiche utilisateur', 'Lancer la suppression'],
            resultatAttendu: 'L’utilisateur ne peut plus se connecter ; l’historique de ses actions passées reste consultable.',
          },
          {
            id: 'ADM-05',
            titre: 'Rechercher et lister les utilisateurs',
            besoin: 'Retrouver rapidement un utilisateur parmi tous les comptes de l’application.',
            fonctionnement: 'La liste peut être filtrée par login ou autres critères d’identification.',
            etapes: ['Ouvrir la liste des utilisateurs', 'Filtrer par critère'],
            resultatAttendu: 'Les résultats correspondent exactement au critère de recherche.',
          },
          {
            id: 'ADM-24',
            titre: 'Affecter un utilisateur à une unité de gestion',
            besoin:
              'Faire travailler quelqu’un à la parapharmacie, qui tient sa propre caisse et son propre stock, sans lui ouvrir ceux de l’officine.',
            fonctionnement:
              'Le champ « Magasin d’affectation » n’apparaît que si l’officine compte au moins une unité rattachée : ailleurs, il n’y a rien à choisir. La liste propose l’officine et ses unités de gestion, jamais un dépôt — on n’y saisit rien et il n’a pas de caisse. Le compte créé travaille dans son magasin : sa caisse, son stock et ses commandes y restent.',
            prerequis: 'Une unité de gestion rattachée à l’officine.',
            etapes: [
              'Ouvrir la liste des utilisateurs et demander un nouvel utilisateur',
              'Renseigner le login, le nom et le prénom',
              'Choisir le rôle, puis l’unité de gestion comme magasin d’affectation',
              'Enregistrer',
            ],
            resultatAttendu:
              'Le compte apparaît dans la liste, actif, et il est rattaché à l’unité de gestion : ses sessions de caisse et ses mouvements de stock s’y inscriront.',
          },
          {
            id: 'ADM-25',
            titre: 'Refuser le changement de magasin d’un caissier dont la caisse est ouverte',
            besoin:
              'Ne pas laisser une caisse ouverte dans un magasin que son caissier a quitté : personne ne saurait plus qui doit en faire le billetage.',
            fonctionnement:
              'Un compte se réaffecte — une personne peut passer de l’officine à la parapharmacie. Mais pas avec une caisse ouverte : l’enregistrement est refusé et le message demande le billetage d’abord. L’affectation reste inchangée tant que la caisse n’est pas close.',
            prerequis: 'Un caissier dont la caisse est ouverte, et une unité de gestion où l’affecter.',
            etapes: [
              'Ouvrir la fiche du caissier dont la caisse est ouverte',
              'Choisir un autre magasin d’affectation',
              'Tenter d’enregistrer',
            ],
            resultatAttendu: 'L’enregistrement est refusé, le message demande le billetage, et le caissier reste affecté à son magasin.',
          },
        ],
      },
      {
        nom: 'Rôles et privilèges (ABAC)',
        accesCode: 'nav-manager',
        description: 'Rôles et droits d’accès par action/menu.',
        scenarios: [
          {
            id: 'ADM-06',
            titre: 'Créer un rôle',
            besoin: 'Définir un nouveau profil métier (ex. "Responsable de rayon") avec ses propres droits.',
            fonctionnement:
              'Le rôle créé n’a par défaut aucun droit configuré ; tant qu’aucun menu/action ne lui est explicitement autorisé, tout lui est refusé.',
            etapes: ['Créer le rôle avec son nom', 'Enregistrer'],
            resultatAttendu: 'Le rôle est disponible pour être affecté à des utilisateurs et configuré avec des droits.',
          },
          {
            id: 'ADM-07',
            titre: 'Supprimer un rôle',
            besoin: 'Retirer un rôle devenu obsolète.',
            fonctionnement:
              'La suppression retire le rôle des rôles affectables ; les utilisateurs qui le portaient perdent les droits associés.',
            etapes: ['Ouvrir la liste des rôles', 'Supprimer le rôle'],
            resultatAttendu: 'Le rôle disparaît de la liste ; les utilisateurs qui le portaient perdent les accès qu’il donnait.',
          },
          {
            id: 'ADM-08',
            titre: 'Consulter les droits d’accès d’un rôle',
            besoin: 'Vérifier précisément à quels menus et actions un rôle donne accès, avant de l’affecter à un utilisateur.',
            fonctionnement:
              'La consultation liste, pour le rôle sélectionné, l’ensemble des items de navigation et actions qui lui sont explicitement autorisés.',
            etapes: ['Ouvrir le rôle', 'Consulter ses droits'],
            resultatAttendu: 'Les droits affichés correspondent exactement à ce qui est réellement configuré pour ce rôle.',
          },
          {
            id: 'ADM-09',
            titre: 'Restreindre une action sensible à un rôle donné',
            besoin: 'Empêcher certains rôles d’effectuer une action à risque (ex. annulation de vente) pour limiter les erreurs ou abus.',
            fonctionnement:
              'Le privilège d’action est retiré du rôle ciblé ; le bouton correspondant disparaît de l’interface pour ce rôle et l’appel API sous-jacent est également rejeté, même en cas de contournement de l’UI.',
            prerequis: 'Un privilège d’action existe (ex. annulation de vente).',
            etapes: ['Retirer le privilège au rôle testé', 'Se connecter avec un utilisateur de ce rôle', 'Tenter l’action restreinte'],
            resultatAttendu: 'L’action est refusée (bouton masqué ou accès API rejeté) pour un utilisateur non autorisé.',
          },
          {
            id: 'ADM-10',
            titre: 'Assigner un item de menu à un rôle',
            besoin: 'Donner à un rôle l’accès à un menu spécifique, action par action, plutôt que tout ou rien.',
            fonctionnement:
              'L’assignation crée le lien entre le rôle et l’item de navigation ; sans cette assignation explicite, le menu reste invisible pour ce rôle (refus par défaut du contrôle ABAC).',
            etapes: ['Ouvrir le gestionnaire de navigation', 'Assigner un item de menu au rôle'],
            resultatAttendu: 'Les utilisateurs du rôle voient désormais ce menu après reconnexion.',
          },
        ],
      },
      {
        nom: 'Gestion des menus & navigation',
        accesCode: 'nav-manager',
        description: 'Réorganisation des menus par rôle et personnelle.',
        scenarios: [
          {
            id: 'ADM-11',
            titre: 'Réorganiser ou masquer les menus pour un rôle (niveau admin)',
            besoin:
              'Adapter la navigation de chaque profil métier pour n’afficher que les menus pertinents, plutôt que de montrer toute l’application à tout le monde.',
            fonctionnement:
              'La configuration de navigation par rôle détermine quels menus/sous-menus apparaissent et dans quel ordre ; le changement est répercuté auprès des utilisateurs concernés dès leur prochaine connexion.',
            etapes: ['Ouvrir le gestionnaire de navigation', 'Modifier la visibilité/l’ordre d’un menu pour un rôle', 'Enregistrer'],
            resultatAttendu: 'Les utilisateurs du rôle concerné voient immédiatement la nouvelle organisation du menu après reconnexion.',
          },
          {
            id: 'ADM-12',
            titre: 'Réorganiser ses propres menus (personnalisation utilisateur)',
            besoin:
              'Permettre à chaque utilisateur d’adapter l’ordre de ses menus favoris à son usage personnel, sans affecter les autres utilisateurs du même rôle.',
            fonctionnement:
              'Le réordonnancement personnel ne modifie que l’affichage de l’utilisateur courant, indépendamment de la configuration par rôle.',
            etapes: ['Ouvrir ses propres réglages de menu', 'Réordonner les items', 'Enregistrer'],
            resultatAttendu:
              'Seul l’utilisateur ayant fait la modification voit le nouvel ordre ; les autres utilisateurs du même rôle ne sont pas affectés.',
            // Masqué : le réordonnancement PERSONNEL n'a pas d'interface. Le service front
            // expose `saveUserReorder` et le serveur `PUT /api/nav/reorder`, mais l'écran de
            // réorganisation (`app-nav-reorder`) n'appelle que la variante d'administration,
            // qui enregistre l'ordre du RÔLE. Seul ADM-11 est donc jouable aujourd'hui.
            hidden: true,
          },
          {
            id: 'ADM-17',
            titre: 'Renommer un menu et fixer le titre de sa barre d’outils',
            besoin:
              'Adapter le vocabulaire de l’application à celui de l’officine, sans toucher au code : ce qu’un menu s’appelle décide de la vitesse à laquelle on le trouve.',
            fonctionnement:
              "Chaque entrée de navigation porte deux libellés distincts : le LIBELLÉ, celui qui s'affiche dans le menu, et le TITRE LONG, celui qu'affichera la barre d'outils de l'écran ouvert. Le second ne concerne que les onglets — un menu ou une action n'ouvre pas de barre d'outils — et reprend le libellé tant qu'on ne l'a pas défini. Les deux se modifient sur place, dans la grille des autorisations, et l'enregistrement est immédiat.",
            prerequis: 'Être administrateur.',
            etapes: [
              'Ouvrir le gestionnaire de navigation et repérer l’entrée à renommer',
              'Modifier son libellé sur place',
              'Définir le titre long affiché par la barre d’outils de l’écran',
            ],
            resultatAttendu: 'Le menu porte son nouveau nom dans la navigation, et l’écran qu’il ouvre affiche le titre long défini.',
          },
          {
            id: 'ADM-18',
            titre: 'Désactiver un compte sans le supprimer',
            besoin:
              'Couper l’accès d’un collaborateur absent, en congé ou parti, sans effacer le compte auquel son historique de ventes est rattaché.',
            fonctionnement:
              "La désactivation est le geste réversible que la suppression n'est pas : le compte reste, ses ventes restent lisibles, mais la connexion est refusée. Deux garde-fous encadrent l'action — on ne peut pas désactiver le compte avec lequel on est connecté, ni celui de l'administrateur principal, dont la disparition fermerait l'application à tout le monde.",
            prerequis: 'Être administrateur.',
            etapes: [
              'Ouvrir la liste des utilisateurs et repérer un compte actif',
              'Le désactiver, puis constater son nouvel état',
              'Le réactiver',
            ],
            resultatAttendu: 'Le compte passe à « Inactif » et ne peut plus se connecter ; ses ventes passées restent attachées à son nom.',
          },
          {
            id: 'ADM-19',
            titre: 'Accorder ou révoquer toute une branche de menus d’un coup',
            besoin:
              'Ouvrir un module entier à un rôle sans cocher ses dizaines de sous-menus un par un — et pouvoir le refermer aussi vite.',
            fonctionnement:
              "Un menu qui a des enfants porte deux actions groupées : tout accorder, tout révoquer. Elles s'appliquent au menu ET à toute sa descendance, chaque ligne étant enregistrée pour elle-même. C'est le moyen normal d'ouvrir un module complet ; l'ajustement fin se fait ensuite ligne par ligne.",
            prerequis: 'Être administrateur, un rôle sélectionné.',
            etapes: ['Sélectionner le rôle et repérer un menu à plusieurs niveaux', 'Tout révoquer sur la branche, puis tout accorder'],
            resultatAttendu: 'Les droits du menu et de toute sa descendance basculent en une seule action.',
          },
        ],
      },
      {
        nom: 'Licence & abonnement',
        accesCode: 'gestion-licence',
        description:
          "Écran « Gérer ma licence » : état de l'abonnement, modules couverts, empreinte du poste, activation par fichier et historique.",
        version: '1.8.8',
        scenarios: [
          {
            id: 'ADM-20',
            titre: 'Consulter l’état de son abonnement et les modules couverts',
            besoin:
              'Savoir, sans appeler personne, jusqu’à quand l’officine est couverte et ce que son abonnement comprend — avant que l’échéance ne devienne un incident un matin d’ouverture.',
            fonctionnement:
              "L'écran « Gérer ma licence » affiche l'état en une pastille (active, bientôt expirée, expirée, absente), le type de licence, l'édition, l'officine licenciée et l'échéance avec le nombre de jours restants. En regard, la liste des MODULES SOUSCRITS : chaque module de l'application y figure, coché s'il est couvert, grisé sinon — un module non couvert n'est pas caché, il est montré comme non souscrit, ce qui rend la question « puis-je y accéder ? » lisible d'un coup d'œil. Cet écran reste atteignable même licence expirée : c'est la seule porte de sortie de l'officine.",
            prerequis: 'Aucun droit particulier pour la consultation de l’état.',
            etapes: [
              'Ouvrir « Gérer ma licence »',
              'Lire l’état, le type, l’officine licenciée et l’échéance',
              'Parcourir la liste des modules souscrits',
            ],
            resultatAttendu: 'L’échéance et les modules couverts sont lisibles sans intervention technique ni appel au revendeur.',
          },
          {
            id: 'ADM-21',
            titre: 'Relever l’empreinte du poste et transmettre sa demande d’activation',
            besoin:
              'Obtenir une licence exige d’identifier le poste : l’empreinte est ce que le revendeur attend, et la recopier à la main est le meilleur moyen de se tromper d’un caractère.',
            fonctionnement:
              "Le panneau « Identification du poste » affiche l'empreinte calculée pour cette installation. Deux boutons évitent la recopie : « Copier l'empreinte » met la seule empreinte dans le presse-papiers, « Copier la demande » y met la demande complète — officine et empreinte — prête à être collée dans un message. Quand les coordonnées de l'éditeur sont connues, un lien « Envoyer ma demande » ouvre le courriel déjà rempli.",
            prerequis: 'Disposer du privilège « Activer et renouveler la licence ».',
            etapes: ['Ouvrir « Gérer ma licence »', 'Lire l’empreinte du poste', 'Copier la demande complète pour l’envoyer au revendeur'],
            resultatAttendu: 'L’empreinte est transmise sans recopie manuelle, et la demande contient déjà l’officine concernée.',
          },
          {
            id: 'ADM-22',
            titre: 'Activer ou renouveler la licence avec le fichier reçu',
            besoin:
              'Mettre en service la licence reçue — première activation ou renouvellement annuel — sans intervention technique sur le serveur.',
            fonctionnement:
              "Le fichier .lic se dépose dans la zone prévue ou se choisit par le sélecteur ; le bouton « Activer » n'apparaît qu'une fois un fichier retenu. La licence est signée : un fichier altéré, destiné à une autre officine ou à un autre poste est REFUSÉ avec un message qui dit pourquoi, et l'abonnement en cours reste inchangé. Une activation réussie prend effet immédiatement, sans redémarrage.",
            prerequis: 'Disposer du privilège « Activer et renouveler la licence » et du fichier .lic reçu.',
            etapes: ['Ouvrir « Gérer ma licence »', 'Déposer ou choisir le fichier .lic reçu', 'Activer, et lire le nouvel état'],
            resultatAttendu:
              'La nouvelle échéance et les modules souscrits sont pris en compte immédiatement ; un fichier invalide est refusé sans altérer la licence en place.',
          },
          {
            id: 'ADM-23',
            titre: 'Consulter l’historique des activations et joindre son revendeur',
            besoin: 'Retrouver quand et par qui la licence a été activée, et savoir qui appeler quand quelque chose cloche.',
            fonctionnement:
              "L'HISTORIQUE journalise les événements de licence — activation, expiration, refus — avec leur date, leur détail et l'utilisateur à l'origine. Les coordonnées de support, alimentées par la licence elle-même, affichent téléphones, courriels et site : celles du revendeur quand un revendeur a vendu l'abonnement, celles de l'éditeur sinon. Elles voyagent avec la licence et n'ont pas à être ressaisies poste par poste.",
            prerequis: 'Disposer du privilège « Activer et renouveler la licence » pour l’historique.',
            etapes: [
              'Ouvrir « Gérer ma licence »',
              'Lire l’historique des événements de licence',
              'Relever les coordonnées du revendeur ou de l’éditeur',
            ],
            resultatAttendu:
              'L’historique des activations est consultable dans l’application, et les coordonnées du support sont disponibles au même endroit.',
          },
        ],
      },
      {
        nom: 'Paramétrage général',
        accesCode: 'parametres',
        scenarios: [
          {
            id: 'ADM-13',
            titre: 'Modifier la configuration de la structure (nom, préférences)',
            besoin:
              'Adapter certains éléments globaux de l’application (identité de la pharmacie, préférences d’affichage/impression) sans intervention technique.',
            fonctionnement:
              'Les paramètres modifiés sont relus par les écrans et documents qui les utilisent (ex. en-tête des tickets/factures imprimés), sans nécessiter de redémarrage.',
            etapes: ['Ouvrir les paramètres', 'Modifier une valeur', 'Enregistrer'],
            resultatAttendu: 'La modification est prise en compte immédiatement dans l’application (ex. sur les documents imprimés).',
          },
          {
            id: 'ADM-14',
            titre: 'Configurer les seuils et délais métier (budget commande, délais de retour/avoir, allocation de fond de caisse...)',
            besoin:
              'Ajuster les règles métier chiffrées utilisées dans plusieurs modules (achats, ventes, caisse) sans intervention technique.',
            fonctionnement:
              'Chaque paramètre (budget mensuel de commande, délai de retour client, délai de validité d’un avoir, seuil de variation de prix à la réception, fond de caisse automatique...) est relu en direct par les modules concernés dès sa modification.',
            etapes: ['Ouvrir les paramètres métier', 'Modifier un seuil ou un délai', 'Enregistrer'],
            resultatAttendu: 'Le nouveau seuil/délai est appliqué immédiatement par le module concerné, sans redémarrage.',
          },
        ],
      },
    ],
  },
  {
    id: 'DCA',
    nom: 'Retraitement du chiffre d’affaires',
    icone: 'fa-solid fa-percent',
    description:
      'Le chiffre d’affaires encaissé et le chiffre d’affaires à déclarer ne sont pas le même nombre. PharmaSmart rend l’écart EXPLICITE : ce qui sort de l’assiette est décidé par des règles nommées, journalisé ligne à ligne, et contrôlé avant transmission.',
    fonctionnalites: [
      {
        nom: 'Règles d’exclusion de l’assiette',
        accesCode: 'declaration-ca.exclusion-rayon',
        description: 'Ce qui ne doit pas entrer dans le chiffre d’affaires à déclarer, décidé une fois et appliqué partout.',
        scenarios: [
          {
            id: 'DCA-01',
            titre: 'Exclure un rayon du chiffre d’affaires à déclarer',
            besoin:
              'Sortir de l’assiette déclarée les ventes d’un rayon qui n’en relève pas — parapharmacie, dépôt-vente, produits relevant d’un autre régime.',
            fonctionnement:
              'L’exclusion porte sur le RAYON, donc sur tous les produits qui y sont rattachés, et suit les affectations : un produit déplacé dans un rayon exclu en sort du même coup.',
            etapes: ['Ouvrir l’onglet « Rayons »', 'Cocher le ou les rayons à exclure', 'Enregistrer'],
            resultatAttendu:
              'Les ventes des produits rattachés aux rayons exclus ne comptent plus dans le chiffre d’affaires à déclarer, et apparaissent dans le journal correspondant.',
          },
          {
            id: 'DCA-02',
            titre: 'Exclure un tiers payant du chiffre d’affaires à déclarer',
            besoin:
              'Sortir de l’assiette les ventes relevant d’un organisme dont le chiffre d’affaires est déclaré ailleurs, ou selon un autre régime.',
            fonctionnement:
              'L’exclusion sort la vente ENTIÈRE, part patient comprise : une vente relevant d’un tiers payant exclu ne compte plus du tout. C’est ce qui la distingue de l’exclusion d’unités gratuites, qui ne retire qu’une portion de la ligne.',
            etapes: ['Ouvrir l’onglet « Tiers-payants »', 'Cocher les organismes à exclure', 'Enregistrer'],
            resultatAttendu:
              'Les ventes des organismes exclus sortent entièrement de l’assiette et figurent dans le journal des ventes tiers payant exclues.',
          },
          {
            id: 'DCA-03',
            titre: 'Exclure les unités gratuites du chiffre d’affaires à déclarer',
            besoin:
              'Ne pas déclarer un chiffre d’affaires sur des unités qui n’ont rien rapporté : les UG accordées par le grossiste sont livrées, pas vendues.',
            fonctionnement:
              'Le réglage est global — un interrupteur, pas une liste. Il retire la seule PORTION gratuite de chaque ligne concernée ; le reste de la ligne demeure dans l’assiette.',
            etapes: ['Ouvrir l’onglet « Unités gratuites »', 'Activer ou désactiver l’exclusion'],
            resultatAttendu: 'Les unités gratuites sortent de l’assiette déclarée, le reste des lignes concernées y demeurant.',
          },
        ],
      },
      {
        nom: 'Journaux de ce qui a été écarté',
        accesCode: 'declaration-ca.journal-tp',
        description: 'Une exclusion qu’on ne peut pas relire ligne à ligne n’est pas justifiable. Trois journaux, un par règle.',
        scenarios: [
          {
            id: 'DCA-04',
            titre: 'Consulter les ventes tiers payant exclues de l’assiette',
            besoin:
              'Justifier l’écart entre encaissé et déclaré en montrant exactement quelles ventes ont été écartées, et au titre de quel organisme.',
            fonctionnement:
              'Le journal liste les ventes sorties de l’assiette parce qu’elles relèvent d’un tiers payant exclu, avec leur date, leur montant et l’organisme en cause.',
            etapes: ['Ouvrir l’onglet « Ventes tiers-payant exclues »', 'Choisir la période'],
            resultatAttendu: 'Le journal reprend exactement les ventes écartées au titre de l’exclusion de tiers payant sur la période.',
          },
          {
            id: 'DCA-05',
            titre: 'Consulter les unités gratuites sorties de l’assiette',
            besoin: 'Vérifier ce que l’exclusion des UG a réellement retiré, ligne par ligne.',
            fonctionnement:
              'Le journal montre les lignes dont la portion gratuite a été retirée. Le reste de la ligne demeure dans l’assiette : c’est un retrait PARTIEL, à la différence des deux autres règles.',
            etapes: ['Ouvrir l’onglet « Unités gratuites vendues »', 'Choisir la période'],
            resultatAttendu: 'Le journal reprend les lignes dont les unités gratuites ont été déduites, avec la quantité retirée.',
          },
          {
            id: 'DCA-06',
            titre: 'Consulter les ventes de produits de rayons exclus',
            besoin: 'Contrôler l’effet de l’exclusion de rayons, qui porte sur des produits et non sur des ventes.',
            fonctionnement:
              'Le journal liste les lignes sorties de l’assiette parce que leur produit relève d’un rayon exclu. Un produit changeant de rayon change donc de sort, ce que ce journal rend visible.',
            etapes: ['Ouvrir l’onglet « Produits de rayons exclus »', 'Choisir la période'],
            resultatAttendu: 'Le journal reprend les lignes écartées au titre de l’exclusion de rayons sur la période.',
          },
        ],
      },
      {
        nom: 'Ponction du chiffre d’affaires',
        accesCode: 'declaration-ca.ponction',
        description:
          'Réduire le chiffre d’affaires déclaré d’un montant décidé, réparti sur les ventes au comptant — simulé d’abord, historisé ensuite.',
        scenarios: [
          {
            id: 'DCA-07',
            titre: 'Mesurer l’assiette ponctionnable d’une période',
            besoin:
              'Savoir, avant toute décision, ce que la période contient de chiffre d’affaires réel, d’encaissements en espèces et d’assiette effectivement ponctionnable.',
            fonctionnement:
              'L’écran affiche le CA réel sans ordonnance, la part encaissée en espèces et l’assiette à TVA 0, puis en déduit un maximum ponctionnable. Un plafond par vente peut restreindre l’assiette : une ponction concentrée sur quelques ventes se remarquerait.',
            etapes: ['Ouvrir l’onglet « Ponction »', 'Choisir la période', 'Afficher le CA'],
            resultatAttendu: 'Les montants affichés correspondent aux ventes de la période, et le maximum ponctionnable en découle.',
          },
          {
            id: 'DCA-08',
            titre: 'Simuler une ponction avant de l’appliquer',
            besoin:
              'Voir l’effet exact d’un montant visé — combien de ventes touchées, quel taux moyen, quel chiffre d’affaires déclaré résultant — avant d’engager quoi que ce soit.',
            fonctionnement:
              'La simulation répartit l’objectif sur les ventes éligibles et rend un aperçu des premières ventes touchées, le montant réellement ponctionné, le taux moyen appliqué et le CA déclaré qui en résulte. Rien n’est écrit tant que la ponction n’est pas validée.',
            prerequis: 'Une période contenant des ventes au comptant.',
            etapes: ['Saisir l’objectif de ponction', 'Lancer la simulation', 'Lire l’aperçu et les totaux'],
            resultatAttendu:
              'La simulation rend un montant ponctionné, un taux moyen et un aperçu des ventes touchées, sans modifier aucune donnée.',
          },
          {
            id: 'DCA-09',
            titre: 'Valider une ponction',
            besoin: 'Appliquer la réduction simulée au chiffre d’affaires déclaré de la période.',
            fonctionnement:
              'La validation enregistre la ponction et son détail. Elle se distingue de la simulation en ceci qu’elle ÉCRIT : le chiffre d’affaires déclaré de la période s’en trouve durablement modifié, et l’opération figure à l’historique.',
            prerequis: 'Une simulation a été lancée sur la période.',
            etapes: ['Simuler la ponction', 'Valider la ponction'],
            resultatAttendu:
              'La ponction est enregistrée, le chiffre d’affaires déclaré de la période est réduit d’autant, et l’opération apparaît à l’historique.',
          },
          {
            id: 'DCA-10',
            titre: 'Consulter et annuler une ponction depuis l’historique',
            besoin:
              'Retrouver ce qui a été ponctionné, quand et pour quel montant — et revenir en arrière tant que la déclaration n’est pas transmise.',
            fonctionnement:
              'L’historique cumule, sur la période consultée, le chiffre d’affaires réel et le chiffre d’affaires déclaré : c’est la lecture qui donne l’écart d’ensemble. Chaque ponction reste annulable, ce qui restitue le chiffre d’affaires déclaré d’origine.',
            etapes: ['Ouvrir l’onglet « Historique des ponctions »', 'Choisir la période', 'Consulter le cumul réel et déclaré'],
            resultatAttendu:
              'L’historique reprend les ponctions de la période avec leurs montants, et le cumul réel/déclaré reflète leur effet.',
          },
        ],
      },
      {
        nom: 'États sur le chiffre d’affaires encaissé',
        accesCode: 'declaration-ca.balance-reelle',
        description: 'Les mêmes états que la comptabilité courante, mais calculés sur ce qui a réellement été encaissé.',
        scenarios: [
          {
            id: 'DCA-11',
            titre: 'Consulter la balance de caisse et le rapport TVA sur le CA encaissé',
            besoin: 'Disposer des états fiscaux sur la base réellement encaissée, et non sur le chiffre d’affaires facturé.',
            fonctionnement:
              'Trois états partagent cette base : la balance de caisse, le rapport de TVA et le tableau pharmacien. Ils reprennent les mêmes règles d’exclusion que le reste du module, de sorte qu’un état et un journal ne peuvent pas se contredire.',
            etapes: ['Ouvrir « Balance caisse (CA encaissé) »', 'Choisir la période', 'Consulter le rapport TVA correspondant'],
            resultatAttendu: 'Les états rendent des montants cohérents avec l’assiette déclarée de la période.',
          },
          {
            id: 'DCA-12',
            titre: 'Contrôler la cohérence avant de déclarer',
            besoin: 'S’assurer, avant transmission, que le chiffre d’affaires déclaré ne repose pas sur des données qui se contredisent.',
            fonctionnement:
              'Le contrôle vérifie que les lignes de vente, les ventes et les règlements disent la même chose — trois valeurs écrites séparément, que rien dans la base n’empêche de diverger. Il ne lit que des données et peut être rejoué autant de fois que nécessaire.',
            etapes: ['Ouvrir « Contrôle de cohérence »', 'Choisir la période', 'Lancer le contrôle'],
            resultatAttendu:
              'Le contrôle rend soit la confirmation que tous les invariants sont tenus, soit la liste nommée des anomalies à traiter avant de déclarer.',
            // Masqué : l'onglet « Contrôle de cohérence » est commenté dans le gabarit du
            // module — « pas ok pour le moment ». L'écran et son service existent, mais
            // aucune navigation n'y mène : le scénario n'est pas jouable tant que l'onglet
            // n'est pas rouvert.
            hidden: true,
          },
        ],
      },
    ],
  },
];
