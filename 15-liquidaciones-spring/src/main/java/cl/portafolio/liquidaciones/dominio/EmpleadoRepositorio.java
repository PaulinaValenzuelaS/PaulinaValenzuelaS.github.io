package cl.portafolio.liquidaciones.dominio;

import org.springframework.data.jpa.repository.JpaRepository;

/** Acceso a los empleados. */
public interface EmpleadoRepositorio extends JpaRepository<Empleado, Long> {

    /**
     * @param rut RUT
     * @return si ya existe un empleado con ese RUT
     */
    boolean existsByRut(String rut);
}
