package cl.portafolio.liquidaciones.seguridad;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

class LimiteIntentosTest {

    /** Reloj que se puede adelantar a mano. */
    static final class RelojManual extends Clock {
        Instant ahora = Instant.parse("2026-12-15T10:00:00Z");

        @Override public ZoneOffset getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(java.time.ZoneId zona) { return this; }
        @Override public Instant instant() { return ahora; }
    }

    @Test
    void bloqueaTrasCincoFallosYDesbloqueaCuandoPasaLaVentana() {
        RelojManual reloj = new RelojManual();
        LimiteIntentos limite = new LimiteIntentos(reloj);
        for (int i = 0; i < 4; i++) {
            limite.registrarFallo("admin");
        }
        assertFalse(limite.bloqueado("admin"));
        limite.registrarFallo("admin");
        assertTrue(limite.bloqueado("admin"));
        assertFalse(limite.bloqueado("lector"), "el bloqueo es por usuario");
        reloj.ahora = reloj.ahora.plus(Duration.ofMinutes(16));
        assertFalse(limite.bloqueado("admin"));
    }

    @Test
    void unLoginCorrectoBorraLosFallos() {
        LimiteIntentos limite = new LimiteIntentos(new RelojManual());
        for (int i = 0; i < 5; i++) {
            limite.registrarFallo("admin");
        }
        limite.limpiarFallos("admin");
        assertFalse(limite.bloqueado("admin"));
    }
}
