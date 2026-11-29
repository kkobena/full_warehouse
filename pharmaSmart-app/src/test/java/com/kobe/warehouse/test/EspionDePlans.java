package com.kobe.warehouse.test;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.sql.Connection;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.sql.DataSource;

/**
 * Relève les partitions que PostgreSQL parcourt <b>réellement</b> pour chaque requête qui touche une table
 * partitionnée, y compris les requêtes exécutées à l'intérieur des fonctions PL/pgSQL.
 *
 * <p>Le moyen : {@code auto_explain}, chargé sur chaque connexion une fois l'espion armé ({@link #demarrer()}). Il
 * écrit dans le journal du serveur le plan de toute requête exécutée — requêtes des fonctions comprises
 * ({@code log_nested_statements}), avec le nombre de passages de chaque nœud ({@code log_analyze}), ce qui
 * distingue une partition parcourue d'une partition écartée à l'exécution. Le test balise ensuite le journal
 * ({@link #baliser}) et lit ce qui s'est écrit entre deux balises ({@link #plansEntre}).
 *
 * <p>Pourquoi le journal du serveur et non des avis renvoyés au client : un plan n'est écrit qu'à la fermeture du
 * portail de la requête, et cette fermeture survient souvent pendant une requête interne du pilote (lecture des
 * métadonnées du résultat), dont le pilote ignore les avis. Le journal, lui, ne perd rien.
 *
 * <p><b>Inerte</b> tant qu'il n'est pas armé : les autres tests ne voient qu'une délégation.
 */
public final class EspionDePlans {

    /** Les tables partitionnées par date (même liste que {@link IntegrationPostgresDatabase} et FlywayConfig). */
    public static final List<String> TABLES_PARTITIONNEES = List.of(
            "sales",
            "sales_line",
            "third_party_sale_line",
            "commande",
            "order_line",
            "facture_tiers_payant",
            "payment_transaction",
            "invoice_payment_item",
            "inventory_transaction");

    /** Tables non partitionnées qui référencent une vente : leur mode d'accès est relevé aussi. */
    private static final List<String> TABLES_ENFANTS = List.of(
            "differe_payment_item",
            "retour_depot",
            "ordonnance_vente",
            "vente_prescripteur",
            // catalogue
            "produit",
            "stock_produit",
            "rayon_produit",
            "fournisseur_produit",
            "suggestion_line",
            "produit_dci",
            "lot");

    private static final Pattern PARTITION =
            Pattern.compile("^(" + String.join("|", TABLES_PARTITIONNEES) + ")_(\\d{4}|default)$");
    private static final ObjectMapper JSON = new ObjectMapper();

    private static final String[] REGLAGES = {
        "LOAD 'auto_explain'",
        "SET auto_explain.log_min_duration = 0",
        "SET auto_explain.log_analyze = on",
        "SET auto_explain.log_timing = off",
        "SET auto_explain.log_nested_statements = on",
        "SET auto_explain.log_format = json",
    };

    /**
     * Un plan exécuté.
     *
     * @param requete le texte de la requête (celle d'une fonction, pour une requête imbriquée)
     * @param parcourues table mère -> partitions gardées dans le plan et non écartées à l'exécution
     * @param acces pour chaque table des ventes et des commandes lue, son mode d'accès : « Seq Scan » ou
     *     « Index Scan via &lt;index&gt; » (une partition par entrée)
     */
    public record Plan(String requete, Map<String, TreeSet<String>> parcourues, TreeSet<String> acces) {}

    private static volatile boolean arme;

    private EspionDePlans() {}

    public static void demarrer() {
        arme = true;
    }

    public static void arreter() {
        arme = false;
    }

    /** Une instruction SQL qui écrit {@code balise} dans le journal du serveur, sans plan ni effet. */
    public static String baliser(String balise) {
        return "DO $$ BEGIN RAISE LOG '" + balise.replace("'", "''") + "'; END $$";
    }

    /** Le nombre de requêtes exécutées entre deux balises, imbriquées comprises (un plan écrit par requête). */
    public static int nombreDeRequetesEntre(String debut, String fin) {
        String journal = IntegrationPostgresDatabase.journalDuServeur();
        int a = journal.lastIndexOf(debut);
        int b = journal.lastIndexOf(fin);
        if (a < 0 || b < a) {
            throw new IllegalStateException("balises absentes du journal du serveur : " + debut + " / " + fin);
        }
        String extrait = journal.substring(a, b);
        int n = 0;
        for (int i = extrait.indexOf("plan:"); i >= 0; i = extrait.indexOf("plan:", i + 5)) {
            n++;
        }
        return n;
    }

