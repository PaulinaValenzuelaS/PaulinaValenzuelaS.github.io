package cl.portafolio.liquidaciones.dominio;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import java.math.BigDecimal;

/** AFP ficticia con su comisión. Las AFP y comisiones de este proyecto son de ejemplo. */
@Entity
public class Afp {

    @Id
    private String codigo;

    @Column(nullable = false)
    private String nombre;

    /** Comisión sobre la renta imponible (0,0127 = 1,27 %). */
    @Column(nullable = false, precision = 6, scale = 4)
    private BigDecimal comision;

    protected Afp() { }

    /** @return código de la AFP */
    public String getCodigo() { return codigo; }

    /** @return nombre de la AFP */
    public String getNombre() { return nombre; }

    /** @return comisión */
    public BigDecimal getComision() { return comision; }
}
