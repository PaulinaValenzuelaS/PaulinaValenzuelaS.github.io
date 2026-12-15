package cl.portafolio.liquidaciones.calculo;

import java.math.BigDecimal;
import java.util.List;

/**
 * Parámetros legales de un período. En una empresa real se actualizan cada mes (UF, UTM)
 * o cada año (topes, tramos); aquí vienen de {@code application.properties}.
 *
 * @param uf               valor de la UF en pesos
 * @param utm              valor de la UTM en pesos
 * @param ingresoMinimo    ingreso mínimo mensual, usado para el tope de la gratificación
 * @param topeImponibleUf  tope imponible para AFP y salud, en UF
 * @param topeCesantiaUf   tope imponible del seguro de cesantía, en UF
 * @param horasSemanales   jornada ordinaria semanal, para el valor de la hora extra
 * @param tramos           tramos del impuesto único de segunda categoría, de menor a mayor
 */
public record Parametros(BigDecimal uf, BigDecimal utm, BigDecimal ingresoMinimo, BigDecimal topeImponibleUf,
                         BigDecimal topeCesantiaUf, int horasSemanales, List<Tramo> tramos) {

    /**
     * Un tramo del impuesto único: se aplica a la base tributable mayor que {@code desdeUtm}.
     *
     * @param desdeUtm  límite inferior del tramo, en UTM
     * @param factor    tasa del tramo (0,04 = 4 %)
     * @param rebajaUtm cantidad a rebajar, en UTM
     */
    public record Tramo(BigDecimal desdeUtm, BigDecimal factor, BigDecimal rebajaUtm) { }
}
