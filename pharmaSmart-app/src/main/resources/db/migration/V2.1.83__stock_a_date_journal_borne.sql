-- Stock à date : ne plus relire tout le journal des mouvements.
--
-- La photographie horaire du stock du pilotage (pilotage_photographier_stock) et les écrans de stock à date passent
-- par fn_stock_valuation_bulk. Mesuré sur volume (MesurePilotageIntegrationTest), elle lisait les 628 000 mouvements
-- du journal pour n'en garder que ceux du jour, et triait une seconde fois tout le journal pour trouver le dernier
-- prix : un coût qui croissait avec l'ancienneté de l'officine. Aucun résultat ne change.
--
-- 1. fn_stock_quantites_at_time compare created_at à des bornes converties, et non la colonne convertie
--    (« it.created_at AT TIME ZONE 'UTC' > borne »). created_at est une heure UTC sans fuseau, et UTC n'a pas de
--    changement d'heure : « x AT TIME ZONE 'UTC' > b » équivaut exactement à « x > b AT TIME ZONE 'UTC' », infinity
--    compris. Une borne globale, la plus ancienne des bornes basses, est ajoutée : impliquée par la condition ligne à
--    ligne, elle ne retire rien, mais écarte les mouvements anciens dès la lecture au lieu de les joindre (300 → 100 ms
--    sur 628 000 mouvements). La même borne est reportée sur la clé de partition, transaction_date : PostgreSQL écarte
--    alors à l'exécution les partitions annuelles antérieures, et ne lit plus que l'année en cours au lieu de tout
--    l'historique. C'est exact parce que transaction_date n'est jamais antérieure à la date de created_at moins un
--    jour : le journal est en ajout seul ; le code Java fixe transaction_date au jour de création (LocalDate.now(),
--    heure locale, d'où le jour de marge face à created_at en UTC) et n'impose qu'un created_at plus ancien
--    (répartition, vente dépôt) ; la clôture d'inventaire et les reprises SQL écrivent created_at::date. Un index sur
--    created_at, lui, ne servirait pas : la borne n'étant connue qu'à l'exécution, PostgreSQL l'estime à un tiers des
--    lignes — un index BRIN essayé n'a jamais été pris.
-- 2. fn_stock_valuation_bulk cherche le dernier prix de chaque produit par l'index (storage_id, produit_id, created_at),
--    au lieu de trier tout le journal. Un produit immobile depuis deux ans garde son prix d'il y a deux ans : une borne
--    récente serait fausse ici, d'où la recherche par produit. Le dernier prix n'est cherché que pour les produits en
--    stock, les seuls que la fonction rend.
--
-- Mesuré sur 15 000 produits et 628 000 mouvements : valorisation à l'instant 870 → 300 ms, il y a six mois
-- 820 → 370 ms, photographie horaire du pilotage 1 050 → 410 ms ; résultats identiques ligne à ligne aux deux dates.

CREATE OR REPLACE FUNCTION fn_stock_quantites_at_time(
  p_at TIMESTAMPTZ,
  p_magasin_id INT DEFAULT NULL,
  p_produit_ids INT[] DEFAULT NULL
)
  RETURNS TABLE
          (
            produit_id INT,
            storage_id INT,
            qty_stock  INT,
            qty_ug     INT
          )
  LANGUAGE sql
  STABLE
AS
$$
WITH scope AS (SELECT sp.produit_id, sp.storage_id, sp.qty_stock, sp.qty_ug
               FROM stock_produit sp
                      JOIN storage s ON s.id = sp.storage_id
               WHERE (p_magasin_id IS NULL OR s.magasin_id = p_magasin_id)
                 AND (p_produit_ids IS NULL OR sp.produit_id = ANY (p_produit_ids))),
     photo_avant AS (SELECT DISTINCT ON (sn.produit_id, sn.storage_id) sn.produit_id, sn.storage_id, sn.qty_stock, sn.qty_ug,
                                                                       sn.snapshot_date
                     FROM stock_produit_snapshot sn
                            JOIN scope sc ON sc.produit_id = sn.produit_id AND sc.storage_id = sn.storage_id
                     WHERE sn.snapshot_date <= p_at
                     ORDER BY sn.produit_id, sn.storage_id, sn.snapshot_date DESC),
     photo_apres AS (SELECT DISTINCT ON (sn.produit_id, sn.storage_id) sn.produit_id, sn.storage_id, sn.qty_stock, sn.qty_ug,
                                                                       sn.snapshot_date
                     FROM stock_produit_snapshot sn
                            JOIN scope sc ON sc.produit_id = sn.produit_id AND sc.storage_id = sn.storage_id
                     WHERE sn.snapshot_date > p_at
                     ORDER BY sn.produit_id, sn.storage_id, sn.snapshot_date),
     ancre AS (SELECT sc.produit_id,
                      sc.storage_id,
                      COALESCE(av.qty_stock, ap.qty_stock, sc.qty_stock)                               AS qty_ancre,
                      COALESCE(av.qty_ug, ap.qty_ug, sc.qty_ug, 0)                                     AS qty_ug,
                      av.produit_id IS NOT NULL                                                        AS vers_l_avant,
                      COALESCE(av.snapshot_date, p_at)                                                 AS borne_basse,
                      CASE WHEN av.produit_id IS NOT NULL THEN p_at ELSE COALESCE(ap.snapshot_date, 'infinity') END AS borne_haute
               FROM scope sc
                      LEFT JOIN photo_avant av ON av.produit_id = sc.produit_id AND av.storage_id = sc.storage_id
                      LEFT JOIN photo_apres ap ON ap.produit_id = sc.produit_id AND ap.storage_id = sc.storage_id),
     deltas AS (SELECT a.produit_id, a.storage_id, SUM(it.quantity_after - it.quantity_befor) AS delta
                FROM ancre a
                       JOIN inventory_transaction it ON it.produit_id = a.produit_id AND it.storage_id = a.storage_id
                WHERE it.created_at > (a.borne_basse AT TIME ZONE 'UTC')
                  AND it.created_at <= (a.borne_haute AT TIME ZONE 'UTC')
                  AND it.created_at > ((SELECT min(b.borne_basse) FROM ancre b) AT TIME ZONE 'UTC')
                  -- Clé de partition : écarte à l'exécution les partitions des années antérieures (voir l'en-tête).
                  AND it.transaction_date >= ((SELECT min(b.borne_basse) FROM ancre b) AT TIME ZONE 'UTC')::date - 1
                GROUP BY a.produit_id, a.storage_id)
