-- Le coût d'achat d'une ligne ne compte plus ses UG (docs/PLAN-COUT-ACHAT-UG.md).
--
-- Une UG est une unité reçue gratuitement du fournisseur puis vendue au prix normal : elle n'a rien
-- coûté. Les états comptaient pourtant le coût d'achat sur toute la quantité
-- (quantity_requested × cost_amount), UG comprises : toute marge était sous-estimée de
-- quantity_ug × cost_amount dès qu'une vente portait des UG, et le coût des ventes surévalué
-- d'autant — rapport TVA, balance, tableau du pharmacien, synthèses, rapport d'activité,
-- tableau de bord CA, marge par produit, pilotage.
--
-- Une seule définition, cout_achat_ligne, partagée avec SaleAmountCalculator.calculerCoutAchat :
-- les unités payées (quantité moins UG, bornées à zéro, au signe de la quantité — la
-- contre-passation d'une annulation les porte en négatif) au prix d'achat enregistré à la vente.
--
-- Chaque objet est repris de sa dernière définition, la seule forme fautive remplacée ; le
-- générateur vérifie le nombre de remplacements. En mode « déclaré », la pondération
-- ca_pondere_ligne s'applique au coût corrigé.
--
-- Pas de reprise des ventes : les états recalculés depuis les lignes sont justes pour toutes les
-- ventes. Seul sales.cost_amount, enregistré à la clôture, garde l'ancien calcul pour les ventes
-- déjà clôturées ; le pilotage se recalcule par pilotage_recalculer_ventes.

create or replace function cout_achat_ligne(p_quantite integer, p_quantite_ug integer, p_prix_achat integer)
  returns bigint
  language sql
  immutable
  parallel safe
as
$$
select (sign(coalesce(p_quantite, 0)) * greatest(abs(coalesce(p_quantite, 0)) - abs(coalesce(p_quantite_ug, 0)), 0))::bigint
         * coalesce(p_prix_achat, 0)
$$;

comment on function cout_achat_ligne(integer, integer, integer) is
  'Cout d''achat d''une ligne de vente : ses seules unites payees (quantite moins UG) au prix d''achat. Une UG n''a rien coute.';

-- sales_tva_report (dernière définition : V2.1.67__tva_sur_le_net.sql)
create or replace function sales_tva_report(p_start_date date, p_end_date date, p_statuts text[], p_cas text[],
                                            p_to_ignore boolean DEFAULT false,
                                            p_mode text DEFAULT 'REEL') returns jsonb
  language sql
as
$$
with filtered_sales as (select id, sale_date
                        from sales
                        where sale_date between p_start_date and p_end_date
                          and imported = false
                          and statut = any (p_statuts)
                          and ca = any (p_cas)),
     sales_line_agg as (select sl.tax_value,
                               sum(
                                 ca_ttc_ligne(sl.quantity_requested, sl.regular_unit_price, sl.amount_to_be_taken_into_account, p_mode)
                               )                                           as sales_amount,

                               round(
                                 sum(
                                   ca_net_ligne(sl.quantity_requested, sl.regular_unit_price, sl.discount_amount, sl.amount_to_be_taken_into_account, p_mode)
                                     / tva_divisor(sl.tax_value)
                                 )
                               )                                           as total_sales_excl_tax,

                               -- TVA collectée : le net TTC moins son HT, même arrondi que le HT.
                               round(sum(ca_net_ligne(sl.quantity_requested, sl.regular_unit_price, sl.discount_amount, sl.amount_to_be_taken_into_account, p_mode))) - round(sum(ca_net_ligne(sl.quantity_requested, sl.regular_unit_price, sl.discount_amount, sl.amount_to_be_taken_into_account, p_mode) / tva_divisor(sl.tax_value)))
                                                                           as montant_tva_lignes,

                               round(
                                 sum(
                                   ca_pondere_ligne(cout_achat_ligne(sl.quantity_requested, sl.quantity_ug, sl.cost_amount), sl.quantity_requested,
                                                    sl.regular_unit_price, sl.amount_to_be_taken_into_account, p_mode)
                                 )
                               )                                           as cost_amount,

                               ceiling(sum(
                                 (ca_ttc_ligne(sl.quantity_requested, sl.regular_unit_price, sl.amount_to_be_taken_into_account, p_mode)) * sl.taux_remise
                                       ))                                  as remise_produit,

                               sum(sl.quantity_ug * sl.regular_unit_price) as sales_ug_amount,

                               round(
                                 sum(
                                   (sl.quantity_ug * sl.regular_unit_price)
                                     / tva_divisor(sl.tax_value)
                                 )
                               )                                           as total_sales_ug_tax,

                               ceiling(sum(
                                 (sl.quantity_ug * sl.regular_unit_price) * sl.taux_remise
                                       ))                                  as remise_ug_produit

                        from sales_line sl
                               join filtered_sales fs on fs.id = sl.sales_id
                        where sl.to_ignore = p_to_ignore
                          AND sl.sale_date = fs.sale_date
                        group by sl.tax_value)
select jsonb_agg(
         jsonb_build_object(
           'codeTva', sla.tax_value,
           'montantTtc', coalesce(sla.sales_amount, 0),
           'montantRemise', coalesce(sla.remise_produit, 0),
           'montantRemiseUg', coalesce(sla.remise_ug_produit, 0),
           'montantTtcUg', sla.sales_ug_amount,
           'montantHtUg', sla.total_sales_ug_tax,
           'montantAchat', coalesce(sla.cost_amount, 0),
           'montantHt', coalesce(sla.total_sales_excl_tax, 0),
           'montantTva', coalesce(sla.montant_tva_lignes, 0)
         )
           order by sla.tax_value
       )
from sales_line_agg sla;
$$;

-- sales_tva_report_journalier (dernière définition : V2.1.67__tva_sur_le_net.sql)
create or replace function sales_tva_report_journalier(p_start_date date, p_end_date date, p_statuts text[],
                                                       p_cas text[], p_to_ignore boolean DEFAULT false,
                                                       p_mode text DEFAULT 'REEL') returns jsonb
  language sql
as
$$
with filtered_sales as (select id, sale_date
                        from sales
                        where sale_date between p_start_date and p_end_date
                          and imported = false
                          and statut = any (p_statuts)
                          and ca = any (p_cas)),
     sales_line_agg as (select fs.sale_date,
                               sl.tax_value,

                               sum(
                                 ca_ttc_ligne(sl.quantity_requested, sl.regular_unit_price, sl.amount_to_be_taken_into_account, p_mode)
                               )                                           as sales_amount,

                               round(
                                 sum(
                                   ca_net_ligne(sl.quantity_requested, sl.regular_unit_price, sl.discount_amount, sl.amount_to_be_taken_into_account, p_mode)
                                     / tva_divisor(sl.tax_value)
                                 )
                               )                                           as total_sales_excl_tax,

                               -- TVA collectée : le net TTC moins son HT, même arrondi que le HT.
                               round(sum(ca_net_ligne(sl.quantity_requested, sl.regular_unit_price, sl.discount_amount, sl.amount_to_be_taken_into_account, p_mode))) - round(sum(ca_net_ligne(sl.quantity_requested, sl.regular_unit_price, sl.discount_amount, sl.amount_to_be_taken_into_account, p_mode) / tva_divisor(sl.tax_value)))
                                                                           as montant_tva_lignes,

                               round(
                                 sum(
                                   ca_pondere_ligne(cout_achat_ligne(sl.quantity_requested, sl.quantity_ug, sl.cost_amount), sl.quantity_requested,
                                                    sl.regular_unit_price, sl.amount_to_be_taken_into_account, p_mode)
                                 )
                               )                                           as cost_amount,

                               ceiling(sum(
                                 (ca_ttc_ligne(sl.quantity_requested, sl.regular_unit_price, sl.amount_to_be_taken_into_account, p_mode)) * sl.taux_remise
                                       ))                                  as remise_produit,

                               sum(sl.quantity_ug * sl.regular_unit_price) as sales_ug_amount,

                               round(
                                 sum(
                                   (sl.quantity_ug * sl.regular_unit_price)
                                     / tva_divisor(sl.tax_value)
                                 )
                               )                                           as total_sales_ug_tax,

                               ceiling(sum(
                                 (sl.quantity_ug * sl.regular_unit_price) * sl.taux_remise
                                       ))                                  as remise_ug_produit

                        from sales_line sl
                               join filtered_sales fs on fs.id = sl.sales_id
                        where sl.to_ignore = p_to_ignore
                          AND sl.sale_date = fs.sale_date
                        group by fs.sale_date, sl.tax_value)
select jsonb_agg(
         jsonb_build_object(
           'mvtDate', sla.sale_date,
           'codeTva', sla.tax_value,
           'montantTtc', coalesce(sla.sales_amount, 0),
           'montantRemise', coalesce(sla.remise_produit, 0),
           'montantRemiseUg', coalesce(sla.remise_ug_produit, 0),
           'montantTtcUg', sla.sales_ug_amount,
           'montantHtUg', sla.total_sales_ug_tax,
           'montantAchat', coalesce(sla.cost_amount, 0),
           'montantHt', coalesce(sla.total_sales_excl_tax, 0),
           'montantTva', coalesce(sla.montant_tva_lignes, 0)
         )
           order by sla.sale_date, sla.tax_value
       )
from sales_line_agg sla;
$$;

-- sales_balance (dernière définition : V2.1.67__tva_sur_le_net.sql)
create or replace function sales_balance(p_start_date date, p_end_date date, p_statuts text[], p_cas text[],
                              p_to_ignore boolean DEFAULT false,
                              p_mode text DEFAULT 'REEL') returns jsonb
  language sql
as
$$
with filtered_sales as (select id, sale_date, dtype
                        from sales
                        where sale_date between p_start_date and p_end_date
                          and imported = false
                          and statut = any (p_statuts)
                          and ca = any (p_cas)),
     sales_line_agg as (select fs.dtype,
                               sum(
                                 ca_pondere_ligne(cout_achat_ligne(sl.quantity_requested, sl.quantity_ug, sl.cost_amount), sl.quantity_requested, sl.regular_unit_price, sl.amount_to_be_taken_into_account, p_mode)
                               )                                           as cost_amount,

                               sum(
                                 ca_ttc_ligne(sl.quantity_requested, sl.regular_unit_price, sl.amount_to_be_taken_into_account, p_mode)
                               )                                           as sales_amount,

                               round(
                                 sum(
                                   ca_net_ligne(sl.quantity_requested, sl.regular_unit_price, sl.discount_amount, sl.amount_to_be_taken_into_account, p_mode)
                                     / tva_divisor(sl.tax_value)
                                 )
                               )                                           as total_sales_excl_tax,

                               -- TVA collectée : le net TTC moins son HT, même arrondi que le HT.
                               round(sum(ca_net_ligne(sl.quantity_requested, sl.regular_unit_price, sl.discount_amount, sl.amount_to_be_taken_into_account, p_mode))) - round(sum(ca_net_ligne(sl.quantity_requested, sl.regular_unit_price, sl.discount_amount, sl.amount_to_be_taken_into_account, p_mode) / tva_divisor(sl.tax_value)))
                                                                           as montant_tva_lignes,

                               ceiling(sum(
                                 (ca_ttc_ligne(sl.quantity_requested, sl.regular_unit_price, sl.amount_to_be_taken_into_account, p_mode)) * sl.taux_remise
                                       ))                                  as remise_produit,

                               sum(sl.quantity_ug * sl.regular_unit_price) as sales_ug_amount,

                               round(
                                 sum(
                                   (sl.quantity_ug * sl.regular_unit_price)
                                     / tva_divisor(sl.tax_value)
                                 )
                               )                                           as total_sales_ug_tax,

                               ceiling(sum(
                                 (sl.quantity_ug * sl.regular_unit_price) * sl.taux_remise
                                       ))                                  as remise_ug_produit

                        from sales_line sl
                               join filtered_sales fs on fs.id = sl.sales_id
                        where sl.to_ignore = p_to_ignore
                          AND sl.sale_date = fs.sale_date
                        group by fs.dtype),
     payment_agg as (select dtype,
                            jsonb_agg(
                              jsonb_build_object(
                                'code', code,
                                'libelle', libelle,
                                'paidAmount', total_paid_amount,
                                'realAmount', total_real_amount
                              )
                            ) as payments
                     from (select fs.dtype,
                                  pm.code,
                                  pm.libelle,
                                  sum(ca_reglement(p.paid_amount, p.amount_to_be_taken_into_account, p_mode)) as total_paid_amount,
                                  sum(ca_reglement(p.reel_amount, p.amount_to_be_taken_into_account, p_mode)) as total_real_amount
                           from payment_transaction p
                                  join filtered_sales fs on fs.id = p.sale_id
                                  join payment_mode pm on pm.code = p.payment_mode_code
                           where p.dtype = 'SalePayment'
                             AND p.sale_date = fs.sale_date
                           group by fs.dtype, pm.code, pm.libelle) t
                     group by dtype),
     sales_agg as (select fs.dtype,
                          sum(s.amount_to_be_paid)                                   as total_amount_to_be_paid,
                          sum(s.discount_amount)                                     as total_discount_amount,
                          sum(s.part_assure)                                         as total_part_assure,
                          sum(s.part_tiers_payant)                                   as total_part_tiers_payant,
                          sum(s.rest_to_pay)                                         as total_rest_to_pay,
                          count(distinct case when s.canceled = false then s.id end) as distinct_sales_count
                   from sales s
                          join filtered_sales fs on fs.id = s.id and s.sale_date = fs.sale_date
                   group by fs.dtype)
select jsonb_agg(
         jsonb_build_object(
           'typeSale', sa.dtype,
           'montantTtc', coalesce(sla.sales_amount, 0),
           'discountAmount', sa.total_discount_amount,
           'montantRemiseUg', coalesce(sla.remise_ug_produit, 0),
           'partAssure', coalesce(sa.total_part_assure, 0),
           'partTiersPayant', coalesce(sa.total_part_tiers_payant, 0),
           'montantDiffere', sa.total_rest_to_pay,
           'count', sa.distinct_sales_count,
           'montantTtcUg', sla.sales_ug_amount,
           'montantHtUg', sla.total_sales_ug_tax,
           'montantAchat', coalesce(sla.cost_amount, 0),
           'montantHt', coalesce(sla.total_sales_excl_tax, 0),
           'montantTva', coalesce(sla.montant_tva_lignes, 0),
           'payments', coalesce(pa.payments, '[]'::jsonb)
         )
       )
from sales_agg sa
       join sales_line_agg sla on sa.dtype = sla.dtype
       left join payment_agg pa on sa.dtype = pa.dtype;
$$;

-- tableau_pharmacien_report (dernière définition : V2.1.67__tva_sur_le_net.sql)
CREATE OR REPLACE FUNCTION tableau_pharmacien_report(p_start_date date, p_end_date date, p_statuts text[], p_cas text[], p_to_ignore boolean DEFAULT false, p_mode text DEFAULT 'REEL'::text)
 RETURNS jsonb
 LANGUAGE sql
AS $function$
with filtered_sales as (select id, sale_date
                        from sales
                        where sale_date between p_start_date and p_end_date
                          and imported = false
                          and statut = any (p_statuts)
                          and ca = any (p_cas)),
     sales_line_agg as (select fs.sale_date,

                               sum(
                                 ca_pondere_ligne(cout_achat_ligne(sl.quantity_requested, sl.quantity_ug, sl.cost_amount), sl.quantity_requested, sl.regular_unit_price, sl.amount_to_be_taken_into_account, p_mode)
                               )                                           as cost_amount,

                               sum(
                                 ca_ttc_ligne(sl.quantity_requested, sl.regular_unit_price, sl.amount_to_be_taken_into_account, p_mode)
                               )                                           as sales_amount,

                               round(
                                 sum(
                                   ca_net_ligne(sl.quantity_requested, sl.regular_unit_price, sl.discount_amount, sl.amount_to_be_taken_into_account, p_mode)
                                     / tva_divisor(sl.tax_value)
                                 )
                               )                                           as total_sales_excl_tax,

                               -- TVA collectée : le net TTC moins son HT, même arrondi que le HT.
                               round(sum(ca_net_ligne(sl.quantity_requested, sl.regular_unit_price, sl.discount_amount, sl.amount_to_be_taken_into_account, p_mode))) - round(sum(ca_net_ligne(sl.quantity_requested, sl.regular_unit_price, sl.discount_amount, sl.amount_to_be_taken_into_account, p_mode) / tva_divisor(sl.tax_value)))
                                                                           as montant_tva_lignes,

                               ceiling(sum(
                                 (ca_ttc_ligne(sl.quantity_requested, sl.regular_unit_price, sl.amount_to_be_taken_into_account, p_mode)) * sl.taux_remise
                                       ))                                  as remise_produit,

                               sum(sl.quantity_ug * sl.regular_unit_price) as sales_ug_amount,

                               round(
                                 sum(
                                   (sl.quantity_ug * sl.regular_unit_price)
                                     / tva_divisor(sl.tax_value)
                                 )
                               )                                           as total_sales_ug_tax,

                               ceiling(sum(
                                 (sl.quantity_ug * sl.regular_unit_price) * sl.taux_remise
                                       ))                                  as remise_ug_produit

                        from sales_line sl
                               join filtered_sales fs on fs.id = sl.sales_id
                        where sl.to_ignore = p_to_ignore
                          AND sl.sale_date = fs.sale_date
                        group by fs.sale_date),
     payment_agg as (select t.sale_date,
                            jsonb_agg(
                              jsonb_build_object(
                                'code', t.code,
                                'libelle', t.libelle,
                                'paidAmount', t.total_paid_amount,
                                'realAmount', t.total_real_amount
                              )
                            ) as payments
                     from (select fs.sale_date,
                                  pm.code,
                                  pm.libelle,
                                  sum(ca_reglement(p.paid_amount, p.amount_to_be_taken_into_account, p_mode)) as total_paid_amount,
                                  sum(ca_reglement(p.reel_amount, p.amount_to_be_taken_into_account, p_mode)) as total_real_amount
                           from payment_transaction p
                                  join filtered_sales fs on fs.id = p.sale_id
                                  join payment_mode pm on pm.code = p.payment_mode_code
                           where p.dtype = 'SalePayment'
                             AND p.sale_date = fs.sale_date
                           group by fs.sale_date, pm.code, pm.libelle) t
                     group by t.sale_date),
     differe_regle as (select dpi.sale_id,
                              dpi.sale_sale_date,
                              sum(dpi.paid_amount) as montant_regle
                       from differe_payment_item dpi
                              join filtered_sales fs
                                   on fs.id = dpi.sale_id and fs.sale_date = dpi.sale_sale_date
                       group by dpi.sale_id, dpi.sale_sale_date),
     sales_agg as (select fs.sale_date,
                          sum(s.discount_amount)                                     as total_discount_amount,
                          sum(s.part_tiers_payant)                                   as total_part_tiers_payant,
                          sum(s.rest_to_pay + coalesce(dr.montant_regle, 0))         as total_rest_to_pay,
                          count(distinct case when s.canceled = false then s.id end) as distinct_sales_count
                   from sales s
                          join filtered_sales fs on fs.id = s.id and s.sale_date = fs.sale_date
                          left join differe_regle dr
                                    on dr.sale_id = s.id and dr.sale_sale_date = s.sale_date
                   group by fs.sale_date)
select jsonb_agg(
         jsonb_build_object(
           'mvtDate', sa.sale_date,
           'montantTtc', coalesce(sla.sales_amount, 0),
           'montantRemise', sa.total_discount_amount,
           'montantRemiseUg', coalesce(sla.remise_ug_produit, 0),
           'montantCredit', coalesce(sa.total_part_tiers_payant, 0) + sa.total_rest_to_pay,
           'montantDiffere', sa.total_rest_to_pay,
           'nombreVente', sa.distinct_sales_count,
           'montantTtcUg', sla.sales_ug_amount,
           'montantHtUg', sla.total_sales_ug_tax,
           'montantAchat', coalesce(sla.cost_amount, 0),
           'montantHt', coalesce(sla.total_sales_excl_tax, 0),
           'montantTva', coalesce(sla.montant_tva_lignes, 0),
           'payments', coalesce(pa.payments, '[]'::jsonb)
         )
           order by sa.sale_date
       )
from sales_agg sa
       join sales_line_agg sla on sa.sale_date = sla.sale_date
       left join payment_agg pa on sa.sale_date = pa.sale_date;
$function$;

-- tableau_pharmacien_month_report (dernière définition : V2.1.67__tva_sur_le_net.sql)
CREATE OR REPLACE FUNCTION tableau_pharmacien_month_report(p_start_date date, p_end_date date, p_statuts text[], p_cas text[], p_to_ignore boolean DEFAULT false, p_mode text DEFAULT 'REEL'::text)
 RETURNS jsonb
 LANGUAGE sql
AS $function$
with filtered_sales as (select id, date_trunc('month', sale_date)::date as month_date
                        from sales
                        where sale_date between p_start_date and p_end_date
                          and imported = false
                          and statut = any (p_statuts)
                          and ca = any (p_cas)),
     sales_line_agg as (select fs.month_date,

                               sum(
                                 ca_pondere_ligne(cout_achat_ligne(sl.quantity_requested, sl.quantity_ug, sl.cost_amount), sl.quantity_requested, sl.regular_unit_price, sl.amount_to_be_taken_into_account, p_mode)
                               )                                           as cost_amount,

                               sum(
                                 ca_ttc_ligne(sl.quantity_requested, sl.regular_unit_price, sl.amount_to_be_taken_into_account, p_mode)
                               )                                           as sales_amount,

                               round(
                                 sum(
                                   ca_net_ligne(sl.quantity_requested, sl.regular_unit_price, sl.discount_amount, sl.amount_to_be_taken_into_account, p_mode)
                                     / tva_divisor(sl.tax_value)
                                 )
                               )                                           as total_sales_excl_tax,

                               -- TVA collectée : le net TTC moins son HT, même arrondi que le HT.
                               round(sum(ca_net_ligne(sl.quantity_requested, sl.regular_unit_price, sl.discount_amount, sl.amount_to_be_taken_into_account, p_mode))) - round(sum(ca_net_ligne(sl.quantity_requested, sl.regular_unit_price, sl.discount_amount, sl.amount_to_be_taken_into_account, p_mode) / tva_divisor(sl.tax_value)))
                                                                           as montant_tva_lignes,

                               ceiling(sum(
                                 (ca_ttc_ligne(sl.quantity_requested, sl.regular_unit_price, sl.amount_to_be_taken_into_account, p_mode)) * sl.taux_remise
                                       ))                                  as remise_produit,

                               sum(sl.quantity_ug * sl.regular_unit_price) as sales_ug_amount,

                               round(
                                 sum(
                                   (sl.quantity_ug * sl.regular_unit_price)
                                     / tva_divisor(sl.tax_value)
                                 )
                               )                                           as total_sales_ug_tax,

                               ceiling(sum(
                                 (sl.quantity_ug * sl.regular_unit_price) * sl.taux_remise
                                       ))                                  as remise_ug_produit

                        from sales_line sl
                               join filtered_sales fs on fs.id = sl.sales_id
                        where sl.to_ignore = p_to_ignore
                          AND date_trunc('month', sl.sale_date)::date = fs.month_date
                        group by fs.month_date),
     payment_agg as (select t.month_date,
                            jsonb_agg(
                              jsonb_build_object(
                                'code', t.code,
                                'libelle', t.libelle,
                                'paidAmount', t.total_paid_amount,
                                'realAmount', t.total_real_amount
                              )
                            ) as payments
                     from (select date_trunc('month', fs.month_date)::date as month_date,
                                  pm.code,
                                  pm.libelle,
                                  sum(ca_reglement(p.paid_amount, p.amount_to_be_taken_into_account, p_mode))                       as total_paid_amount,
                                  sum(ca_reglement(p.reel_amount, p.amount_to_be_taken_into_account, p_mode))                       as total_real_amount
                           from payment_transaction p
                                  join filtered_sales fs on fs.id = p.sale_id
                                  join payment_mode pm on pm.code = p.payment_mode_code
                           where p.dtype = 'SalePayment'
                             AND date_trunc('month', p.sale_date)::date = fs.month_date
                           group by date_trunc('month', fs.month_date), pm.code, pm.libelle) t
                     group by t.month_date),
     differe_regle as (select dpi.sale_id,
                              sum(dpi.paid_amount) as montant_regle
                       from differe_payment_item dpi
                              join filtered_sales fs
                                   on fs.id = dpi.sale_id
                                       and date_trunc('month', dpi.sale_sale_date)::date = fs.month_date
                       group by dpi.sale_id),
     sales_agg as (select fs.month_date,
                          sum(s.discount_amount)                                     as total_discount_amount,
                          sum(s.part_tiers_payant)                                   as total_part_tiers_payant,
                          sum(s.rest_to_pay + coalesce(dr.montant_regle, 0))         as total_rest_to_pay,
                          count(distinct case when s.canceled = false then s.id end) as distinct_sales_count
                   from sales s
                          join filtered_sales fs on fs.id = s.id
                          left join differe_regle dr on dr.sale_id = s.id
                   WHERE date_trunc('month', s.sale_date)::date = fs.month_date
                   group by fs.month_date)
select jsonb_agg(
         jsonb_build_object(
           'mvtDate', to_char(sa.month_date, 'YYYY-MM-DD'),
           'montantTtc', coalesce(sla.sales_amount, 0),
           'montantRemise', sa.total_discount_amount,
           'montantRemiseUg', coalesce(sla.remise_ug_produit, 0),
           'montantCredit', coalesce(sa.total_part_tiers_payant, 0) + sa.total_rest_to_pay,
           'montantDiffere', sa.total_rest_to_pay,
           'nombreVente', sa.distinct_sales_count,
           'montantTtcUg', sla.sales_ug_amount,
           'montantHtUg', sla.total_sales_ug_tax,
           'montantAchat', coalesce(sla.cost_amount, 0),
           'montantHt', coalesce(sla.total_sales_excl_tax, 0),
           'montantTva', coalesce(sla.montant_tva_lignes, 0),
           'payments', coalesce(pa.payments, '[]'::jsonb)
         ) order by sa.month_date
       )
from sales_agg sa
       join sales_line_agg sla on sa.month_date = sla.month_date
       left join payment_agg pa on sa.month_date = pa.month_date;
$function$;

-- sales_summary_json (dernière définition : V2.1.67__tva_sur_le_net.sql)
create or replace function sales_summary_json(p_start_date date, p_end_date date, p_statuts text[],
                                   p_cas text[], p_canceled boolean) returns jsonb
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
                     and canceled = p_canceled),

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
                   WHERE sl.sale_date = fs.sale_date
                     AND sl.to_ignore = false),
