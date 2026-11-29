-- V2.1.76 — Analyse ABC : les ventes agrégées avant d'être jointes au catalogue
--
-- v_abc_pareto_analysis joignait chaque produit à toutes ses lignes de vente, historique entier, puis écartait
-- par FILTER celles hors des douze derniers mois. Elle lisait donc toutes les partitions de sales_line, et chaque
-- méthode du rapport (liste, page, compte, résumé, widget de l'accueil) recalculait la vue : 2,5 s sur deux ans
-- de ventes. Les ventes de la période sont maintenant agrégées par produit, partitions élaguées, avant la jointure.
--
-- Mêmes résultats : mêmes ventes retenues, la jointure suit la clé de la vente (sales_id, sales_sale_date), et un
-- produit sans vente reste présent, en classe D. Les colonnes et leur ordre ne changent pas.

CREATE OR REPLACE VIEW v_abc_pareto_analysis AS
WITH ventes AS (
    -- Les ventes des douze derniers mois, agrégées par produit avant d'être rapprochées du catalogue.
    -- Une ligne n'est jamais datée d'avant sa vente : la borne posée sur sa date de partition ne retire rien,
    -- elle évite de lire l'historique entier de sales_line.
    SELECT
        sl.produit_id,
        SUM(sl.sales_amount)                         AS ca_total,
        SUM(sl.quantity_requested)                   AS qte_vendue,
        COUNT(DISTINCT sl.sales_id)                  AS nb_ventes,
        COUNT(DISTINCT DATE_TRUNC('month', s.sale_date)) AS frequence_mois
    FROM sales s
    JOIN sales_line sl ON sl.sales_id = s.id AND sl.sales_sale_date = s.sale_date
    WHERE s.statut    = 'CLOSED'
      AND s.canceled  = false
      AND s.ca        = 'CA'
      AND s.sale_date >= CURRENT_DATE - INTERVAL '12 months'
      AND sl.sale_date >= CURRENT_DATE - INTERVAL '12 months'
    GROUP BY sl.produit_id
),
product_sales AS (
    SELECT
        p.id                                AS produit_id,
        p.libelle,
        fp.code_cip,
        fam.libelle                         AS famille,
        p.classe_criticite                  AS classe_actuelle,
        p.is_classification_overridden,
        COALESCE(v.ca_total, 0)             AS ca_total,
        COALESCE(v.qte_vendue, 0)           AS qte_vendue,
        COALESCE(v.nb_ventes, 0)            AS nb_ventes,
        COALESCE(v.frequence_mois, 0)       AS frequence_mois
    FROM produit p
    LEFT JOIN fournisseur_produit fp  ON fp.id  = p.fournisseur_produit_principal_id
    LEFT JOIN famille_produit fam     ON fam.id = p.famille_id
    LEFT JOIN ventes v                ON v.produit_id = p.id
    WHERE p.status       = 'ENABLE'
      AND p.type_produit <> 'DETAIL'
),
total_ca AS (
    SELECT NULLIF(SUM(ca_total), 0) AS ca_global
    FROM product_sales
),
ranked AS (
    SELECT
        ps.*,
        tc.ca_global,
        SUM(ps.ca_total) OVER (
            ORDER BY ps.ca_total DESC
            ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
        )                                                                   AS ca_cumule,
        ROUND(ps.ca_total * 100.0 / NULLIF(tc.ca_global, 0), 2)           AS contribution_pct,
        ROUND(
            SUM(ps.ca_total) OVER (
                ORDER BY ps.ca_total DESC
                ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
            ) * 100.0 / NULLIF(tc.ca_global, 0),
        2)                                                                  AS ca_cumule_pct,
        ROW_NUMBER() OVER (ORDER BY ps.ca_total DESC)                       AS rang
    FROM product_sales ps
    CROSS JOIN total_ca tc
)
SELECT
  produit_id,
  libelle,
  code_cip,
  famille,
  classe_actuelle,
  is_classification_overridden,
  ca_total,
  qte_vendue,
  nb_ventes,
  frequence_mois,
  ca_global,
  ca_cumule,
  contribution_pct,
  ca_cumule_pct,
  rang,
  -- 5 classes alignées avec l'enum ClasseCriticite
  -- seuils par défaut : 60 / 80 / 95 / 99 — paramétrables dans classification_config
  CASE
    WHEN ca_total = 0             THEN 'D'
    WHEN ca_cumule_pct <= 60.00   THEN 'A_PLUS'
    WHEN ca_cumule_pct <= 80.00   THEN 'A'
    WHEN ca_cumule_pct <= 95.00   THEN 'B'
    WHEN ca_cumule_pct <= 99.00   THEN 'C'
    ELSE                               'D'
    END                                                                     AS classe_pareto
FROM ranked
ORDER BY ca_total DESC;

COMMENT ON VIEW v_abc_pareto_analysis IS
    'Classification ABC Pareto 5 classes (A_PLUS/A/B/C/D) sur le CA des 12 derniers mois. '
    'Tous les produits actifs non-DETAIL sont présents (produits sans ventes → classe D). '
    'Les ventes de la période sont agrégées par produit avant la jointure au catalogue (V2.1.76).';
