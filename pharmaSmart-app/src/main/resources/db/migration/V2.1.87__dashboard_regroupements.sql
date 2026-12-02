-- Regroupement des tuiles du tableau de bord : moins de tuiles, plus denses, moins de défilement.
--
-- 1. Libellés : les widgets qui en absorbent d'autres changent de nom, et les absorbés prennent un nom qui ne se
--    confond plus avec eux. Les absorbés restent actifs : un tableau de bord personnalisé qui les contient les
--    affiche toujours. Le front cesse seulement de les proposer à l'ajout (`remplacePar`, widget-registry.ts).
--      synthese-activite      « Activité »                  ← ca-net, marge-brute, panier-moyen, ca-vs-n1, ventes-par-type
--      suggestions-reappro    « Réapprovisionnement »       ← alertes-stock
--      caisses-du-jour        « Caisses et encaissements »  ← modes-reglement (du jour)
--      achats-par-fournisseur « Fournisseurs »              ← performance-fournisseurs
--      creances-par-organisme « Créances tiers payant »     ← creances-tp
--      differes-a-relancer    « Différés clients »          ← differes-encours
-- 2. Les deux tableaux de bord système de V2.1.86 sont recomposés avec ces tuiles. Seuls les modèles (user_id NULL)
--    changent : les copies personnelles gardent ce que chacun y a fait.

UPDATE nav_item n
SET libelle = v.libelle
FROM (VALUES ('widget.synthese-activite', 'Activité'),
             ('widget.suggestions-reappro', 'Réapprovisionnement'),
             ('widget.caisses-du-jour', 'Caisses et encaissements'),
             ('widget.achats-par-fournisseur', 'Fournisseurs'),
             ('widget.creances-par-organisme', 'Créances tiers payant'),
             ('widget.creances-tp', 'Créances par ancienneté'),
             ('widget.differes-a-relancer', 'Différés clients'),
             ('widget.differes-encours', 'Restant dû des différés')) AS v(code, libelle)
WHERE n.code = v.code;

-- Même contenu que les modèles « Pilotage officine » et « Stock et achats » de dashboard-templates.ts.
UPDATE dashboard_layout d
SET layout_config = l.config::jsonb,
    description   = l.description,
    updated_at    = now()
FROM (VALUES ('Pilotage officine',
              'Tuiles : alertes, activité, achats, stock, journée, ventes, créances',
              '{"version":2,"context":{"period":"TODAY","refreshSeconds":300},"items":['
                  || '{"id":"po-alertes","widgetKey":"bandeau-alertes","x":0,"y":0,"w":12,"h":1},'
                  || '{"id":"po-activite","widgetKey":"synthese-activite","x":0,"y":1,"w":6,"h":2},'
                  || '{"id":"po-achats","widgetKey":"synthese-achats","x":6,"y":1,"w":3,"h":2},'
                  || '{"id":"po-stock","widgetKey":"sante-stock","x":9,"y":1,"w":3,"h":2},'
                  || '{"id":"po-a-faire","widgetKey":"a-faire","x":0,"y":3,"w":5,"h":4},'
                  || '{"id":"po-caisses","widgetKey":"caisses-du-jour","x":5,"y":3,"w":7,"h":4},'
                  || '{"id":"po-top","widgetKey":"top-produits","x":0,"y":7,"w":6,"h":5},'
                  || '{"id":"po-evolution","widgetKey":"ca-evolution","x":6,"y":7,"w":6,"h":5},'
                  || '{"id":"po-peremptions","widgetKey":"peremptions","x":0,"y":12,"w":6,"h":2},'
                  || '{"id":"po-creances","widgetKey":"creances-par-organisme","x":0,"y":14,"w":6,"h":5},'
                  || '{"id":"po-differes","widgetKey":"differes-a-relancer","x":6,"y":12,"w":6,"h":7}'
                  || ']}'),
             ('Stock et achats',
              'Tuiles : alertes, achats, stock, péremptions, réapprovisionnement, fournisseurs',
              '{"version":2,"context":{"period":"THIS_MONTH","refreshSeconds":0},"items":['
                  || '{"id":"sa-alertes","widgetKey":"bandeau-alertes","x":0,"y":0,"w":12,"h":1},'
                  || '{"id":"sa-achats","widgetKey":"synthese-achats","x":0,"y":1,"w":3,"h":2},'
                  || '{"id":"sa-stock","widgetKey":"sante-stock","x":3,"y":1,"w":3,"h":2},'
                  || '{"id":"sa-peremptions","widgetKey":"peremptions","x":6,"y":1,"w":6,"h":2},'
                  || '{"id":"sa-reappro","widgetKey":"suggestions-reappro","x":0,"y":3,"w":6,"h":6},'
                  || '{"id":"sa-fournisseurs","widgetKey":"achats-par-fournisseur","x":6,"y":3,"w":6,"h":6},'
                  || '{"id":"sa-rotation","widgetKey":"rotation-stock","x":0,"y":9,"w":6,"h":4},'
                  || '{"id":"sa-dormant","widgetKey":"stock-dormant","x":6,"y":9,"w":6,"h":4}'
                  || ']}')) AS l(name, description, config)
WHERE d.name = l.name
  AND d.user_id IS NULL;
