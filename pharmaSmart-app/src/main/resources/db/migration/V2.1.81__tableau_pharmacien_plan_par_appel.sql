-- Depuis PostgreSQL 18, les requêtes d'une fonction SQL passent par le cache de plans : après cinq
-- appels sur une même connexion, PostgreSQL peut adopter un plan générique, établi sans connaître
-- les dates. Ce plan convient à un mois mais pas à un an : mesuré sur volume, le tableau d'un an
-- par jour passe de 1 s à 160 s dès qu'il suit quelques appels sur un mois. Les connexions du pool
-- durant longtemps, le cas est celui de l'usage normal de l'écran.
--
-- Le coût d'une planification par appel est négligeable devant celui de la requête.
alter function tableau_pharmacien_report(date, date, text[], text[], boolean, text)
  set plan_cache_mode = force_custom_plan;

alter function tableau_pharmacien_month_report(date, date, text[], text[], boolean, text)
  set plan_cache_mode = force_custom_plan;