    /**
     * Les requêtes exécutées entre deux balises, avec leur durée côté serveur (« duration: … ms plan: » d'auto_explain),
     * la plus longue d'abord : « durée ms — début du texte de la requête ».
     */
    public static List<String> dureesEntre(String debut, String fin) {
        String journal = IntegrationPostgresDatabase.journalDuServeur();
        int a = journal.lastIndexOf(debut);
        int b = journal.lastIndexOf(fin);
        if (a < 0 || b < a) {
            throw new IllegalStateException("balises absentes du journal du serveur : " + debut + " / " + fin);
        }
        String extrait = journal.substring(a, b);
        Matcher m = Pattern.compile("duration: ([0-9.]+) ms\\s+plan:").matcher(extrait);
        List<Map.Entry<Double, String>> durees = new ArrayList<>();
        while (m.find()) {
            String texte = "";
            int accolade = extrait.indexOf('{', m.end());
            if (accolade >= 0) {
                try (JsonParser parser = JSON.getFactory().createParser(extrait.substring(accolade))) {
                    JsonNode racine = JSON.readTree(parser);
                    texte = racine.path("Query Text").asText("").replaceAll("\\s+", " ");
                } catch (Exception e) {
                    // texte illisible : la durée suffit
                }
            }
            durees.add(Map.entry(Double.parseDouble(m.group(1)), texte.substring(0, Math.min(160, texte.length()))));
        }
        durees.sort(Map.Entry.<Double, String>comparingByKey().reversed());
        return durees.stream()
                .map(e -> String.format(java.util.Locale.ROOT, "%.1f ms — %s", e.getKey(), e.getValue()))
                .toList();
    }

    /**
     * Le plan, en arbre lisible, des {@code n} requêtes les plus longues exécutées entre deux balises : type de nœud,
     * relation, index, lignes réelles × boucles, conditions.
     */
    public static String plansLesPlusLongsEntre(String debut, String fin, int n) {
        String journal = IntegrationPostgresDatabase.journalDuServeur();
        int a = journal.lastIndexOf(debut);
        int b = journal.lastIndexOf(fin);
        if (a < 0 || b < a) {
            throw new IllegalStateException("balises absentes du journal du serveur : " + debut + " / " + fin);
        }
        String extrait = journal.substring(a, b);
        Matcher m = Pattern.compile("duration: ([0-9.]+) ms\\s+plan:").matcher(extrait);
        List<Map.Entry<Double, JsonNode>> plans = new ArrayList<>();
        while (m.find()) {
            int accolade = extrait.indexOf('{', m.end());
            if (accolade < 0) {
                continue;
            }
            try (JsonParser parser = JSON.getFactory().createParser(extrait.substring(accolade))) {
                JsonNode racine = JSON.readTree(parser);
                plans.add(Map.entry(Double.parseDouble(m.group(1)), racine));
            } catch (Exception e) {
                // plan illisible : ignoré
            }
        }
        plans.sort(Map.Entry.<Double, JsonNode>comparingByKey().reversed());
        StringBuilder sb = new StringBuilder();
        for (var e : plans.subList(0, Math.min(n, plans.size()))) {
            sb.append(String.format(java.util.Locale.ROOT, "%.1f ms — ", e.getKey()))
                    .append(e.getValue().path("Query Text").asText("").replaceAll("\\s+", " "))
                    .append('\n');
            rendre(e.getValue().path("Plan"), 1, sb);
        }
        return sb.toString();
    }

    private static void rendre(JsonNode noeud, int profondeur, StringBuilder sb) {
        if (noeud.isMissingNode()) {
            return;
        }
        sb.append("  ".repeat(profondeur)).append(noeud.path("Node Type").asText(""));
        for (String cle : List.of("Relation Name", "Index Name", "Join Type", "Strategy")) {
            String v = noeud.path(cle).asText("");
            if (!v.isEmpty()) {
                sb.append(' ').append(cle.equals("Index Name") ? "via " : "").append(v);
            }
        }
        sb.append(" (rows=")
                .append(noeud.path("Actual Rows").asText("?"))
                .append(" loops=")
                .append(noeud.path("Actual Loops").asText("?"))
                .append(" est=")
                .append(noeud.path("Plan Rows").asText("?"))
                .append(')');
        for (String cle : List.of("Index Cond", "Filter", "Hash Cond", "Join Filter", "Sort Key", "Subplan Name")) {
            String v = noeud.path(cle).toString();
            if (!noeud.path(cle).isMissingNode()) {
                sb.append(" [").append(cle).append(' ').append(v).append(']');
            }
        }
        sb.append('\n');
        for (JsonNode enfant : noeud.path("Plans")) {
            rendre(enfant, profondeur + 1, sb);
        }
    }

