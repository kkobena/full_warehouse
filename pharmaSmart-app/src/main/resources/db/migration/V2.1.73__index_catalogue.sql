
create index if not exists produit_libelle_prefixe_idx on produit (lower(libelle) text_pattern_ops);
create index if not exists produit_code_ean_labo_prefixe_idx on produit (upper(code_ean_labo) text_pattern_ops);
create index if not exists fournisseur_produit_code_cip_prefixe_idx
    on fournisseur_produit (upper(code_cip) text_pattern_ops);
create index if not exists fournisseur_produit_code_ean_prefixe_idx
    on fournisseur_produit (upper(code_ean) text_pattern_ops);
create index if not exists produit_code_alias_code_prefixe_idx on produit_code_alias (upper(code) text_pattern_ops);

-- 2. État des produits
create index if not exists order_line_fournisseur_produit_idx on order_line (fournisseur_produit_id);
create index if not exists suggestion_line_fournisseur_produit_idx on suggestion_line (fournisseur_produit_id);

-- 3. Clés étrangères du catalogue
create index if not exists stock_produit_produit_idx on stock_produit (produit_id);
create index if not exists rayon_produit_rayon_idx on rayon_produit (rayon_id);
create index if not exists fournisseur_produit_fournisseur_idx on fournisseur_produit (fournisseur_id);
create index if not exists lot_produit_idx on lot (produit_id);
create index if not exists produit_code_alias_produit_idx on produit_code_alias (produit_id);
create index if not exists produit_parent_idx on produit (parent_id) where parent_id is not null;
create index if not exists produit_famille_idx on produit (famille_id);
create index if not exists produit_laboratoire_idx on produit (laboratoire_id) where laboratoire_id is not null;

-- 5. Index sans usage
drop index if exists status_index;
drop index if exists idx_produit_status;
drop index if exists libelle_index;
drop index if exists code_cip_index;

-- 1 (suite). search_produits_json : corps de V2.1.54, pré-filtré par les candidats
create or replace function search_produits_json(qtext text, magasin integer,
                                                limit_result integer DEFAULT 10) returns jsonb
  language plpgsql
as
$$
DECLARE
  resultat jsonb;
BEGIN
  EXECUTE $requete$
