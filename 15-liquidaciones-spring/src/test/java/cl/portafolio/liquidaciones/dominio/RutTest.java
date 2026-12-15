package cl.portafolio.liquidaciones.dominio;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class RutTest {

    @ParameterizedTest
    @ValueSource(strings = {"12345678-5", "11111111-1", "9876543-3", "10000013-K", "10000013-k"})
    void aceptaRutConDigitoCorrecto(String rut) {
        assertTrue(Rut.Validador.esValido(rut));
    }

    @ParameterizedTest
    @ValueSource(strings = {"12345678-9", "12.345.678-5", "123456785", "1234-5", "abcdefgh-1", ""})
    void rechazaDigitoOFormatoIncorrecto(String rut) {
        assertFalse(Rut.Validador.esValido(rut));
    }
}
