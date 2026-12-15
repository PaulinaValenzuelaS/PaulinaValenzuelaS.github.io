package cl.portafolio.liquidaciones.dominio;

import jakarta.validation.Constraint;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import jakarta.validation.Payload;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/** Valida un RUT chileno con formato 12345678-5 y dígito verificador correcto (módulo 11). */
@Target({ElementType.FIELD, ElementType.PARAMETER, ElementType.RECORD_COMPONENT})
@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = Rut.Validador.class)
public @interface Rut {

    /** @return mensaje de error */
    String message() default "RUT inválido: revisa el formato (12345678-5) y el dígito verificador";

    /** @return grupos de validación */
    Class<?>[] groups() default {};

    /** @return carga adicional */
    Class<? extends Payload>[] payload() default {};

    /** Implementación del módulo 11. */
    class Validador implements ConstraintValidator<Rut, String> {

        @Override
        public boolean isValid(String valor, ConstraintValidatorContext contexto) {
            return valor == null || esValido(valor);
        }

        /**
         * @param rut RUT con guion, sin puntos
         * @return si el formato y el dígito verificador son correctos
         */
        public static boolean esValido(String rut) {
            if (!rut.matches("\\d{7,8}-[\\dkK]")) {
                return false;
            }
            String[] partes = rut.split("-");
            int suma = 0;
            int factor = 2;
            for (int i = partes[0].length() - 1; i >= 0; i--) {
                suma += (partes[0].charAt(i) - '0') * factor;
                factor = factor == 7 ? 2 : factor + 1;
            }
            int resto = 11 - suma % 11;
            char esperado = resto == 11 ? '0' : resto == 10 ? 'K' : (char) ('0' + resto);
            return Character.toUpperCase(partes[1].charAt(0)) == esperado;
        }
    }
}
