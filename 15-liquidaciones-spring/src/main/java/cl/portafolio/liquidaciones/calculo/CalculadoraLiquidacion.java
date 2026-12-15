package cl.portafolio.liquidaciones.calculo;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/**
 * Calcula una liquidación de sueldo mensual. No depende de Spring ni de la base de datos:
 * recibe datos y devuelve el detalle, por eso se prueba con JUnit sin levantar la aplicación.
 *
 * <p>Orden del cálculo: haberes imponibles (sueldo proporcional, horas extra, bonos y
 * gratificación legal con tope), descuentos previsionales sobre la renta topada, impuesto
 * único sobre la base tributable y, al final, el líquido a pagar.</p>
 */
public final class CalculadoraLiquidacion {

    private static final BigDecimal TASA_AFP = new BigDecimal("0.10");
    private static final BigDecimal TASA_SALUD = new BigDecimal("0.07");
    private static final BigDecimal TASA_CESANTIA_INDEFINIDO = new BigDecimal("0.006");
    private static final BigDecimal TASA_GRATIFICACION = new BigDecimal("0.25");
    private static final BigDecimal MESES_TOPE_GRATIFICACION = new BigDecimal("4.75");
    private static final BigDecimal RECARGO_HORA_EXTRA = new BigDecimal("1.5");
    private static final BigDecimal TREINTA = BigDecimal.valueOf(30);
    private static final BigDecimal DOCE = BigDecimal.valueOf(12);
    private static final BigDecimal VEINTIOCHO = BigDecimal.valueOf(28);

    private final Parametros parametros;

    /** @param parametros parámetros legales del período */
    public CalculadoraLiquidacion(Parametros parametros) {
        this.parametros = parametros;
    }

    /**
     * Calcula la liquidación.
     *
     * @param trabajador datos contractuales y previsionales
     * @param mes        novedades del mes (días, horas extra, bonos)
     * @return detalle de haberes, descuentos y líquido
     */
    public Liquidacion calcular(Trabajador trabajador, Mes mes) {
        List<Linea> haberes = new ArrayList<>();
        BigDecimal sueldo = pesos(trabajador.sueldoBase()
                .multiply(BigDecimal.valueOf(mes.diasTrabajados())).divide(TREINTA, 10, RoundingMode.HALF_UP));
        haberes.add(new Linea("Sueldo base (" + mes.diasTrabajados() + " días)", sueldo, true));

        // Valor hora = sueldo mensual / 30 * 28 / horas semanales; la hora extra lleva 50 % de recargo.
        BigDecimal valorHoraExtra = trabajador.sueldoBase().divide(TREINTA, 10, RoundingMode.HALF_UP)
                .multiply(VEINTIOCHO).divide(BigDecimal.valueOf(parametros.horasSemanales()), 10, RoundingMode.HALF_UP)
                .multiply(RECARGO_HORA_EXTRA);
        BigDecimal horasExtra = pesos(valorHoraExtra.multiply(mes.horasExtra()));
        if (horasExtra.signum() > 0) {
            haberes.add(new Linea("Horas extra (" + mes.horasExtra().stripTrailingZeros().toPlainString().replace('.', ',') + " h)", horasExtra, true));
        }
        if (mes.bonosImponibles().signum() > 0) {
            haberes.add(new Linea("Bonos imponibles", pesos(mes.bonosImponibles()), true));
        }

        // Gratificación legal (art. 50): 25 % de lo devengado, con tope de 4,75 ingresos mínimos al año.
        BigDecimal devengado = sueldo.add(horasExtra).add(pesos(mes.bonosImponibles()));
        BigDecimal topeGratificacion = pesos(parametros.ingresoMinimo().multiply(MESES_TOPE_GRATIFICACION)
                .divide(DOCE, 10, RoundingMode.HALF_UP));
        BigDecimal gratificacion = pesos(devengado.multiply(TASA_GRATIFICACION)).min(topeGratificacion);
        haberes.add(new Linea("Gratificación legal", gratificacion, true));

        BigDecimal imponible = devengado.add(gratificacion);
        if (mes.noImponibles().signum() > 0) {
            haberes.add(new Linea("Colación y movilización (no imponible)", pesos(mes.noImponibles()), false));
        }

        // Descuentos previsionales sobre la renta imponible con tope.
        BigDecimal imponibleTopado = imponible.min(pesos(parametros.topeImponibleUf().multiply(parametros.uf())));
        List<Linea> descuentos = new ArrayList<>();
        BigDecimal afp = pesos(imponibleTopado.multiply(TASA_AFP.add(trabajador.comisionAfp())));
        descuentos.add(new Linea("AFP " + trabajador.nombreAfp() + " (10 % + "
                + porcentaje(trabajador.comisionAfp()) + " comisión)", afp, true));

        BigDecimal saludLegal = pesos(imponibleTopado.multiply(TASA_SALUD));
        BigDecimal salud = saludLegal;
        String nombreSalud = "Fonasa (7 %)";
        if (trabajador.planIsapreUf() != null) {
            salud = saludLegal.max(pesos(trabajador.planIsapreUf().multiply(parametros.uf())));
            nombreSalud = "Isapre (plan de " + trabajador.planIsapreUf().stripTrailingZeros().toPlainString().replace('.', ',') + " UF)";
        }
        descuentos.add(new Linea(nombreSalud, salud, true));

        BigDecimal cesantia = BigDecimal.ZERO;
        if (trabajador.contratoIndefinido()) {
            BigDecimal topeCesantia = pesos(parametros.topeCesantiaUf().multiply(parametros.uf()));
            cesantia = pesos(imponible.min(topeCesantia).multiply(TASA_CESANTIA_INDEFINIDO));
            descuentos.add(new Linea("Seguro de cesantía (0,6 %)", cesantia, true));
        }

        // Solo el 7 % legal de salud rebaja la base tributable; lo que excede el plan no.
        BigDecimal baseTributable = imponible.subtract(afp).subtract(salud.min(saludLegal)).subtract(cesantia);
        BigDecimal impuesto = impuestoUnico(baseTributable);
        if (impuesto.signum() > 0) {
            descuentos.add(new Linea("Impuesto único", impuesto, true));
        }

        BigDecimal totalHaberes = haberes.stream().map(Linea::monto).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal totalDescuentos = descuentos.stream().map(Linea::monto).reduce(BigDecimal.ZERO, BigDecimal::add);
        return new Liquidacion(haberes, descuentos, imponible, imponibleTopado, baseTributable,
                totalHaberes, totalDescuentos, totalHaberes.subtract(totalDescuentos));
    }

