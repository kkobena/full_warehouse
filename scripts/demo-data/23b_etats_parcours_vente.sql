-- ============================================================================
-- 23b_etats_parcours_vente.sql — États de stock NOMMÉS par les parcours de vente
--
-- Certains parcours ne vendent pas « un produit » : ils vendent un produit DANS UN ÉTAT de stock
-- précis, et c'est cet état qu'ils montrent. Tiré du hasard du chargement (« un produit sur
-- cinq » en réserve, ventes de démonstration qui puisent dans le rayon), l'état changeait d'un
-- rechargement à l'autre, et le parcours échouait sans rien dire du code :
--
--   produit                         rayon     réserve   parcours
--   ALLOPURINOL BIOGARAN 200 mg     5         ≥ 20      VTE-42 : 15 demandés → transfert proposé
--   COTON HYDROPHILE 100G           4         0         VTE-49 : 6 demandés → 4 servis, avoir de 2
--   ATORVASTATINE VIATRIS 80 mg     ≥ 20                VTE-62, VTE-03 : deux boîtes et plus
--   VASELINE PURE 250ML             ≥ 10                VTE-65 : la tuile favorite se vend d'un clic
--   ITRACONAZOLE TEVA 100 mg (boîte) ≥ 5                VTE-43 : le déconditionnement a de quoi ouvrir
--   ITRACONAZOLE TEVA … - UNITE               0         VTE-43 : le manque se comble par une boîte ouverte
--   DOLIPRANE 500 mg, gélule        ≥ 100     0         VTE-41 : 9 999 demandés → « Stock insuffisant »
--
-- Une RÉSERVE vide, pour VTE-41 et VTE-43 : dès qu'il y a de la réserve, l'écran propose un transfert
-- réserve → rayon avant tout (SalesLineServiceImpl.getCurrentStockQuantity), au lieu du forçage ou
-- du déconditionnement que ces parcours montrent. Le DOLIPRANE (produit vedette, rayon : 07_stock.sql)
-- est pour cela écarté des favoris, qui reçoivent une réserve de 17c ; l'unité d'ITRACONAZOLE peut en
-- recevoir une du tirage « un produit sur cinq ».
--
-- Il passe APRÈS tout ce qui touche au stock (ventes, inventaires, répartitions, réassort) et
-- AVANT 24_mouvements, qui reconstruit le journal à rebours depuis le stock courant : l'historique
-- des produits concernés retombe donc sur l'état posé ici, comme pour tous les autres.
--
-- La comptabilité à deux niveaux est respectée : pour un produit suivi par lot, on crédite un
-- lot et son emplacement, on débite des emplacements (supprimés à zéro, lot SOLD s'il est épuisé).
-- ============================================================================

\i _header.sql

\echo '>> 23b_etats_parcours_vente : états de stock nommés par les parcours de vente'

-- Ramène le stock d'un produit, dans un stockage de l'officine, entre p_min et p_max.
CREATE OR REPLACE FUNCTION pg_temp.poser_stock(p_libelle text, p_type_stockage text,
                                               p_min int, p_max int DEFAULT NULL)
RETURNS void AS $$
DECLARE
    v_produit  produit%ROWTYPE;
    v_storage  bigint;
    v_actuel   int;
    v_ecart    int;
    v_lot      bigint;
    v_empl     record;
    v_pris     int;
BEGIN
    -- La boîte d'abord ; une unité de détail (« … - UNITE ») se désigne par son libellé complet.
    SELECT * INTO v_produit FROM produit
     WHERE libelle LIKE p_libelle || '%'
     ORDER BY (type_produit = 'PACKAGE') DESC, libelle LIMIT 1;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Parcours : produit « % » absent du catalogue', p_libelle;
    END IF;
    SELECT id INTO v_storage FROM storage
     WHERE storage_type = p_type_stockage AND magasin_id = 1 LIMIT 1;

    -- Rien à poser, rien à retirer : pas de ligne de stock vide créée pour l'occasion.
    IF p_min = 0 AND NOT EXISTS (SELECT 1 FROM stock_produit
                                  WHERE produit_id = v_produit.id AND storage_id = v_storage) THEN
        RAISE NOTICE '   % (%) : aucune ligne de stock — déjà dans l''état voulu', v_produit.libelle, p_type_stockage;
        RETURN;
    END IF;

    -- La ligne de stock, si elle manque (une réserve jamais alimentée).
    INSERT INTO stock_produit (produit_id, storage_id, qty_stock, qty_virtual, qty_ug,
                               seuil_mini, stock_maxi, stock_reassort, version,
                               last_modified_by, created_at, updated_at)
    SELECT v_produit.id, v_storage, 0, 0, 0, 0, 0, 0, 0, 'system',
           NOW() - (INTERVAL '1 day' * (pg_temp.horizon() + 40)), NOW()
     WHERE NOT EXISTS (SELECT 1 FROM stock_produit
                        WHERE produit_id = v_produit.id AND storage_id = v_storage);

    SELECT qty_stock INTO v_actuel FROM stock_produit
     WHERE produit_id = v_produit.id AND storage_id = v_storage;

    v_ecart := CASE WHEN v_actuel < p_min THEN p_min - v_actuel
                    WHEN p_max IS NOT NULL AND v_actuel > p_max THEN p_max - v_actuel
                    ELSE 0 END;
    IF v_ecart = 0 THEN
        RAISE NOTICE '   % (%) : % — déjà dans l''état voulu', v_produit.libelle, p_type_stockage, v_actuel;
        RETURN;
    END IF;

    IF v_produit.gestion_lot AND v_ecart > 0 THEN
        -- Un lot reçu il y a peu, dont une partie est déjà sortie : un lot entièrement présent en
        -- réserve, sans passage par le rayon, serait une entrée directe que l'application interdit.
        INSERT INTO lot (num_lot, produit_id, quantity, current_quantity, quantity_received_ug,
                         prixachat, prixunit, expiry_date, manufacturing_date, statut,
                         created_date, updated)
        VALUES ('LPARC' || left(p_type_stockage, 1) || lpad(v_produit.id::text, 5, '0'),
                v_produit.id, v_ecart + 6, v_ecart, 0,
                v_produit.cost_amount, v_produit.regular_unit_price,
                CURRENT_DATE + 540, CURRENT_DATE - 190, 'AVAILABLE',
                NOW() - INTERVAL '25 days', NOW() - INTERVAL '25 days')
        RETURNING id INTO v_lot;
        INSERT INTO lot_stock_location (lot_id, storage_id, qty, updated_at)
        VALUES (v_lot, v_storage, v_ecart, NOW());
    ELSIF v_produit.gestion_lot THEN
        -- Débit des emplacements, lots disponibles d'abord, le plus lointain à péremption en
        -- premier (ce qui reste est ce que la FEFO aurait servi en dernier).
        v_pris := 0;
        FOR v_empl IN
            SELECT lsl.id, lsl.lot_id, lsl.qty
              FROM lot_stock_location lsl JOIN lot l ON l.id = lsl.lot_id
             WHERE l.produit_id = v_produit.id AND lsl.storage_id = v_storage
             ORDER BY (l.statut = 'AVAILABLE') DESC, l.expiry_date DESC NULLS LAST, lsl.id
        LOOP
            EXIT WHEN v_pris >= -v_ecart;
            DECLARE v_qte int := LEAST(v_empl.qty, -v_ecart - v_pris);
            BEGIN
                UPDATE lot_stock_location SET qty = qty - v_qte, updated_at = NOW() WHERE id = v_empl.id;
                UPDATE lot SET current_quantity = current_quantity - v_qte, updated = NOW()
                 WHERE id = v_empl.lot_id;
                v_pris := v_pris + v_qte;
            END;
        END LOOP;
        IF v_pris < -v_ecart THEN
            RAISE EXCEPTION 'Parcours : % (%) — emplacements insuffisants pour descendre à %',
                v_produit.libelle, p_type_stockage, p_max;
        END IF;
        DELETE FROM lot_stock_location WHERE qty <= 0;
        UPDATE lot SET statut = 'SOLD', updated = NOW()
         WHERE produit_id = v_produit.id AND current_quantity = 0 AND statut <> 'SOLD';
    END IF;

    UPDATE stock_produit
       SET qty_stock = qty_stock + v_ecart,
           qty_virtual = qty_virtual + v_ecart,
           updated_at = NOW()
     WHERE produit_id = v_produit.id AND storage_id = v_storage;

    RAISE NOTICE '   % (%) : % → %', v_produit.libelle, p_type_stockage, v_actuel, v_actuel + v_ecart;
END $$ LANGUAGE plpgsql;

SELECT pg_temp.poser_stock('ALLOPURINOL BIOGARAN 200 mg', 'PRINCIPAL',    5, 5);
SELECT pg_temp.poser_stock('ALLOPURINOL BIOGARAN 200 mg', 'SAFETY_STOCK', 20);
SELECT pg_temp.poser_stock('COTON HYDROPHILE 100G',       'PRINCIPAL',    4, 4);
SELECT pg_temp.poser_stock('COTON HYDROPHILE 100G',       'SAFETY_STOCK', 0, 0);
SELECT pg_temp.poser_stock('ATORVASTATINE VIATRIS SANTE 80 mg', 'PRINCIPAL', 20);
SELECT pg_temp.poser_stock('VASELINE PURE 250ML',         'PRINCIPAL',   10);
SELECT pg_temp.poser_stock('ITRACONAZOLE TEVA 100 mg, gélule', 'PRINCIPAL', 5);
SELECT pg_temp.poser_stock('ITRACONAZOLE TEVA 100 mg, gélule - UNITE', 'SAFETY_STOCK', 0, 0);
SELECT pg_temp.poser_stock('DOLIPRANE 500 mg, gélule',    'SAFETY_STOCK', 0, 0);

DROP FUNCTION pg_temp.poser_stock(text, text, int, int);

-- La suggestion de réassort ouverte (17c) a été bâtie sur les réserves d'avant : une réserve vidée
-- ici ne couvre plus sa ligne. On la ramène à ce que la réserve contient, et on la retire si
-- elle n'a plus rien à transférer.
DELETE FROM ligne_reassort lr
 USING suggestion_reassort s, stock_produit o
 WHERE s.id = lr.reassort_id AND s.type_reassort = 'RAYON' AND s.statut = 'OPEN'
   AND o.id = lr.stock_src_produit_id AND o.qty_stock + o.qty_ug <= 0;
UPDATE ligne_reassort lr
   SET quantity = o.qty_stock + o.qty_ug
  FROM suggestion_reassort s, stock_produit o
 WHERE s.id = lr.reassort_id AND s.type_reassort = 'RAYON' AND s.statut = 'OPEN'
   AND o.id = lr.stock_src_produit_id AND lr.quantity > o.qty_stock + o.qty_ug;
