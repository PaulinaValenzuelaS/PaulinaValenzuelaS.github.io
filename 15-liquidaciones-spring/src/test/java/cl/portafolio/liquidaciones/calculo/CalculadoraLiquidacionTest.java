package cl.portafolio.liquidaciones.calculo;

import static org.junit.jupiter.api.Assertions.assertEquals;

import cl.portafolio.liquidaciones.calculo.CalculadoraLiquidacion.Linea;
import cl.portafolio.liquidaciones.calculo.CalculadoraLiquidacion.Liquidacion;
import cl.portafolio.liquidaciones.calculo.CalculadoraLiquidacion.Mes;
import cl.portafolio.liquidaciones.calculo.CalculadoraLiquidacion.Trabajador;
import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.Test;

/** Valores esperados calculados aparte, a mano y con una planilla, con los parámetros de ejemplo. */
class CalculadoraLiquidacionTest {

    static final Parametros PARAMETROS = new Parametros(bd("39500"), bd("68000"), bd("529000"), bd("87.8"), bd("131.9"), 42,
            List.of(tramo("13.5", "0.04", "0.54"), tramo("30", "0.08", "1.74"), tramo("50", "0.135", "4.49"),
                    tramo("70", "0.23", "11.14"), tramo("90", "0.304", "17.8"), tramo("120", "0.35", "23.32"),
                    tramo("310", "0.4", "38.82")));

    private final CalculadoraLiquidacion calculadora = new CalculadoraLiquidacion(PARAMETROS);

    @Test
    void fonasaIndefinidoConGratificacionTopadaEImpuestoDelPrimerTramo() {
        Liquidacion l = calculadora.calcular(new Trabajador(bd("1200000"), "Andes", bd("0.0127"), null, true),
                new Mes(30, BigDecimal.ZERO, BigDecimal.ZERO, bd("60000")));
        assertEquals(bd("209396"), monto(l.haberes(), "Gratificación legal"), "tope de 4,75 ingresos mínimos al año");
        assertEquals(bd("1409396"), l.totalImponible());
        assertEquals(bd("158839"), monto(l.descuentos(), "AFP"));
        assertEquals(bd("98658"), monto(l.descuentos(), "Fonasa"));
        assertEquals(bd("8456"), monto(l.descuentos(), "Seguro de cesantía"));
        assertEquals(bd("1143443"), l.baseTributable());
        assertEquals(bd("9018"), monto(l.descuentos(), "Impuesto único"));
        assertEquals(bd("1469396"), l.totalHaberes(), "la colación suma al haber pero no es imponible");
        assertEquals(bd("1194425"), l.liquido());
    }

    @Test
    void plazoFijoConDiasProporcionalesYHorasExtraNoPagaCesantiaNiImpuesto() {
        Liquidacion l = calculadora.calcular(new Trabajador(bd("650000"), "Pacífico", bd("0.0058"), null, false),
                new Mes(20, BigDecimal.TEN, BigDecimal.ZERO, BigDecimal.ZERO));
        assertEquals(bd("433333"), monto(l.haberes(), "Sueldo base (20 días)"));
        assertEquals(bd("216667"), monto(l.haberes(), "Horas extra"), "650.000 / 30 * 28 / 42 * 1,5 * 10 h");
        assertEquals(bd("162500"), monto(l.haberes(), "Gratificación legal"), "25 % sin llegar al tope");
        assertEquals(bd("0"), monto(l.descuentos(), "Seguro de cesantía"));
        assertEquals(bd("0"), monto(l.descuentos(), "Impuesto único"), "base bajo 13,5 UTM: exenta");
        assertEquals(bd("669662"), l.liquido());
    }

    @Test
    void isapreConPlanBajoEl7PorCientoPagaEl7YAplicaTopeImponible() {
        Liquidacion l = calculadora.calcular(new Trabajador(bd("3500000"), "Desierto", bd("0.0145"), bd("4.2"), true),
                new Mes(30, BigDecimal.ZERO, bd("300000"), BigDecimal.ZERO));
        assertEquals(bd("3468100"), l.imponibleTopado(), "87,8 UF");
        assertEquals(bd("397097"), monto(l.descuentos(), "AFP"));
        assertEquals(bd("242767"), monto(l.descuentos(), "Isapre"), "el 7 % supera al plan de 4,2 UF");
        assertEquals(bd("149318"), monto(l.descuentos(), "Impuesto único"));
        assertEquals(bd("3196158"), l.liquido());
    }

    @Test
    void isapreConPlanSobreEl7PorCientoSoloRebajaEl7DeLaBaseYTopaLaCesantia() {
        Liquidacion l = calculadora.calcular(new Trabajador(bd("6500000"), "Andes", bd("0.0127"), bd("6.5"), true),
                new Mes(30, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO));
        assertEquals(bd("256750"), monto(l.descuentos(), "Isapre"), "6,5 UF");
        assertEquals(bd("31260"), monto(l.descuentos(), "Seguro de cesantía"), "tope de 131,9 UF");
        assertEquals(bd("6044514"), l.baseTributable(), "solo se rebaja el 7 % legal, no el exceso del plan");
        assertEquals(bd("632718"), monto(l.descuentos(), "Impuesto único"));
        assertEquals(bd("5397813"), l.liquido());
    }

    @Test
    void impuestoEsContinuoEnLosLimitesDeTramo() {
        // En el límite de 30 UTM los dos tramos vecinos deben dar el mismo impuesto.
        BigDecimal base = bd("2040000");
        BigDecimal tramo1 = base.multiply(bd("0.04")).subtract(bd("0.54").multiply(bd("68000")));
        assertEquals(tramo1.setScale(0), calculadora.impuestoUnico(base));
        assertEquals(bd("0"), calculadora.impuestoUnico(bd("918000")), "13,5 UTM exactos: exento");
    }

    private static BigDecimal monto(List<Linea> lineas, String prefijo) {
        return lineas.stream().filter(l -> l.concepto().startsWith(prefijo)).map(Linea::monto)
                .findFirst().orElse(BigDecimal.ZERO);
    }

    private static Parametros.Tramo tramo(String desde, String factor, String rebaja) {
        return new Parametros.Tramo(bd(desde), bd(factor), bd(rebaja));
    }

    private static BigDecimal bd(String valor) {
        return new BigDecimal(valor);
    }
}
