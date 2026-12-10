package com.kobe.warehouse.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.Reader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Properties;
import java.util.Set;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * Les trois paquets de messages livrés doivent porter les mêmes clés.
 *
 * <p>Une clé présente dans une seule langue ne manque pas discrètement : {@code MessageSource} lève
 * {@code NoSuchMessageException}, que le traducteur d'exceptions rend en HTTP 500. Le défaut est
 * invisible en français et casse l'écran d'un poste dont le navigateur annonce une autre langue —
 * {@code order.entry} n'existait que côté français, et toute réception de commande échouait en
 * {@code en_US} (relevé le 2026-12-07 pendant une campagne Playwright, dont le navigateur annonce
 * {@code en-US} par défaut).
 *
 * <p>La lecture se fait sur le disque et non par le classpath : {@code src/test/resources/i18n}
 * contient des paquets réduits à deux clés, posés exprès pour {@code MailServiceIT}, qui masquent
 * les vrais. Un test branché sur le classpath ne verrait donc jamais ce qui est livré.
 */
@DisplayName("Paquets de messages")
class MessagesBundleTest {

    @Test
    @DisplayName("français, anglais et défaut portent exactement les mêmes clés")
    void memesClesPartout() {
        Set<String> defaut = lireCles("messages.properties");
        Set<String> anglais = lireCles("messages_en.properties");
        Set<String> francais = lireCles("messages_fr.properties");

        assertThat(defaut)
                .as("le paquet par défaut est le dernier recours de toute locale inconnue")
                .isNotEmpty();
        assertThat(francais)
                .as("une clé du français absente du défaut rend un HTTP 500 hors locale française")
                .containsExactlyInAnyOrderElementsOf(defaut);
        assertThat(anglais).containsExactlyInAnyOrderElementsOf(defaut);
    }

    private Set<String> lireCles(String nomFichier) {
        Path fichier = Path.of("src/main/resources/i18n", nomFichier);
        if (!Files.exists(fichier)) {
            fichier = Path.of("pharmaSmart-app/src/main/resources/i18n", nomFichier);
        }
        Properties proprietes = new Properties();
        try (Reader lecteur = Files.newBufferedReader(fichier, StandardCharsets.UTF_8)) {
            proprietes.load(lecteur);
        } catch (Exception e) {
            throw new IllegalStateException("Lecture de " + fichier.toAbsolutePath(), e);
        }
        return proprietes.stringPropertyNames();
    }
}
