package cl.portafolio.liquidaciones.dominio;

import org.springframework.data.jpa.repository.JpaRepository;

/** Acceso a las AFP. */
public interface AfpRepositorio extends JpaRepository<Afp, String> { }