    /** Les plans écrits dans le journal entre deux balises (attend que la seconde y soit parvenue). */
    public static List<Plan> plansEntre(String debut, String fin) {
        String journal = "";
        for (int essai = 0; essai < 50; essai++) {
            journal = IntegrationPostgresDatabase.journalDuServeur();
            if (journal.contains(fin)) {
                break;
            }
            try {
                Thread.sleep(100);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                break;
            }
        }
        int a = journal.lastIndexOf(debut);
        int b = journal.lastIndexOf(fin);
        if (a < 0 || b < a) {
            throw new IllegalStateException("balises absentes du journal du serveur : " + debut + " / " + fin);
        }
        return lire(journal.substring(a, b));
    }

    private static List<Plan> lire(String extrait) {
        List<Plan> plans = new ArrayList<>();
        int i = 0;
        while ((i = extrait.indexOf("plan:", i)) >= 0) {
            int debut = extrait.indexOf('{', i);
            i += 5;
            if (debut < 0) {
                break;
            }
            try (JsonParser parser = JSON.getFactory().createParser(extrait.substring(debut))) {
                JsonNode racine = JSON.readTree(parser);
                Map<String, TreeSet<String>> parcourues = new TreeMap<>();
                TreeSet<String> acces = new TreeSet<>();
                parcourir(racine.path("Plan"), false, parcourues, acces);
                if (!parcourues.isEmpty() || !acces.isEmpty()) {
                    plans.add(new Plan(racine.path("Query Text").asText(""), parcourues, acces));
                }
            } catch (Exception e) {
                // un « plan: » qui n'ouvre pas un JSON lisible : rien à relever
            }
        }
        return plans;
    }

    /**
     * Une partition présente dans le plan est comptée comme parcourue, sauf si elle n'a jamais tourné alors que
     * l'Append qui la porte, lui, a tourné : elle a alors été écartée à l'exécution. Sous un Append qui n'a pas
     * tourné (tables vides en amont), on ne peut rien conclure de l'exécution ; ce qui reste, c'est que le
     * planificateur l'a gardée — on la compte comme parcourue.
     *
     * @param sousAppendExecute le nœud est-il l'enfant direct d'un Append qui a tourné ?
     */
    private static void parcourir(
            JsonNode noeud, boolean sousAppendExecute, Map<String, TreeSet<String>> parcourues, TreeSet<String> acces) {
        if (noeud.isMissingNode()) {
            return;
        }
        long boucles = noeud.path("Actual Loops").asLong(1);
        String relation = noeud.path("Relation Name").asText("");
        Matcher m = PARTITION.matcher(relation);
        if (m.matches()) {
            if (!(boucles == 0 && sousAppendExecute)) {
                parcourues.computeIfAbsent(m.group(1), k -> new TreeSet<>()).add(relation);
            }
        } else if (TABLES_PARTITIONNEES.contains(relation)) {
            parcourues.computeIfAbsent(relation, k -> new TreeSet<>()).add(relation);
        }
        String type = noeud.path("Node Type").asText("");
        if (!relation.isEmpty()
                && (m.matches() || TABLES_PARTITIONNEES.contains(relation) || TABLES_ENFANTS.contains(relation))) {
            String index = noeud.path("Index Name").asText("");
            String condition =
                    noeud.path("Index Cond").asText(noeud.path("Recheck Cond").asText(""));
            acces.add(relation + " : " + type + (index.isEmpty() ? "" : " via " + index)
                    + (condition.isEmpty() ? "" : " [cond " + condition + "]"));
        }
        boolean estAppend = type.equals("Append") || type.equals("Merge Append");
        for (JsonNode enfant : noeud.path("Plans")) {
            parcourir(enfant, estAppend && boucles > 0, parcourues, acces);
        }
    }

    static DataSource envelopper(DataSource cible) {
        return (DataSource) Proxy.newProxyInstance(
                EspionDePlans.class.getClassLoader(), new Class<?>[] {DataSource.class}, (proxy, methode, args) -> {
                    Object resultat = invoquer(cible, methode, args);
                    return resultat instanceof Connection connexion ? connexion(connexion) : resultat;
                });
    }

    /** Enveloppe la connexion pour y charger {@code auto_explain} avant sa première instruction une fois armé. */
    private static Connection connexion(Connection cible) {
        boolean[] reglee = {false};
        return (Connection) Proxy.newProxyInstance(
                EspionDePlans.class.getClassLoader(), new Class<?>[] {Connection.class}, (proxy, methode, args) -> {
                    String nom = methode.getName();
                    if (arme && !reglee[0] && (nom.startsWith("prepare") || nom.equals("createStatement"))) {
                        reglee[0] = true;
                        try (Statement st = cible.createStatement()) {
                            for (String reglage : REGLAGES) {
                                st.execute(reglage);
                            }
                        }
                    }
                    return invoquer(cible, methode, args);
                });
    }

    private static Object invoquer(Object cible, Method methode, Object[] args) throws Throwable {
        try {
            return methode.invoke(cible, args);
        } catch (InvocationTargetException e) {
            throw e.getTargetException();
        }
    }
}
