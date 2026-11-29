-- Suite de V2.1.81, pour les fonctions de rapport qui ralentissent quand le cache de plans de
-- PostgreSQL 18 les fait passer à un plan générique après cinq appels sur une même connexion.
-- Mesuré sur volume (MesurePlansFigesRapportsIntegrationTest) : un an après cinq appels sur un mois,
-- l'historique produit passe de 10 à 120 ms, les rapports de vente sont 1,5 à 2 fois plus lents.
--
-- Attention : un CREATE OR REPLACE FUNCTION ultérieur efface ce réglage. Toute migration qui
-- redéfinit l'une de ces fonctions (ou celles de V2.1.81) doit le reposer.
alter function rapport_activite_vente_report(date, date, text[], text[], boolean, boolean)
  set plan_cache_mode = force_custom_plan;

alter function sales_summary_by_type_json(date, date, text[], text[], boolean)
  set plan_cache_mode = force_custom_plan;

alter function sales_balance(date, date, text[], text[], boolean, text)
  set plan_cache_mode = force_custom_plan;

alter function sales_tva_report(date, date, text[], text[], boolean, text)
  set plan_cache_mode = force_custom_plan;

alter function sales_tva_report_journalier(date, date, text[], text[], boolean, text)
  set plan_cache_mode = force_custom_plan;

alter function fetch_product_quantity_sold_json(date, date)
  set plan_cache_mode = force_custom_plan;

alter function get_historique_vente(integer, date, date, text[], text[], integer, integer)
  set plan_cache_mode = force_custom_plan;

alter function get_product_sales_summary_monthly(date, date, text[], text[], integer)
  set plan_cache_mode = force_custom_plan;

alter function get_product_sales_summary(date, date, text[], text[], integer, integer)
  set plan_cache_mode = force_custom_plan;
