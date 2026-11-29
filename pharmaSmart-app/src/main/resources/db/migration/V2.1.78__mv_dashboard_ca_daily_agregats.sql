-- V2.1.78 — mv_dashboard_ca_daily : les coûts et les encaissements agrégés une fois

drop materialized view if exists mv_dashboard_ca_daily;

create materialized view mv_dashboard_ca_daily as
WITH -- Les deux agrégats par vente, calculés chacun en une passe puis joints, au lieu de deux sous-requêtes par
     -- vente : chacune sondait toutes les partitions de sales_line ou de payment_transaction.
     couts AS (SELECT sl.sales_id,
                      sum(cout_achat_ligne(sl.quantity_requested, sl.quantity_ug, sl.cost_amount)) AS cost_amount
               FROM sales_line sl
               GROUP BY sl.sales_id),
     encaissements AS (SELECT pt.sale_id,
                              sum(pt.paid_amount) AS montant_encaisse
                       FROM payment_transaction pt
                       WHERE pt.sale_id IS NOT NULL
                       GROUP BY pt.sale_id),
     daily_sales AS (SELECT s.sale_date,
                            s.id                                       AS sale_id,
                            s.sales_amount,
                            s.discount_amount,
                            COALESCE(c.cost_amount, 0::bigint)         AS cost_amount,
                            s.customer_id,
                            s.rest_to_pay + s.part_tiers_payant        AS montant_restant,
                            COALESCE(e.montant_encaisse, 0::bigint)    AS montant_encaisse
                     FROM sales s
                            LEFT JOIN couts c ON c.sales_id = s.id
                            LEFT JOIN encaissements e ON e.sale_id = s.id
                     WHERE s.statut::text = 'CLOSED'::text
                       AND s.canceled = false
                       AND s.ca::text = 'CA'::text)
SELECT sale_date,
       count(DISTINCT sale_id)             AS nb_transactions,
       sum(sales_amount)                   AS ca_total,
       sum(sales_amount - discount_amount) AS ca_net,
       avg(sales_amount)                   AS panier_moyen,
       sum(cost_amount)                    AS cout_total,
       sum(sales_amount - cost_amount)     AS marge_brute,
       CASE
         WHEN sum(sales_amount) > 0 THEN round(
           sum(sales_amount - cost_amount) * 100.0 / sum(sales_amount)::numeric, 2)
         ELSE 0::numeric
         END                               AS taux_marge_pct,
       count(DISTINCT customer_id)         AS nb_clients,
       sum(montant_encaisse)               AS montant_encaisse,
       sum(montant_restant)                AS montant_credit
FROM daily_sales
GROUP BY sale_date;

create unique index idx_mv_dashboard_ca_daily_unique
  on mv_dashboard_ca_daily (sale_date desc);
