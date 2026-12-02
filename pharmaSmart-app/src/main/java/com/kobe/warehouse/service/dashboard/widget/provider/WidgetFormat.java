package com.kobe.warehouse.service.dashboard.widget.provider;

import com.kobe.warehouse.service.dto.records.VenteRecord;
import java.util.LinkedHashMap;
import java.util.Map;

/** Petits utilitaires partagés par les fournisseurs de widgets. */
final class WidgetFormat {

    /** Aucune vente sur la période : les services renvoient parfois null plutôt qu'un total nul. */
    static final VenteRecord EMPTY_VENTE =
            new VenteRecord(0, 0, 0, 0, 0, 0, 0d, 0, 0, 0, 0, 0, 0, 0, 0L, null, null, null, 0);

    private WidgetFormat() {}

    static int zeroIfNull(Integer value) {
        return value == null ? 0 : value;
    }

    static long zeroIfNull(Long value) {
        return value == null ? 0 : value;
    }

    /**
     * Champ réservé d'une ligne de tableau : l'écran à ouvrir au clic. Le front n'en fait une colonne, il rend la
     * ligne cliquable si l'utilisateur a le droit d'ouvrir la cible.
     */
    static final String LIEN = "_lien";

    /** Cible d'une ligne : {@code produit} (fiche), {@code differe-client} (différés du client), {@code factures}. */
    static Map<String, Object> lien(String cible, Object id) {
        Map<String, Object> lien = new LinkedHashMap<>();
        lien.put("cible", cible);
        lien.put("id", id);
        return lien;
    }

    /** Ajoute le lien à une ligne, si la cible est connue. */
    static Map<String, Object> avecLien(Map<String, Object> row, Map<String, Object> lien) {
        if (lien != null && lien.get("id") != null) {
            row.put(LIEN, lien);
        }
        return row;
    }

    /** Ligne de tableau à partir de paires champ / valeur, dans l'ordre donné. */
    static Map<String, Object> buildRow(Object... fieldsAndValues) {
        Map<String, Object> row = new LinkedHashMap<>();
        for (int i = 0; i + 1 < fieldsAndValues.length; i += 2) {
            row.put((String) fieldsAndValues[i], fieldsAndValues[i + 1]);
        }
        return row;
    }
}
