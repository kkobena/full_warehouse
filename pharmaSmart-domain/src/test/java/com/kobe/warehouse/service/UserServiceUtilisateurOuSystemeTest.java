package com.kobe.warehouse.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.kobe.warehouse.config.Constants;
import com.kobe.warehouse.domain.AppUser;
import com.kobe.warehouse.repository.AuthorityRepository;
import com.kobe.warehouse.repository.CashRegisterRepository;
import com.kobe.warehouse.repository.MagasinRepository;
import com.kobe.warehouse.repository.PersistentTokenRepository;
import com.kobe.warehouse.repository.UserRepository;
import java.util.Optional;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;

/** Auteur d'une création faite sans personne au poste : la planification de facturation automatique. */
class UserServiceUtilisateurOuSystemeTest {

    private UserRepository userRepository;
    private UserService userService;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        userService = new UserService(
                userRepository,
                mock(PasswordEncoder.class),
                mock(PersistentTokenRepository.class),
                mock(AuthorityRepository.class),
                mock(MagasinRepository.class),
                mock(CashRegisterRepository.class));
        SecurityContextHolder.clearContext();
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("Connecté : l'utilisateur lui-même")
    void utilisateurConnecte() {
        AppUser caissier = new AppUser();
        when(userRepository.findOneByLogin("caissier")).thenReturn(Optional.of(caissier));
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("caissier", "x"));

        assertThat(userService.getUserOuSysteme()).isSameAs(caissier);
    }

    @Test
    @DisplayName("Tâche planifiée, sans utilisateur : le compte système")
    void sansUtilisateurLeCompteSysteme() {
        AppUser systeme = new AppUser();
        when(userRepository.findOneByLogin(Constants.SYSTEM)).thenReturn(Optional.of(systeme));

        assertThat(userService.getUserOuSysteme()).isSameAs(systeme);
    }

    @Test
    @DisplayName("Sans compte système : une erreur explicite plutôt qu'une facture sans auteur")
    void sansCompteSysteme() {
        when(userRepository.findOneByLogin(Constants.SYSTEM)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> userService.getUserOuSysteme()).hasMessageContaining(Constants.SYSTEM);
    }
}
