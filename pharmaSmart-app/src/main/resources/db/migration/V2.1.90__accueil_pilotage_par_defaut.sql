-- Accueil par défaut des rôles administrateur et pharmacien : le tableau de bord en tuiles « Pilotage officine »
-- au lieu de l'accueil classique (home-base).
--
-- Seul l'accueil du rôle change (niveau 2 de la résolution). Un utilisateur qui a choisi son propre accueil (layout
-- personnel is_default, niveau 1) le garde : l'accueil classique reste disponible dans « Choisir l'accueil ».
-- Un rôle n'a qu'un accueil : les autres associations du rôle perdent leur drapeau.

UPDATE dashboard_layout_authority dla
SET is_default = FALSE
WHERE dla.authority_name IN ('ROLE_ADMIN', 'ROLE_PHARMACIEN')
  AND dla.is_default
  AND dla.layout_id NOT IN (SELECT d.id FROM dashboard_layout d WHERE d.name = 'Pilotage officine' AND d.user_id IS NULL);

INSERT INTO dashboard_layout_authority (layout_id, authority_name, is_default)
SELECT d.id, a.name, TRUE
FROM dashboard_layout d
         JOIN authority a ON a.name IN ('ROLE_ADMIN', 'ROLE_PHARMACIEN')
WHERE d.name = 'Pilotage officine'
  AND d.user_id IS NULL
ON CONFLICT (layout_id, authority_name) DO UPDATE SET is_default = TRUE;
