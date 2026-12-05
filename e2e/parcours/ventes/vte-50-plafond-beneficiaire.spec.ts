import { expect } from '@playwright/test';
import { ajouterAuPanier, assurerPanierVide, chercherProduit } from '../../src/actions';
import { executer } from '../../src/base-de-donnees';
import { scenario } from '../../src/scenario';

/**
 * Le plafond est ce qui distingue une prise en charge annoncée d'une prise en charge réelle.
 * L'organisme rembourse 70 % — jusqu'à un montant mensuel par bénéficiaire. Au-delà, la part
 * patient enfle sans que personne ne l'ait décidé au comptoir : c'est exactement le genre de
 * surprise qu'un manuel doit désamorcer.
 *
 * Le plafond ne dépend pas de la nature de la vente : le même calcul borne une assurance et un
 * carnet. Le parcours l'illustre sur une assurance, où le taux de 70 % rend visible ce que le
 * plafond change — la prise en charge cesse d'être une fraction de la vente pour devenir le
 * reliquat de droit, et les deux montants ne se confondent pas.
 *
 * Le parcours n'encaisse PAS : le plafonnement se lit avant la validation, et ne pas
 * finaliser laisse la consommation du bénéficiaire intacte — donc le parcours rejouable.
 */
scenario('VTE-50', async ({ etape, page }) => {
  // MOUSSA TRAORE (CNAM01-000098) a déjà consommé une bonne part de son plafond mensuel.
  // Le matricule, et non le nom : cinq assurés se prénomment MOUSSA.
  const matricule = 'CNAM01-000098';
  const produit = 'DOLIPRANE ADULTES 1000';
  // Le numéro de bon doit être UNIQUE par client : l'application refuse un bon déjà
  // employé (« numBonAlreadyUse »). Un numéro figé rendrait le parcours jouable une
  // seule fois, jusqu'à la prochaine restauration de l'instantané.
  const numeroBon = 'BON' + Date.now().toString().slice(-9);
  const modale = page.locator('.modal-content');
  const contenu = page.locator('#main-content');
  const lignes = page.locator('tbody tr').filter({ visible: true });

  // La consommation de l'assuré est remise à zéro par toute facture définitive de son organisme
  // (règle de ConsommationPlafondService) : les parcours de facturation l'effaçaient d'une campagne à
  // l'autre. On repose la valeur de 13b_plafonds.sql avant de lire le plafond.
  executer(`UPDATE client_tiers_payant SET conso_mensuelle = 35000 WHERE num = '${matricule}'`);

  await etape(1, async () => {
    await assurerPanierVide(page);
    await page.goto('/sales-home');
    await expect(page.locator('#produitbox')).toBeVisible();
    await page.getByRole('tab', { name: /Assurance/ }).click();
    const recherche = page.getByPlaceholder('Rechercher un client assuré');
    await recherche.fill('TRAORE');
    await recherche.press('Enter');
    await expect(modale).toContainText('CLIENTS ASSURÉS');
    await modale.locator('tbody tr').filter({ hasText: matricule }).first().dblclick();
    await expect(modale).toBeHidden();
    await expect(contenu).toContainText(matricule);
    // Rien ici n'annonce que le droit est presque épuisé : le taux affiché reste celui du
    // contrat. C'est la vente qui le révélera.
  });

  await etape(2, async () => {
    // Le numéro de bon, puis la vente : `Entrée` sur le dernier bon enchaîne sur la
    // recherche produit.
    const bon = page.getByPlaceholder('Numéro de bon');
    await bon.click();
    await bon.pressSequentially(numeroBon, { delay: 25 });
    await bon.press('Enter');
    await expect(page.locator('#produitbox')).toBeFocused();
    await chercherProduit(page, produit);
    await ajouterAuPanier(page, '3');
    await expect(lignes.first()).toContainText(produit);
    await expect(contenu).toContainText('25 740');
  });

  await etape(3, async () => {
    // Sans plafond, l'organisme prendrait 70 % de 25 740, soit 18 018. Mais CNAM plafonne
    // chaque bénéficiaire à 50 000 par mois et celui-ci en a déjà consommé 35 000 : il ne lui
    // reste que 15 000 de droit, et c'est ce montant, et lui seul, qui est pris en charge.
    // Ces chiffres sont FIGÉS par 13b_plafonds.sql pour rester citables dans le manuel.
    await expect(contenu).toContainText('15 000');
    // L'assertion qui porte le scénario : le taux ne s'applique plus. Une prise en charge
    // réduite d'une fraction aurait donné 18 018 ; le plafond, lui, donne le reliquat.
    await expect(contenu).not.toContainText('18 018');
    // Et la différence retombe sur le patient : 25 740 − 15 000 = 10 740.
    await expect(contenu).toContainText('10 740');
  });

  await etape(4, async () => {
    // L'application ne se contente pas de calculer : elle DIT qu'elle a plafonné, et de
    // combien. Sans ce message, le caissier croirait à une erreur de taux.
    //
    // Le message nomme l'organisme par son libellé LONG et cite le montant PRIS EN CHARGE,
    // pas celui qui a été retiré. La nuance compte au comptoir : le caissier annonce ce que
    // l'organisme couvre, le client déduit le reste.
    await expect(contenu).toContainText(/plafonné à\s*15\s?000/i);
    await expect(contenu).toContainText('ASSURANCE MALADIE');
  });

  // ── Remise en état : la vente est abandonnée, la consommation du bénéficiaire inchangée. ──
  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect(modale).toBeVisible();
  await modale.getByRole('button', { name: 'Oui' }).click();
});
