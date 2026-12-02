-- « Rotation du stock » tient en 6×2 (indicateur) : le modèle « Stock et achats » a reçu cette hauteur (V2.1.88),
-- mais pas les copies personnelles, recomposées avant lui. Une copie qui ne diffère du modèle que par la hauteur
-- de cette tuile la reçoit à son tour ; une copie retouchée garde ce que son propriétaire y a fait.

UPDATE dashboard_layout copie
SET layout_config = modele.layout_config,
    updated_at    = now()
FROM dashboard_layout modele
WHERE copie.modele_id = modele.id
  AND copie.user_id IS NOT NULL
  AND modele.user_id IS NULL
  AND modele.name = 'Stock et achats'
  AND jsonb_set(
          copie.layout_config,
          '{items}',
          (SELECT jsonb_agg(CASE WHEN item ->> 'widgetKey' = 'rotation-stock'
                                     THEN item || '{"h":2}'::jsonb
                                 ELSE item END ORDER BY ordre)
           FROM jsonb_array_elements(copie.layout_config -> 'items') WITH ORDINALITY AS t(item, ordre)))
      = modele.layout_config;
