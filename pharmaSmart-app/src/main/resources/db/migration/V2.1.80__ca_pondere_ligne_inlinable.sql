-- ca_pondere_ligne référençait deux fois p_montant. Depuis V2.1.70, les rapports lui passent
-- cout_achat_ligne(...) : un argument coûteux, que PostgreSQL refuse de dupliquer. La fonction
-- n'était donc plus intégrée à la requête appelante, mais exécutée comme une instruction à part
-- pour chaque ligne de vente (25 845 instructions imbriquées pour un mois du tableau pharmacien).
--
-- p_montant n'apparaît plus qu'une fois ; le résultat est inchangé, y compris le null quand le
-- montant réel de la ligne est nul.
create or replace function ca_pondere_ligne(p_montant numeric,
                                            p_quantity_requested integer,
                                            p_regular_unit_price integer,
                                            p_declarable integer,
                                            p_mode text) returns numeric
  language sql
  immutable
  parallel safe
as
$$
select p_montant * case
                     when p_mode <> 'DECLARE' or p_declarable is null
                       then 1::numeric
                     else p_declarable::numeric / nullif(p_quantity_requested * p_regular_unit_price, 0)
                   end
$$;
