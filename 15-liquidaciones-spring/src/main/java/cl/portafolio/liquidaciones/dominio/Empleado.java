package cl.portafolio.liquidaciones.dominio;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.ManyToOne;
import java.math.BigDecimal;

/** Trabajador con sus datos contractuales y previsionales. */
@Entity
public class Empleado {

    /** Tipo de contrato: el indefinido paga seguro de cesantía. */
    public enum Contrato { INDEFINIDO, PLAZO_FIJO }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 10)
    private String rut;

    @Column(nullable = false)
    private String nombre;

    @Column(nullable = false)
    private BigDecimal sueldoBase;

    @ManyToOne(optional = false)
    private Afp afp;

    /** Plan de isapre en UF; {@code null} si está en Fonasa. */
    private BigDecimal planIsapreUf;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Contrato contrato;

    protected Empleado() { }

    /**
     * @param rut          RUT validado
     * @param nombre       nombre completo
     * @param sueldoBase   sueldo base mensual
     * @param afp          AFP
     * @param planIsapreUf plan de isapre en UF o {@code null}
     * @param contrato     tipo de contrato
     */
    public Empleado(String rut, String nombre, BigDecimal sueldoBase, Afp afp, BigDecimal planIsapreUf, Contrato contrato) {
        this.rut = rut;
        this.nombre = nombre;
        this.sueldoBase = sueldoBase;
        this.afp = afp;
        this.planIsapreUf = planIsapreUf;
        this.contrato = contrato;
    }

    /** @return id */
    public Long getId() { return id; }

    /** @return RUT */
    public String getRut() { return rut; }

    /** @return nombre */
    public String getNombre() { return nombre; }

    /** @return sueldo base */
    public BigDecimal getSueldoBase() { return sueldoBase; }

    /** @return AFP */
    public Afp getAfp() { return afp; }

    /** @return plan de isapre en UF o {@code null} */
    public BigDecimal getPlanIsapreUf() { return planIsapreUf; }

    /** @return tipo de contrato */
    public Contrato getContrato() { return contrato; }
}