SELECT a.produit_id,
       a.storage_id,
       (a.qty_ancre + CASE WHEN a.vers_l_avant THEN 1 ELSE -1 END * COALESCE(d.delta, 0))::INT,
       a.qty_ug::INT
FROM ancre a
       LEFT JOIN deltas d ON d.produit_id = a.produit_id AND d.storage_id = a.storage_id;
$$;

CREATE OR REPLACE FUNCTION fn_stock_valuation_bulk(
  p_magasin_id INT,
  p_produit_ids INT[] DEFAULT NULL,
  p_at TIMESTAMPTZ DEFAULT NOW()
)
  RETURNS TABLE
          (
            produit_id   INT,
            storage_id   INT,
            qty_stock    INT,
            qty_ug       INT,
            prix_achat   INT,
            prix_vente   INT,
            valeur_achat BIGINT,
            valeur_vente BIGINT
          )
  LANGUAGE sql
  STABLE
AS
$$
WITH quantites AS (SELECT q.* FROM fn_stock_quantites_at_time(p_at, p_magasin_id, p_produit_ids) q),
     prix AS (SELECT q.produit_id,
                     q.storage_id,
                     q.qty_stock,
                     q.qty_ug,
                     COALESCE(dp.cost_amount, fp.prix_achat, 0)        AS prix_achat,
                     COALESCE(dp.regular_unit_price, fp.prix_uni, 0)   AS prix_vente
              FROM quantites q
                     JOIN produit p ON p.id = q.produit_id
                     LEFT JOIN fournisseur_produit fp ON fp.id = p.fournisseur_produit_principal_id
                     LEFT JOIN LATERAL (SELECT it.cost_amount, it.regular_unit_price
                                        FROM inventory_transaction it
                                        WHERE it.produit_id = q.produit_id
                                          AND it.storage_id = q.storage_id
                                          AND it.created_at <= (p_at AT TIME ZONE 'UTC')
                                        ORDER BY it.created_at DESC
                                        LIMIT 1) dp ON true
              WHERE q.qty_stock + q.qty_ug > 0)
SELECT produit_id,
       storage_id,
       qty_stock,
       qty_ug,
       prix_achat,
       prix_vente,
       ((qty_stock + qty_ug)::BIGINT * prix_achat),
       ((qty_stock + qty_ug)::BIGINT * prix_vente)
FROM prix;
$$;
