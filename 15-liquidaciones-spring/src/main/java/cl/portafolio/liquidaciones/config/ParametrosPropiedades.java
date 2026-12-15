package cl.portafolio.liquidaciones.config;

import cl.portafolio.liquidaciones.calculo.CalculadoraLiquidacion;
import cl.portafolio.liquidaciones.calculo.Parametros;
import java.math.BigDecimal;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Lee los parámetros legales desde {@code application.properties} (prefijo {@code liquidacion})
 * y crea la calculadora. Cambiar de período es cambiar la configuración, no el código.
 *
 * @param uf              valor de la UF
 * @param utm             valor de la UTM
 * @param ingresoMinimo   ingreso mínimo mensual
 * @param topeImponibleUf tope imponible AFP y salud en UF
 * @param topeCesantiaUf  tope del seguro de cesantía en UF
 * @param horasSemanales  jornada semanal
 * @param tramos          tramos del impuesto único
 */
@ConfigurationProperties("liquidacion")
public record ParametrosPropiedades(BigDecimal uf, BigDecimal utm, BigDecimal ingresoMinimo, BigDecimal topeImponibleUf,
                                    BigDecimal topeCesantiaUf, int horasSemanales, List<Parametros.Tramo> tramos) {

    /** Registra los parámetros y la calculadora como beans. */
    @Configuration
    @EnableConfigurationProperties(ParametrosPropiedades.class)
    static class Beans {

        @Bean
        Parametros parametros(ParametrosPropiedades p) {
            return new Parametros(p.uf(), p.utm(), p.ingresoMinimo(), p.topeImponibleUf(), p.topeCesantiaUf(),
                    p.horasSemanales(), p.tramos());
        }

        @Bean
        CalculadoraLiquidacion calculadora(Parametros parametros) {
            return new CalculadoraLiquidacion(parametros);
        }
    }
}