-- Agrégats des paiements
payment_agg as (select sum(p.paid_amount) as total_paid_amount,
                       sum(p.reel_amount) as total_reel_amount
                from payment_transaction p
                       join filtered_sales fs on fs.id = p.sale_id

                where p.dtype = 'SalePayment'
                  AND p.sale_date = fs.sale_date),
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
              WHERE s.sale_date = fs.sale_date)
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

-- sales_summary_by_type_json (dernière définition : V2.1.67__tva_sur_le_net.sql)
create or replace function sales_summary_by_type_json(p_start_date date, p_end_date date, p_statuts text[],
                                           p_cas text[],
                                           p_to_ignore boolean DEFAULT false) returns jsonb
  language sql
as
$$
with filtered_sales as (select id, sale_date, dtype
                        from sales
                        where sale_date between p_start_date and p_end_date
                          and imported = false
                          and statut = any (p_statuts)
                          and ca = any (p_cas)
                          and canceled = false),
     sales_line_agg as (select fs.dtype,
                               sum(cout_achat_ligne(sl.quantity_requested, sl.quantity_ug, sl.cost_amount))        as cost_amount,
                               sum(sl.quantity_requested * sl.regular_unit_price) as sales_amount,
                               round(sum((sl.quantity_requested * sl.regular_unit_price - coalesce(sl.discount_amount, 0)) /
                                           tva_divisor(sl.tax_value)))  as total_sales_excl_tax,

                               -- TVA collectée : le net TTC moins son HT, même arrondi que le HT.
                               round(sum((sl.quantity_requested * sl.regular_unit_price - coalesce(sl.discount_amount, 0)))) - round(sum((sl.quantity_requested * sl.regular_unit_price - coalesce(sl.discount_amount, 0)) / tva_divisor(sl.tax_value)))
                                                                           as montant_tva_lignes
                        from sales_line sl
                               join filtered_sales fs on fs.id = sl.sales_id
                        where sl.to_ignore = p_to_ignore
                          AND fs.sale_date = sl.sale_date
                        group by fs.dtype),
     payment_agg as (select fs.dtype,
                            sum(p.paid_amount) as total_paid_amount,
                            sum(p.reel_amount) as total_reel_amount
                     from payment_transaction p
                            join filtered_sales fs on fs.id = p.sale_id
                     where p.dtype = 'SalePayment'
                       AND fs.sale_date = p.sale_date
                     group by fs.dtype),
     sales_agg as (select fs.dtype,
                          sum(s.amount_to_be_paid)               as total_amount_to_be_paid,
                          sum(s.discount_amount)                 as total_discount_amount,
                          sum(s.amount_to_be_taken_into_account) as total_amount_to_account,
                          sum(s.part_assure)                     as total_part_assure,
                          sum(s.part_tiers_payant)               as total_part_tiers_payant,
                          sum(s.rest_to_pay)                     as total_rest_to_pay,
                          sum(s.payroll_amount)                  as total_payroll_amount,
                          count(distinct s.id)                   as distinct_sales_count
                   from sales s
                          join filtered_sales fs on fs.id = s.id and fs.sale_date = s.sale_date
                   group by fs.dtype)
