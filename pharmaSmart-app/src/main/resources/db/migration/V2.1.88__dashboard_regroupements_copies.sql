-- Les copies personnelles des deux tableaux de bord système (V2.1.86, « Votre version de … ») suivent la
-- recomposition de V2.1.87, à condition de n'avoir jamais été retouchées : leur configuration est encore exactement
-- celle du modèle d'origine (`DashboardLayoutServiceImpl.copierModele` la recopie telle quelle). Une copie modifiée
-- garde ce que son propriétaire y a fait ; « Revenir au modèle » lui apporte la nouvelle composition.
--
-- Avant : « Rotation du stock » devient un indicateur (rotation moyenne, produits par vitesse) qui tient en 6×2 ;
-- le modèle « Stock et achats » lui donne cette hauteur au lieu de 6×4.

UPDATE dashboard_layout
SET layout_config = jsonb_set(
        layout_config,
        '{items}',
        (SELECT jsonb_agg(CASE WHEN item ->> 'widgetKey' = 'rotation-stock'
                                   THEN item || '{"h":2}'::jsonb
                               ELSE item END ORDER BY ordre)
         FROM jsonb_array_elements(layout_config -> 'items') WITH ORDINALITY AS t(item, ordre))),
    updated_at    = now()
WHERE name = 'Stock et achats'
  AND user_id IS NULL;

UPDATE dashboard_layout copie
SET layout_config = modele.layout_config,
    updated_at    = now()
FROM dashboard_layout modele,
     (VALUES ('Pilotage officine',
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
              '{"version":2,"context":{"period":"THIS_MONTH","refreshSeconds":0},"items":['
                  || '{"id":"sa-alertes","widgetKey":"bandeau-alertes","x":0,"y":0,"w":12,"h":1},'
                  || '{"id":"sa-commandes","widgetKey":"commandes-en-cours","x":0,"y":1,"w":3,"h":2},'
                  || '{"id":"sa-achats","widgetKey":"achats-periode","x":3,"y":1,"w":3,"h":2},'
                  || '{"id":"sa-alertes-stock","widgetKey":"alertes-stock","x":6,"y":1,"w":6,"h":3},'
                  || '{"id":"sa-peremptions","widgetKey":"peremptions","x":0,"y":3,"w":6,"h":4},'
                  || '{"id":"sa-rotation","widgetKey":"rotation-stock","x":6,"y":4,"w":6,"h":4},'
                  || '{"id":"sa-suggestions","widgetKey":"suggestions-reappro","x":0,"y":7,"w":6,"h":5},'
                  || '{"id":"sa-fournisseurs","widgetKey":"performance-fournisseurs","x":6,"y":8,"w":6,"h":4}'
                  || ']}')) AS ancien(name, config)
WHERE copie.modele_id = modele.id
  AND copie.user_id IS NOT NULL
  AND modele.user_id IS NULL
  AND modele.name = ancien.name
  AND copie.layout_config = ancien.config::jsonb;
