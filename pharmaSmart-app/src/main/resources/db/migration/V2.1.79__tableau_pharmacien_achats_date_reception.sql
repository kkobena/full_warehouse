-- V2.1.79 — Tableau pharmacien : les achats comptés à leur date de réception
--
-- Les deux fonctions des achats du tableau pharmacien retenaient les bons par leur date de commande, qui est la date
-- de création du bon : un bon préparé en janvier et envoyé, puis reçu, en février comptait en janvier. La vue
-- mensuelle les rangeait de plus au mois de leur dernière modification (updated_at), si bien qu'un mois ne valait
-- pas la somme de ses jours. Un achat compte désormais à la date de réception du bon (la date du bon de livraison),
-- par jour comme par mois. Un bon sans date de réception n'est pas un achat reçu : il n'y figure pas.
--
-- La table est partitionnée par date de commande, et un bon n'est jamais livré avant sa création : il est reçu
-- dans les douze mois qui la suivent. La date de commande est donc bornée à [début de la période - 12 mois, fin de
-- la période], ce qui écarte les autres partitions. Dans celles qui restent, un index sur la date de réception
-- évite de lire la table en entier.

CREATE INDEX IF NOT EXISTS idx_commande_receipt_date
    ON commande (receipt_date, order_status);

CREATE OR REPLACE FUNCTION tableau_pharmacien_commandes_report(
    p_start_date   date,
    p_end_date     date,
    p_order_status text
) RETURNS jsonb
    LANGUAGE plpgsql AS
$$
BEGIN
    RETURN (
        SELECT jsonb_agg(
                   jsonb_build_object(
                       'mvtDate',          mvtDate,
                       'montantNet',       net_amount,
                       'montantTaxe',      tax_amount,
                       'montantTtc',       gross_amount,
                       'montantRemise',    discount_amount,
                       'groupeGrossisteId', group_id,
                       'groupeGrossiste',  group_libelle,
                       'ordreAffichage',   group_order
                   )
               )
        FROM (
            SELECT c.receipt_date                          AS mvtDate,
                   SUM(c.gross_amount - c.tax_amount)      AS net_amount,
                   SUM(c.tax_amount)                       AS tax_amount,
                   SUM(c.gross_amount)                     AS gross_amount,
                   SUM(c.discount_amount)                  AS discount_amount,
                   COALESCE(pf.id,      f.id)              AS group_id,
                   COALESCE(pf.libelle, f.libelle)         AS group_libelle,
                   COALESCE(pf.odre,    f.odre,    100)    AS group_order
            FROM commande c
                     JOIN fournisseur f  ON f.id  = c.fournisseur_id
                     LEFT JOIN fournisseur pf ON pf.id = f.parent_id
            WHERE c.receipt_date BETWEEN p_start_date AND p_end_date
              AND c.order_date BETWEEN (p_start_date - interval '12 months')::date AND p_end_date
              AND c.order_status = p_order_status
            GROUP BY mvtDate,
                     COALESCE(pf.id,      f.id),
                     COALESCE(pf.libelle, f.libelle),
                     COALESCE(pf.odre,    f.odre, 100)
            ORDER BY mvtDate
        ) sub
    );
END;
$$;

CREATE OR REPLACE FUNCTION tableau_pharmacien_commandes_mois_report(
    p_start_date   date,
    p_end_date     date,
    p_order_status text
) RETURNS jsonb
    LANGUAGE plpgsql AS
$$
BEGIN
    RETURN (
        SELECT jsonb_agg(
                   jsonb_build_object(
                       'mvtDate',          to_char(month_date, 'YYYY-MM-DD'),
                       'montantNet',       net_amount,
                       'montantTaxe',      tax_amount,
                       'montantTtc',       gross_amount,
                       'montantRemise',    discount_amount,
                       'groupeGrossisteId', group_id,
                       'groupeGrossiste',  group_libelle,
                       'ordreAffichage',   group_order
                   )
               )
        FROM (
            SELECT date_trunc('month', c.receipt_date)::date AS month_date,
                   SUM(c.gross_amount - c.tax_amount)      AS net_amount,
                   SUM(c.tax_amount)                       AS tax_amount,
                   SUM(c.gross_amount)                     AS gross_amount,
                   SUM(c.discount_amount)                  AS discount_amount,
                   COALESCE(pf.id,      f.id)              AS group_id,
                   COALESCE(pf.libelle, f.libelle)         AS group_libelle,
                   COALESCE(pf.odre,    f.odre,    100)    AS group_order
            FROM commande c
                     JOIN fournisseur f  ON f.id  = c.fournisseur_id
                     LEFT JOIN fournisseur pf ON pf.id = f.parent_id
            WHERE c.receipt_date BETWEEN p_start_date AND p_end_date
              AND c.order_date BETWEEN (p_start_date - interval '12 months')::date AND p_end_date
              AND c.order_status = p_order_status
            GROUP BY month_date,
                     COALESCE(pf.id,      f.id),
                     COALESCE(pf.libelle, f.libelle),
                     COALESCE(pf.odre,    f.odre, 100)
            ORDER BY month_date
        ) sub
    );
END;
$$;