select jsonb_agg(
         jsonb_build_object(
           'type', sa.dtype,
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
       )
from sales_agg sa
       join sales_line_agg sla on sa.dtype = sla.dtype
       left join payment_agg pa on sa.dtype = pa.dtype;
$$;

-- get_product_sales_summary (dernière définition : V2.1.67__tva_sur_le_net.sql)
create or replace function get_product_sales_summary(p_start_date date, p_end_date date, p_statuts text[],
                                          p_cas text[], p_produit_id integer,
                                          p_group_by integer DEFAULT 0) returns jsonb
  stable
  language plpgsql
as
$$
BEGIN
  RETURN (SELECT jsonb_agg(
                   jsonb_build_object(
                     'groupType', p_group_by,
                     'groupBy', grp.mvt_date,
                     'montantHt', grp.montant_ht,
                     'quantite', grp.quantite,
                     'montantAchat', grp.montant_achat,
                     'montantTtc', grp.montant_ttc,
                     'montantRemise', grp.montant_remise
                   )
                     ORDER BY grp.mvt_date
                 )
          FROM (SELECT CASE p_group_by
                         WHEN 0 THEN to_char(s.sale_date, 'YYYY-MM-DD')
                         WHEN 1 THEN to_char(s.sale_date, 'YYYY-MM')
                         WHEN 2 THEN to_char(s.sale_date, 'YYYY-Q')
                         WHEN 3 THEN to_char(s.sale_date, 'YYYY') ||
                                     CASE
                                       WHEN extract(quarter from s.sale_date) <= 2
                                         THEN 'S1'
                                       ELSE 'S2' END
                         WHEN 4 THEN to_char(s.sale_date, 'YYYY')
                         END                                            AS mvt_date,
                       ROUND(SUM((o.quantity_requested * o.regular_unit_price - coalesce(o.discount_amount, 0)) /
                                tva_divisor(o.tax_value)))    AS montant_ht,
                       SUM(o.quantity_requested)                        AS quantite,
                       SUM(cout_achat_ligne(o.quantity_requested, o.quantity_ug, o.cost_amount))        AS montant_achat,
                       SUM(o.quantity_requested * o.regular_unit_price) AS montant_ttc,
                       SUM(o.discount_amount)                           AS montant_remise
                FROM sales_line o
                       JOIN sales s ON o.sales_id = s.id
                WHERE o.sales_sale_date = s.sale_date
                  AND s.sale_date BETWEEN p_start_date AND p_end_date
                  AND o.produit_id = p_produit_id
                  AND s.statut = ANY (p_statuts)
                  AND s.ca = ANY (p_cas)
                GROUP BY CASE p_group_by
                           WHEN 0 THEN to_char(s.sale_date, 'YYYY-MM-DD')
                           WHEN 1 THEN to_char(s.sale_date, 'YYYY-MM')
                           WHEN 2 THEN to_char(s.sale_date, 'YYYY-Q')
                           WHEN 3 THEN to_char(s.sale_date, 'YYYY') ||
                                       CASE
                                         WHEN extract(quarter from s.sale_date) <= 2
                                           THEN 'S1'
                                         ELSE 'S2' END
                           WHEN 4 THEN to_char(s.sale_date, 'YYYY')
                           END) grp);
END;
$$;

-- rapport_activite_vente_report (dernière définition : V2.1.67__tva_sur_le_net.sql)
create or replace function rapport_activite_vente_report(p_start_date date, p_end_date date, p_statuts text[],
                                              p_cas text[],
                                              p_exclude_free_qty boolean DEFAULT false,
                                              p_to_ignore boolean DEFAULT false) returns jsonb
  language sql
as
$$
with filtered_sales as (select id
                        from sales
                        where sale_date between p_start_date and p_end_date
                          and imported = false
                          and statut = any (p_statuts)
                          and ca = any (p_cas)),
     sales_line_agg as (select sum(
                                 cout_achat_ligne(sl.quantity_requested, sl.quantity_ug, sl.cost_amount)
                               )                                           as cost_amount,

                               sum(
                                 (case
                                    when p_exclude_free_qty
                                      then (sl.quantity_requested - sl.quantity_ug)
                                    else sl.quantity_requested
                                   end) * sl.regular_unit_price
                               )                                           as sales_amount,

                               round(sum(((case when p_exclude_free_qty then (sl.quantity_requested - sl.quantity_ug) else sl.quantity_requested end) * sl.regular_unit_price - coalesce(sl.discount_amount, 0)) / tva_divisor(sl.tax_value)))                                           as total_sales_excl_tax,

                               -- TVA collectée : le net TTC moins son HT, même arrondi que le HT.
                               round(sum(((case when p_exclude_free_qty then (sl.quantity_requested - sl.quantity_ug) else sl.quantity_requested end) * sl.regular_unit_price - coalesce(sl.discount_amount, 0)))) - round(sum(((case when p_exclude_free_qty then (sl.quantity_requested - sl.quantity_ug) else sl.quantity_requested end) * sl.regular_unit_price - coalesce(sl.discount_amount, 0)) / tva_divisor(sl.tax_value)))
                                                                           as montant_tva_lignes,

                               ceiling(sum(
                                 ((case
                                     when p_exclude_free_qty
                                       then (sl.quantity_requested - sl.quantity_ug)
                                     else sl.quantity_requested
                                   end) * sl.regular_unit_price) * sl.taux_remise
                                       ))                                  as remise_produit,

                               sum(sl.quantity_ug * sl.regular_unit_price) as sales_ug_amount,

                               round(
                                 sum(
                                   (sl.quantity_ug * sl.regular_unit_price)
                                     / tva_divisor(sl.tax_value)
                                 )
                               )                                           as total_sales_ug_tax,

                               ceiling(sum(
                                 (sl.quantity_ug * sl.regular_unit_price) * sl.taux_remise
                                       ))                                  as remise_ug_produit

                        from sales_line sl
                               join filtered_sales fs on fs.id = sl.sales_id
                        where sl.to_ignore = p_to_ignore),
     payment_agg as (select jsonb_agg(
                              jsonb_build_object(
                                'code', t.code,
                                'libelle', t.libelle,
                                'paidAmount', t.total_paid_amount,
                                'realAmount', t.total_real_amount
                              )
                            ) as payments
                     from (select pm.code,
                                  pm.libelle,
                                  sum(p.paid_amount) as total_paid_amount,
                                  sum(p.reel_amount) as total_real_amount
                           from payment_transaction p
                                  join filtered_sales fs on fs.id = p.sale_id
                                  join payment_mode pm on pm.code = p.payment_mode_code
                           where p.dtype = 'SalePayment'
                           group by pm.code, pm.libelle) t),
     sales_agg as (select sum(s.discount_amount)   as total_discount_amount,
                          sum(s.part_tiers_payant) as total_part_tiers_payant,
                          sum(s.rest_to_pay)       as total_rest_to_pay,
                          count(distinct s.id)     as distinct_sales_count
                   from sales s
                          join filtered_sales fs on fs.id = s.id)
select jsonb_build_object(
         'montantTtc', coalesce(sla.sales_amount, 0),
         'montantRemise', sa.total_discount_amount,
         'montantRemiseUg', coalesce(sla.remise_ug_produit, 0),
         'montantTp', coalesce(sa.total_part_tiers_payant, 0),
         'montantDiffere', sa.total_rest_to_pay,
         'nombreVente', sa.distinct_sales_count,
         'montantTtcUg', sla.sales_ug_amount,
         'montantHtUg', sla.total_sales_ug_tax,
         'montantAchat', coalesce(sla.cost_amount, 0),
         'montantHt', coalesce(sla.total_sales_excl_tax, 0),
           'montantTva', coalesce(sla.montant_tva_lignes, 0),
         'payments', coalesce(pa.payments, '[]'::jsonb)
       )
from sales_agg sa
       cross join sales_line_agg sla
       left join payment_agg pa on true;
$$;

-- pilotage_recalculer_ventes (dernière définition : V2.1.36__pilotage_remises.sql)
CREATE OR REPLACE FUNCTION pilotage_recalculer_ventes(p_du DATE, p_au DATE) RETURNS VOID
  LANGUAGE plpgsql AS
$$
BEGIN
  DELETE FROM pilotage_vente_ligne_jour WHERE jour BETWEEN p_du AND p_au;
  INSERT INTO pilotage_vente_ligne_jour (jour, produit_id, magasin_id, vendeur_id, nature_vente, type_prescription, categorie_ca,
                                         taux_remise, octroi_remise, autorisant_id, quantite_demandee, quantite_servie, quantite_avoir,
                                         montant_ttc, montant_ht, remise, cout_ttc, cout_ht, nb_lignes)
  SELECT s.sale_date,
         sl.produit_id,
         s.magasin_id,
         s.seller_id,
         s.nature_vente,
         s.type_prescription,
         s.ca,
         r.taux_remise,
         r.octroi_remise,
         r.autorisant_id,
         SUM(sl.quantity_requested),
         SUM(sl.quantity_sold),
         SUM(COALESCE(sl.quantity_avoir, 0)),
         SUM(sl.sales_amount),
         SUM(ROUND(sl.sales_amount * 100.0 / (100 + COALESCE(sl.tax_value, 0)))),
         SUM(COALESCE(sl.discount_amount, 0)),
         SUM(cout_achat_ligne(sl.quantity_requested, sl.quantity_ug, sl.cost_amount)),
         SUM(ROUND(cout_achat_ligne(sl.quantity_requested, sl.quantity_ug, sl.cost_amount) * 100.0 / (100 + COALESCE(sl.tax_value, 0)))),
         COUNT(*)
  FROM sales s
         JOIN sales_line sl ON sl.sales_id = s.id AND sl.sales_sale_date = s.sale_date
         JOIN pilotage_remises_ventes(p_du, p_au) r ON r.vente_id = s.id AND r.vente_date = s.sale_date
  WHERE s.sale_date BETWEEN p_du AND p_au
    AND s.statut = 'CLOSED'
    AND NOT s.canceled
  GROUP BY s.sale_date, sl.produit_id, s.magasin_id, s.seller_id, s.nature_vente, s.type_prescription, s.ca, r.taux_remise,
           r.octroi_remise, r.autorisant_id;

  DELETE FROM pilotage_vente_jour WHERE jour BETWEEN p_du AND p_au;
  INSERT INTO pilotage_vente_jour (jour, heure, magasin_id, vendeur_id, caissier_id, nature_vente, type_prescription, categorie_ca,
                                   taux_remise, octroi_remise, autorisant_id, annulee, nb_ventes, montant_ttc, montant_ht,
                                   montant_net, remise, part_tiers_payant, nb_ventes_client_connu)
  SELECT s.sale_date,
         EXTRACT(HOUR FROM s.created_at)::SMALLINT,
         s.magasin_id,
         s.seller_id,
         s.caissier_id,
         s.nature_vente,
         s.type_prescription,
         s.ca,
         r.taux_remise,
         r.octroi_remise,
         r.autorisant_id,
         s.canceled,
         COUNT(*),
         SUM(s.sales_amount),
         SUM(COALESCE(s.ht_amount, 0)),
         SUM(COALESCE(s.net_amount, 0)),
         SUM(COALESCE(s.discount_amount, 0)),
         SUM(COALESCE(s.part_tiers_payant, 0)),
         COUNT(s.customer_id)
  FROM sales s
         JOIN pilotage_remises_ventes(p_du, p_au) r ON r.vente_id = s.id AND r.vente_date = s.sale_date
  WHERE s.sale_date BETWEEN p_du AND p_au
    AND s.statut = 'CLOSED'
  GROUP BY s.sale_date, EXTRACT(HOUR FROM s.created_at), s.magasin_id, s.seller_id, s.caissier_id, s.nature_vente,
           s.type_prescription, s.ca, r.taux_remise, r.octroi_remise, r.autorisant_id, s.canceled;
END;
$$;

-- mv_dashboard_ca_daily (dernière définition : V1.0.5__procedure.sql) : une vue matérialisée ne se remplace pas,
-- elle se supprime et se recrée avec ses index.
drop materialized view if exists mv_dashboard_ca_daily;

create materialized view mv_dashboard_ca_daily as
WITH daily_sales AS (SELECT s.sale_date,
                            s.id                                            AS sale_id,
                            s.sales_amount,
                            s.discount_amount,
                            COALESCE((SELECT sum(cout_achat_ligne(sl.quantity_requested, sl.quantity_ug, sl.cost_amount)) AS sum
                                      FROM sales_line sl
                                      WHERE sl.sales_id = s.id), 0::bigint) AS cost_amount,
                            s.customer_id,
                            s.rest_to_pay + s.part_tiers_payant             AS montant_restant,
                            COALESCE((SELECT sum(pt.paid_amount) AS sum
                                      FROM payment_transaction pt
                                      WHERE pt.sale_id = s.id), 0::bigint)  AS montant_encaisse
                     FROM sales s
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

-- mv_dashboard_ca_product_families (dernière définition : V1.0.5__procedure.sql) : une vue matérialisée ne se remplace pas,
-- elle se supprime et se recrée avec ses index.
drop materialized view if exists mv_dashboard_ca_product_families;

create materialized view mv_dashboard_ca_product_families as
WITH product_sales AS (SELECT s.sale_date,
                              COALESCE(fp.libelle, 'Non classé'::character varying)    AS famille,
                              sl.quantity_requested,
                              sl.sales_amount,
                              cout_achat_ligne(sl.quantity_requested, sl.quantity_ug, sl.cost_amount)                   AS cost_amount,
                              sl.sales_amount - cout_achat_ligne(sl.quantity_requested, sl.quantity_ug, sl.cost_amount) AS marge
                       FROM sales s
                              JOIN sales_line sl ON s.id = sl.sales_id
                              JOIN produit p ON sl.produit_id = p.id
                              LEFT JOIN famille_produit fp ON p.famille_id = fp.id
                       WHERE s.statut::text = 'CLOSED'::text
                         AND s.canceled = false
                         AND s.ca::text = 'CA'::text)
SELECT sale_date,
       famille,
       sum(quantity_requested) AS quantite_vendue,
       sum(sales_amount)       AS ca_total,
       sum(cost_amount)        AS cout_total,
       sum(marge)              AS marge_brute,
       CASE
         WHEN sum(sales_amount) > 0 THEN round(
           sum(marge)::numeric * 100.0 / sum(sales_amount)::numeric, 2)
         ELSE 0::numeric
         END                   AS taux_marge_pct,
       count(*)                AS nb_lignes_vente
FROM product_sales
GROUP BY sale_date, famille;

create index idx_mv_dashboard_ca_families_date
  on mv_dashboard_ca_product_families (sale_date desc);

create index idx_mv_dashboard_ca_families_name
  on mv_dashboard_ca_product_families (famille);

create unique index idx_mv_dashboard_ca_families_unique
  on mv_dashboard_ca_product_families (sale_date, famille);

-- mv_marge_produit (dernière définition : V1.2.1__increase_code_cip.sql) : une vue matérialisée ne se remplace pas,
-- elle se supprime et se recrée avec ses index.
drop materialized view if exists mv_marge_produit;

CREATE MATERIALIZED VIEW mv_marge_produit AS
WITH

stock_par_produit AS (
    SELECT sp.produit_id,
           sum(sp.qty_stock)::bigint AS qty_stock_total
    FROM stock_produit sp
             INNER JOIN storage st ON sp.storage_id = st.id
             INNER JOIN magasin m  ON st.magasin_id  = m.id
    WHERE m.id = 1
    GROUP BY sp.produit_id
),
-- CTE 2 : agrégats de ventes sur 1 an
ventes AS (
    SELECT sl.produit_id,
           count(DISTINCT sl.sales_id)                                          AS nb_ventes,
           sum(sl.quantity_requested)                                           AS qte_vendue,
           sum(sl.sales_amount)::bigint                                        AS ca_total,
           sum(cout_achat_ligne(sl.quantity_requested, sl.quantity_ug, sl.cost_amount))::bigint                 AS cout_achat_total,
           sum(sl.sales_amount - cout_achat_ligne(sl.quantity_requested, sl.quantity_ug, sl.cost_amount))::bigint AS marge_brute
    FROM sales_line sl
             INNER JOIN sales s ON sl.sales_id = s.id
    WHERE s.statut       = 'CLOSED'
      AND s.canceled     = false
      AND s.ca           = 'CA'
      AND s.sale_date   >= (CURRENT_DATE - INTERVAL '1 year')
    GROUP BY sl.produit_id
)
SELECT
  p.id                                                                          AS produit_id,
  p.libelle,
  fp.code_cip,
  f.libelle                                                                     AS categorie,
  f.id                                                                          AS famille_produit_id,
  COALESCE(v.nb_ventes,        0)                                              AS nb_ventes,
  COALESCE(v.qte_vendue,       0)                                              AS qte_vendue,
  COALESCE(v.ca_total,         0)::bigint                                      AS ca_total,
  COALESCE(v.cout_achat_total, 0)::bigint                                      AS cout_achat_total,
  COALESCE(v.marge_brute,      0)::bigint                                      AS marge_brute,
    -- taux de marge : cast ::numeric sur les opérandes avant division
  CASE
    WHEN COALESCE(v.ca_total, 0) > 0 THEN
      round(
        COALESCE(v.marge_brute, 0)::numeric
        / v.ca_total::numeric * 100, 2)
    ELSE 0::numeric
END                                                                           AS taux_marge_pct,
    CASE
        WHEN COALESCE(v.qte_vendue, 0) > 0 THEN
            round(v.ca_total::numeric / v.qte_vendue::numeric, 0)
        ELSE 0::numeric
END                                                                           AS prix_vente_moyen,
    CASE
        WHEN COALESCE(v.qte_vendue, 0) > 0 THEN
            round(v.cout_achat_total::numeric / v.qte_vendue::numeric, 0)
        ELSE 0::numeric
END                                                                           AS prix_achat_moyen,
    COALESCE(sp.qty_stock_total, 0)                                              AS stock_quantity,
    COALESCE(fp.prix_achat, 0)                                                   AS prix_achat_unitaire,
    COALESCE(fp.prix_uni,   0)                                                   AS prix_vente_unitaire,
    -- taux de rotation annuel basé sur le stock réel (non corrompu par les jointures)
    CASE
        WHEN COALESCE(sp.qty_stock_total, 0) > 0
         AND COALESCE(fp.prix_achat, 0) > 0 THEN
            round(
                v.ca_total::numeric
                / (sp.qty_stock_total * fp.prix_achat)::numeric * 12, 2)
        ELSE 0::numeric
END                                                                           AS taux_rotation_annuel
FROM produit p
  LEFT JOIN fournisseur_produit fp ON p.fournisseur_produit_principal_id = fp.id
  LEFT JOIN famille_produit f      ON p.famille_id                       = f.id
  LEFT JOIN ventes v               ON p.id                               = v.produit_id
  LEFT JOIN stock_par_produit sp   ON p.id                               = sp.produit_id
WHERE p.status = 'ENABLE'
  AND COALESCE(v.ca_total, 0) > 0
ORDER BY marge_brute DESC;

CREATE UNIQUE INDEX idx_mv_marge_produit_produit_id
  ON mv_marge_produit (produit_id);

CREATE INDEX idx_mv_marge_produit_famille_id
  ON mv_marge_produit (famille_produit_id);

CREATE INDEX idx_mv_marge_produit_taux_marge
  ON mv_marge_produit (taux_marge_pct);