WITH q AS (SELECT $1::text AS query),
       -- Les produits candidats, chacun par un index : la recherche par code (code CIP, EAN, EAN labo, alias)
       -- ou par début de libellé. Le filtre d'origine, plus bas, reste entier : ce n'est qu'un pré-filtre.
       candidats AS (SELECT pf.produit_id FROM fournisseur_produit pf
                     WHERE left($1, 1) ~ '[0-9]' AND upper(pf.code_cip) LIKE upper($1) || '%'
                     UNION
                     SELECT pf.produit_id FROM fournisseur_produit pf
                     WHERE left($1, 1) ~ '[0-9]' AND upper(pf.code_ean) LIKE upper($1) || '%'
                     UNION
                     SELECT p.id FROM produit p
                     WHERE left($1, 1) ~ '[0-9]' AND upper(p.code_ean_labo) LIKE upper($1) || '%'
                     UNION
                     SELECT a.produit_id FROM produit_code_alias a
                     WHERE left($1, 1) ~ '[0-9]' AND upper(a.code) LIKE upper($1) || '%'
                     UNION
                     SELECT p.id FROM produit p
                     WHERE left($1, 1) ~ '[A-Za-z]' AND lower(p.libelle) LIKE lower($1) || '%')
          SELECT jsonb_agg(result)
          FROM (SELECT p.id,
                       p.fournisseur_produit_principal_id AS codecipprincipalid,
                       p.libelle,
                       p.code_ean_labo                    AS codeeanlabo,
                       p.parent_id                        AS parentid,
                       p.item_qty                         AS itemqty,
                       p.deconditionnable,
                       t.taux                             AS vatrate,
                       p.regular_unit_price               AS regularunitprice,
                       p.cost_amount                      AS costamount,
                       jsonb_agg(
                         jsonb_build_object(
                           'id', pf.id,
                           'codeCip', pf.code_cip,
                           'codeEan', pf.code_ean,
                           'prixUni', pf.prix_uni,
                           'prixAchat', pf.prix_achat
                         )
                       )                                  AS fournisseurs,
                       -- score composite basé uniquement sur les codes
                       MAX(
                         CASE
                           WHEN left(q.query, 1) ~ '[0-9]' AND
                                (upper(pf.code_cip) = upper(q.query) OR
                                 upper(pf.code_ean) = upper(q.query) OR
                                 upper(p.code_ean_labo) = upper(q.query) OR
                                 EXISTS (SELECT 1
                                         FROM produit_code_alias a
                                         WHERE a.produit_id = p.id
                                           AND upper(a.code) = upper(q.query))) THEN 1000
                           WHEN left(q.query, 1) ~ '[0-9]' AND
                                (upper(pf.code_cip) LIKE upper(q.query) || '%' OR
                                 upper(pf.code_ean) LIKE upper(q.query) || '%' OR
                                 upper(p.code_ean_labo) LIKE upper(q.query) || '%' OR
                                 EXISTS (SELECT 1
                                         FROM produit_code_alias a
                                         WHERE a.produit_id = p.id
                                           AND upper(a.code) LIKE upper(q.query) || '%'))
                             THEN 500
                           ELSE 0
                           END
                       )                                  AS score,
                       -- rayons
                       (SELECT jsonb_agg(
                                 jsonb_build_object(
                                   'code', r.code,
                                   'libelle', r.libelle
                                 )
                                 ORDER BY r.libelle
                               )
                        FROM rayon_produit rp
                               JOIN rayon r ON rp.rayon_id = r.id
                        WHERE rp.produit_id = p.id)       AS rayons,
                       -- stocks
                       (SELECT jsonb_agg(
                                 jsonb_build_object(
                                   'quantite', sp.qty_stock,
                                   'qteUg', sp.qty_ug,
                                   'storage', sp.storage_id,
                                   'storageType', s.storage_type,
                                   'stockReassort', sp.stock_reassort,
                                   'seuilMini', sp.seuil_mini
                                 )
                                 ORDER BY sp.id
                               )
                        FROM stock_produit sp
                               join storage s on sp.storage_id = s.id
                        WHERE sp.produit_id = p.id
                          AND s.magasin_id = $2)     AS stocks,
                       -- forme galénique, molécules (DCI) et dosages : de quoi reconnaître le bon produit sans le connaître par cœur
                       (SELECT fm.libelle FROM form_produit fm WHERE fm.id = p.forme_id)                       AS forme,
                       (SELECT string_agg(d.libelle, ' + ' ORDER BY pd.rang)
                        FROM produit_dci pd
                               JOIN dci d ON d.id = pd.dci_id
                        WHERE pd.produit_id = p.id)                                                          AS dci,
                       (SELECT string_agg(trim_scale(pd.dosage_valeur)::text || ' ' || pd.dosage_unite, ' + ' ORDER BY pd.rang)
                        FROM produit_dci pd
                        WHERE pd.produit_id = p.id
                          AND pd.dosage_valeur IS NOT NULL)                                                  AS dosage,
                       -- princeps ou générique, d'après le rapprochement avec le référentiel (accepté d'office ou validé)
                       (SELECT s.type_generique
                        FROM produit_ref_specialite r
                               JOIN ref_specialite s ON s.cis = r.cis
                        WHERE r.produit_id = p.id
                          AND r.decision IN ('AUTO', 'VALIDE')
                          AND s.type_generique IS NOT NULL)                                                  AS typegenerique,
                       p.statut_legal                                                                        AS statutlegal,
                       -- lot en stock le plus proche de sa péremption, s'il est périmé ou proche de l'être
                       -- (seuil : APP_EXPIRY_ALERT_DAYS_BEFORE, 90 jours par défaut) : c'est le lot qui porte la date
                       (SELECT l.num_lot
                        FROM lot l
                        WHERE l.produit_id = p.id
                          AND l.current_quantity > 0
                          AND l.statut = 'AVAILABLE'
                          AND l.expiry_date <= CURRENT_DATE + COALESCE(
                            (SELECT NULLIF(c.value, '')::int FROM app_configuration c
                             WHERE c.name = 'APP_EXPIRY_ALERT_DAYS_BEFORE'), 90)
                        ORDER BY l.expiry_date, l.id
                        LIMIT 1)                                          AS peremptionlot,
                       (SELECT to_char(l.expiry_date, 'YYYY-MM-DD')
                        FROM lot l
                        WHERE l.produit_id = p.id
                          AND l.current_quantity > 0
                          AND l.statut = 'AVAILABLE'
                          AND l.expiry_date <= CURRENT_DATE + COALESCE(
                            (SELECT NULLIF(c.value, '')::int FROM app_configuration c
                             WHERE c.name = 'APP_EXPIRY_ALERT_DAYS_BEFORE'), 90)
                        ORDER BY l.expiry_date, l.id
                        LIMIT 1)               AS peremptiondate
                FROM produit p
                       LEFT JOIN fournisseur_produit pf ON pf.produit_id = p.id
                       LEFT JOIN tva t ON p.tva_id = t.id
                       CROSS JOIN q
                WHERE p.id IN (SELECT produit_id FROM candidats)
                  AND (
                   -- Commence par un chiffre → recherche par code
                  (left(q.query, 1) ~ '[0-9]' AND
                   (upper(pf.code_cip) LIKE upper(q.query) || '%' OR
                    upper(pf.code_ean) LIKE upper(q.query) || '%' OR
                    upper(p.code_ean_labo) LIKE upper(q.query) || '%' OR
                    EXISTS (SELECT 1
                            FROM produit_code_alias a
                            WHERE a.produit_id = p.id
                              AND upper(a.code) LIKE upper(q.query) || '%')))
                   -- Commence par une lettre → recherche par libellé
                   OR (left(q.query, 1) ~ '[A-Za-z]' AND
                       lower(p.libelle) LIKE lower(q.query) || '%')
                  )
                GROUP BY p.id, p.libelle, p.code_ean_labo, p.fournisseur_produit_principal_id,
                         t.taux, p.regular_unit_price, p.cost_amount
                ORDER BY p.libelle
                LIMIT $3) result
  $requete$
  INTO resultat
  USING unaccent(qtext)::text, magasin, limit_result;
  RETURN resultat;
