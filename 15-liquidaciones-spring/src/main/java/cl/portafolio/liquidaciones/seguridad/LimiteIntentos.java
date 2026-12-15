package cl.portafolio.liquidaciones.seguridad;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

/**
 * Limita los intentos fallidos de login por usuario para frenar ataques de fuerza bruta:
 * 5 fallos en 15 minutos bloquean al usuario hasta que el fallo más antiguo salga de la ventana.
 * Se guarda en memoria; con varias instancias habría que usar un almacén compartido (por ejemplo, Redis).
 */
@Component
public class LimiteIntentos {

    static final int MAXIMO = 5;
    static final Duration VENTANA = Duration.ofMinutes(15);

    private final Map<String, Deque<Instant>> fallos = new ConcurrentHashMap<>();
    private final Clock reloj;

    /** Usa el reloj del sistema. */
    public LimiteIntentos() {
        this(Clock.systemUTC());
    }

    LimiteIntentos(Clock reloj) {
        this.reloj = reloj;
    }

    /**
     * @param usuario nombre de usuario
     * @return si el usuario está bloqueado por demasiados fallos
     */
    public boolean bloqueado(String usuario) {
        Deque<Instant> lista = fallos.get(usuario);
        if (lista == null) {
            return false;
        }
        synchronized (lista) {
            limpiar(lista);
            return lista.size() >= MAXIMO;
        }
    }

    /** @param usuario usuario que falló el login */
    public void registrarFallo(String usuario) {
        Deque<Instant> lista = fallos.computeIfAbsent(usuario, u -> new ArrayDeque<>());
        synchronized (lista) {
            limpiar(lista);
            lista.addLast(reloj.instant());
        }
    }

    /** @param usuario usuario que entró bien: se olvidan sus fallos */
    public void limpiarFallos(String usuario) {
        fallos.remove(usuario);
    }

    private void limpiar(Deque<Instant> lista) {
        Instant limite = reloj.instant().minus(VENTANA);
        while (!lista.isEmpty() && lista.peekFirst().isBefore(limite)) {
            lista.removeFirst();
        }
    }
}