    /** Impuesto único: factor del tramo por la base, menos la rebaja del tramo. */
    BigDecimal impuestoUnico(BigDecimal baseTributable) {
        BigDecimal enUtm = baseTributable.divide(parametros.utm(), 10, RoundingMode.HALF_UP);
        Parametros.Tramo tramo = parametros.tramos().stream()
                .filter(t -> enUtm.compareTo(t.desdeUtm()) > 0)
                .max(Comparator.comparing(Parametros.Tramo::desdeUtm))
                .orElse(null);
        if (tramo == null) {
            return BigDecimal.ZERO;
        }
        BigDecimal impuesto = baseTributable.multiply(tramo.factor())
                .subtract(tramo.rebajaUtm().multiply(parametros.utm()));
        return pesos(impuesto.max(BigDecimal.ZERO));
    }

    private static BigDecimal pesos(BigDecimal monto) {
        return monto.setScale(0, RoundingMode.HALF_UP);
    }

    private static String porcentaje(BigDecimal tasa) {
        return tasa.movePointRight(2).stripTrailingZeros().toPlainString().replace('.', ',') + " %";
    }

    /**
     * Datos del trabajador que necesita el cálculo.
     *
     * @param sueldoBase         sueldo base mensual pactado
     * @param nombreAfp          nombre de la AFP
     * @param comisionAfp        comisión de la AFP (0,0127 = 1,27 %)
     * @param planIsapreUf       plan de isapre en UF, o {@code null} si es Fonasa
     * @param contratoIndefinido si el contrato es indefinido (paga seguro de cesantía)
     */
    public record Trabajador(BigDecimal sueldoBase, String nombreAfp, BigDecimal comisionAfp,
                             BigDecimal planIsapreUf, boolean contratoIndefinido) { }

    /**
     * Novedades del mes.
     *
     * @param diasTrabajados  días trabajados (1 a 30)
     * @param horasExtra      horas extra del mes
     * @param bonosImponibles bonos imponibles en pesos
     * @param noImponibles    colación y movilización en pesos
     */
    public record Mes(int diasTrabajados, BigDecimal horasExtra, BigDecimal bonosImponibles, BigDecimal noImponibles) { }

    /**
     * Una línea de la liquidación.
     *
     * @param concepto  nombre del haber o descuento
     * @param monto     monto en pesos
     * @param imponible si el haber es imponible (en descuentos siempre es {@code true})
     */
    public record Linea(String concepto, BigDecimal monto, boolean imponible) { }

    /**
     * Resultado del cálculo.
     *
     * @param haberes          haberes del mes
     * @param descuentos       descuentos legales
     * @param totalImponible   suma de haberes imponibles
     * @param imponibleTopado  total imponible con el tope de AFP y salud
     * @param baseTributable   base del impuesto único
     * @param totalHaberes     suma de haberes
     * @param totalDescuentos  suma de descuentos
     * @param liquido          monto a pagar
     */
    public record Liquidacion(List<Linea> haberes, List<Linea> descuentos, BigDecimal totalImponible,
                              BigDecimal imponibleTopado, BigDecimal baseTributable, BigDecimal totalHaberes,
                              BigDecimal totalDescuentos, BigDecimal liquido) { }
}