END;
$$;

-- 4 (suite). Couverture de stock en jours, pour quelques produits : formule de v_stock_rotation (V1.3.5)
create or replace function couverture_stock_produits(produit_ids integer[])
  returns table (produit_id integer, couverture_stock_jours numeric)
  language sql
  stable
as
$$
-- La vente de chaque ligne est lue par sa clé primaire : sans le OFFSET 0, qui empêche d'aplatir la sous-requête,
-- le planificateur préfère parcourir toutes les ventes de l'année pour quelques centaines de lignes.
WITH ventes AS (SELECT sl.produit_id, SUM(sl.quantity_requested) AS qte_12m
                FROM sales_line sl
                       CROSS JOIN LATERAL (SELECT 1
                                           FROM sales s
                                           WHERE s.id = sl.sales_id
                                             AND s.sale_date = sl.sales_sale_date
                                             AND s.statut = 'CLOSED'
                                             AND s.canceled = false
                                             AND s.ca = 'CA'
                                           OFFSET 0) s
                WHERE sl.produit_id = ANY (produit_ids)
                  AND sl.sales_sale_date >= CURRENT_DATE - INTERVAL '12 months'
                GROUP BY sl.produit_id),
     stocks AS (SELECT sp.produit_id, GREATEST(COALESCE(SUM(sp.qty_stock + sp.qty_ug), 0), 0) AS quantite
                FROM stock_produit sp
                WHERE sp.produit_id = ANY (produit_ids)
                GROUP BY sp.produit_id)
SELECT p.id,
       CASE
         WHEN COALESCE(v.qte_12m, 0) = 0 THEN NULL
         WHEN COALESCE(st.quantite, 0) = 0 THEN NULL
         ELSE LEAST(ROUND(st.quantite * 30.0 / NULLIF(v.qte_12m / 12.0, 0), 0), 9999)
         END
FROM produit p
       LEFT JOIN stocks st ON st.produit_id = p.id
       LEFT JOIN ventes v ON v.produit_id = p.id
WHERE p.id = ANY (produit_ids)
  AND p.status = 'ENABLE'
  AND p.type_produit <> 'DETAIL'
$$;
