-- Écran de supervision technique : métriques du poste et relevés horaires.
--
-- Deux instructions plutôt qu'un CTE : si l'écran existe déjà, le RETURNING d'un ON CONFLICT DO
-- NOTHING ne rend rien et le droit ne serait jamais posé. Rejouer ce script doit rester sans effet.
INSERT INTO nav_item (code, libelle, titre_long, icon, router_link, parent_id, ordre, niveau, target_type, actif)
SELECT 'metriques',
       'Métriques & santé',
       'Métriques et santé du poste',
       'fa-solid fa-gauge-high',
       '/admin/metriques',
       p.id,
       8,
       2,
       'ROUTE',
       TRUE
FROM nav_item p
WHERE p.code = 'administration'
ON CONFLICT (code) DO NOTHING;

INSERT INTO nav_item_role (nav_item_id, role_name, can_display, can_access, can_create, can_edit, can_delete, can_export,
                           can_execute)
SELECT n.id, 'ROLE_ADMIN', TRUE, TRUE, FALSE, FALSE, FALSE, FALSE, FALSE
FROM nav_item n
WHERE n.code = 'metriques'
ON CONFLICT (nav_item_id, role_name) DO NOTHING;
