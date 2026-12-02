-- Accueil au choix : le pharmacien garde l'accueil classique (home-base) ou prend le tableau de bord en tuiles.
--
-- 1. modele_id : la copie personnelle d'un tableau de bord système se souvient de son modèle. Choisir de nouveau ce
--    modèle reprend la copie (et ses retouches) au lieu d'en créer une autre.
-- 2. Widget de mise en page « Bandeau d'alertes » : les pastilles de l'accueil classique, en tête de grille. Sans
--    données propres (il lit le centre d'alertes, filtré par les droits de chacun) : ouvert à tous les rôles, comme
--    « Note » et « Titre de section » (V2.1.6).
-- 3. Deux tableaux de bord système, proposés sans être imposés (is_default = FALSE) : l'accueil par rôle ne change
--    pas. Un administrateur peut en faire l'accueil d'un rôle depuis l'éditeur (« Attribuer à un rôle »).

ALTER TABLE dashboard_layout
    ADD COLUMN modele_id INTEGER REFERENCES dashboard_layout (id) ON DELETE SET NULL;

COMMENT ON COLUMN dashboard_layout.modele_id IS
    'Tableau de bord système dont ce layout personnel est la copie (choix de l''accueil, « Personnaliser »).';

CREATE INDEX idx_dashboard_layout_user_modele ON dashboard_layout (user_id, modele_id) WHERE modele_id IS NOT NULL;

-- ── Widget « Bandeau d'alertes » ───────────────────────────────────────────────
INSERT INTO nav_item (code, libelle, icon, router_link, parent_id, ordre, niveau, target_type, actif)
SELECT 'widget.bandeau-alertes', 'Bandeau d''alertes', 'pi pi-bell', NULL, p.id, 920, 2, 'WIDGET', TRUE
FROM nav_item p
WHERE p.code = 'dashboard-perso.widgets'
ON CONFLICT (code) DO NOTHING;

INSERT INTO nav_item_role (nav_item_id, role_name, can_display, can_access, can_create, can_edit, can_delete, can_export, can_execute)
SELECT n.id, a.name, TRUE, TRUE, FALSE, FALSE, FALSE, FALSE, FALSE
FROM nav_item n
         CROSS JOIN authority a
WHERE n.code = 'widget.bandeau-alertes'
ON CONFLICT (nav_item_id, role_name) DO NOTHING;

-- ── Tableaux de bord système ───────────────────────────────────────────────────
-- Même contenu que les modèles « Pilotage officine » et « Stock et achats » de dashboard-templates.ts.
INSERT INTO dashboard_layout (name, description, scope, is_default, is_route, component_key, layout_config, created_at, updated_at)
SELECT l.name, l.description, 'PUBLIC', FALSE, FALSE, 'CUSTOM', l.config::jsonb, now(), now()
FROM (VALUES ('Pilotage officine',
              'Tuiles : alertes, chiffres de la période, journée, ventes, stock',
              '{"version":2,"context":{"period":"TODAY","refreshSeconds":300},"items":['
                  || '{"id":"po-alertes","widgetKey":"bandeau-alertes","x":0,"y":0,"w":12,"h":1},'
                  || '{"id":"po-ca","widgetKey":"ca-net","x":0,"y":1,"w":3,"h":2},'
                  || '{"id":"po-marge","widgetKey":"marge-brute","x":3,"y":1,"w":3,"h":2},'
                  || '{"id":"po-panier","widgetKey":"panier-moyen","x":6,"y":1,"w":3,"h":2},'
                  || '{"id":"po-n1","widgetKey":"ca-vs-n1","x":9,"y":1,"w":3,"h":2},'
                  || '{"id":"po-a-faire","widgetKey":"a-faire","x":0,"y":3,"w":5,"h":4},'
                  || '{"id":"po-caisses","widgetKey":"caisses-du-jour","x":5,"y":3,"w":7,"h":4},'
                  || '{"id":"po-top","widgetKey":"top-produits","x":0,"y":7,"w":6,"h":5},'
                  || '{"id":"po-reglements","widgetKey":"modes-reglement","x":6,"y":7,"w":3,"h":5},'
                  || '{"id":"po-types","widgetKey":"ventes-par-type","x":9,"y":7,"w":3,"h":5},'
                  || '{"id":"po-evolution","widgetKey":"ca-evolution","x":0,"y":12,"w":8,"h":4},'
                  || '{"id":"po-achats","widgetKey":"achats-periode","x":8,"y":12,"w":4,"h":2},'
                  || '{"id":"po-commandes","widgetKey":"commandes-en-cours","x":8,"y":14,"w":4,"h":2},'
                  || '{"id":"po-peremptions","widgetKey":"peremptions","x":0,"y":16,"w":6,"h":4},'
                  || '{"id":"po-dormant","widgetKey":"stock-dormant","x":6,"y":16,"w":6,"h":4},'
                  || '{"id":"po-stock","widgetKey":"stock-valorise","x":0,"y":20,"w":3,"h":2},'
                  || '{"id":"po-differes","widgetKey":"differes-encours","x":3,"y":20,"w":3,"h":2},'
                  || '{"id":"po-creances","widgetKey":"creances-tp","x":6,"y":20,"w":6,"h":4}'
                  || ']}'),
             ('Stock et achats',
              'Tuiles : alertes, commandes, péremptions, réapprovisionnement, fournisseurs',
              '{"version":2,"context":{"period":"THIS_MONTH","refreshSeconds":0},"items":['
                  || '{"id":"sa-alertes","widgetKey":"bandeau-alertes","x":0,"y":0,"w":12,"h":1},'
                  || '{"id":"sa-commandes","widgetKey":"commandes-en-cours","x":0,"y":1,"w":3,"h":2},'
                  || '{"id":"sa-achats","widgetKey":"achats-periode","x":3,"y":1,"w":3,"h":2},'
                  || '{"id":"sa-alertes-stock","widgetKey":"alertes-stock","x":6,"y":1,"w":6,"h":3},'
                  || '{"id":"sa-peremptions","widgetKey":"peremptions","x":0,"y":3,"w":6,"h":4},'
                  || '{"id":"sa-rotation","widgetKey":"rotation-stock","x":6,"y":4,"w":6,"h":4},'
                  || '{"id":"sa-suggestions","widgetKey":"suggestions-reappro","x":0,"y":7,"w":6,"h":5},'
                  || '{"id":"sa-fournisseurs","widgetKey":"performance-fournisseurs","x":6,"y":8,"w":6,"h":4}'
                  || ']}')) AS l(name, description, config)
WHERE NOT EXISTS (SELECT 1 FROM dashboard_layout d WHERE d.name = l.name AND d.user_id IS NULL);

INSERT INTO dashboard_layout_authority (layout_id, authority_name, is_default)
SELECT d.id, r.role_name, FALSE
FROM dashboard_layout d
         JOIN (VALUES ('Pilotage officine', 'ROLE_ADMIN'),
                      ('Pilotage officine', 'ROLE_PHARMACIEN'),
                      ('Stock et achats', 'ROLE_ADMIN'),
                      ('Stock et achats', 'ROLE_PHARMACIEN'),
                      ('Stock et achats', 'ROLE_RESPONSABLE_COMMANDE')) AS r(layout_name, role_name)
              ON r.layout_name = d.name
         JOIN authority a ON a.name = r.role_name
WHERE d.user_id IS NULL
ON CONFLICT (layout_id, authority_name) DO NOTHING;
