-- CA borné à une heure : comparer une journée en cours à la même heure d'un autre jour.
--
-- L'accueil comparait le CA du jour, à 10 h, à toute la journée de la veille : la baisse affichée le matin était
-- presque toujours de 60 à 80 %. sales_summary_json reçoit une borne facultative sur l'heure de création de la
-- vente, la même que celle qu'emploie la fréquentation horaire du pilotage (EXTRACT(HOUR FROM s.created_at)).
-- Sans borne, rien ne change.
--
-- Le paramètre est ajouté avec une valeur par défaut : l'ancienne signature à cinq arguments est retirée, sans
-- quoi un appel à cinq arguments serait ambigu entre les deux fonctions. Le corps est celui de V2.1.71.

drop function if exists sales_summary_json(date, date, text[], text[], boolean);

create or replace function sales_summary_json(p_start_date date, p_end_date date, p_statuts text[],
                                   p_cas text[], p_canceled boolean,
                                   p_borne timestamp default null) returns jsonb
  language sql
as
$$
with
-- Filtrer les ventes selon les paramètres
filtered_sales as (select id, sale_date
                   from sales
                   where sale_date between p_start_date and p_end_date
                     and imported = false
                     and statut = any (p_statuts)
                     and ca = any (p_cas)
                     and canceled = p_canceled
                     -- Ventes créées jusqu'à la borne : compare une journée en cours à la même heure d'un autre jour.
                     and (p_borne is null or created_at <= p_borne)),

-- Agrégats des lignes de vente
sales_line_agg as (select sum(cout_achat_ligne(sl.quantity_requested, sl.quantity_ug, sl.cost_amount))        as cost_amount,
                          sum(sl.quantity_requested * sl.regular_unit_price) as sales_amount,
                          round(sum((sl.quantity_requested * sl.regular_unit_price - coalesce(sl.discount_amount, 0)) /
                                      tva_divisor(sl.tax_value)))           as total_sales_excl_tax,

                               -- TVA collectée : le net TTC moins son HT, même arrondi que le HT.
                               round(sum((sl.quantity_requested * sl.regular_unit_price - coalesce(sl.discount_amount, 0)))) - round(sum((sl.quantity_requested * sl.regular_unit_price - coalesce(sl.discount_amount, 0)) / tva_divisor(sl.tax_value)))
                                                                           as montant_tva_lignes

                   from sales_line sl
                          join filtered_sales fs on fs.id = sl.sales_id
                   WHERE sl.sale_date = fs.sale_date AND sl.sale_date BETWEEN p_start_date AND p_end_date
                     AND sl.to_ignore = false),
-- Agrégats des paiements
payment_agg as (select sum(p.paid_amount) as total_paid_amount,
                       sum(p.reel_amount) as total_reel_amount
                from payment_transaction p
                       join filtered_sales fs on fs.id = p.sale_id

                where p.dtype = 'SalePayment'
                  AND p.sale_date = fs.sale_date AND p.transaction_date >= p_start_date),
-- Agrégats de la table sales
sales_agg as (select sum(s.amount_to_be_paid)               as total_amount_to_be_paid,
                     sum(s.discount_amount)                 as total_discount_amount,
                     sum(s.amount_to_be_taken_into_account) as total_amount_to_account,

                     sum(s.part_assure)                     as total_part_assure,
                     sum(s.part_tiers_payant)               as total_part_tiers_payant,
                     sum(s.rest_to_pay)                     as total_rest_to_pay,
                     sum(s.payroll_amount)                  as total_payroll_amount,
                     count(distinct s.id)                   as distinct_sales_count
              from sales s
                     join filtered_sales fs on fs.id = s.id
              WHERE s.sale_date = fs.sale_date and s.sale_date between p_start_date and p_end_date)
-- Construction finale du JSONB
select jsonb_build_object(
         'salesAmount', coalesce(sla.sales_amount, 0),
         'amountToBePaid', sa.total_amount_to_be_paid,
         'discountAmount', sa.total_discount_amount,
         'amountToBeTakenIntoAccount', sa.total_amount_to_account,
         'netAmount', coalesce(sla.sales_amount, 0) - coalesce(sa.total_discount_amount, 0),
         'partAssure', coalesce(sa.total_part_assure, 0),
         'partTiersPayant', coalesce(sa.total_part_tiers_payant, 0),
         'restToPay', sa.total_rest_to_pay,
         'payrollAmount', sa.total_payroll_amount,
         'saleCount', sa.distinct_sales_count,
         'costAmount', coalesce(sla.cost_amount, 0),
         'montantHt', coalesce(sla.total_sales_excl_tax, 0),
           'montantTva', coalesce(sla.montant_tva_lignes, 0),
         'paidAmount', coalesce(pa.total_paid_amount, 0),
         'realNetAmount', coalesce(pa.total_reel_amount, 0)
       )
from sales_agg sa
       cross join sales_line_agg sla
       cross join payment_agg pa;
$$;
