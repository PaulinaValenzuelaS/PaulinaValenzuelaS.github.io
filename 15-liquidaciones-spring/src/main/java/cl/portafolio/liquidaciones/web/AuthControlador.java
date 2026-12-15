package cl.portafolio.liquidaciones.web;

import cl.portafolio.liquidaciones.seguridad.LimiteIntentos;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.ProviderManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** Entrega un JWT de 30 minutos a un usuario con credenciales válidas. */
@RestController
@RequestMapping("/api/auth")
public class AuthControlador {

    private static final Duration DURACION = Duration.ofMinutes(30);

    private final AuthenticationManager autenticador;
    private final JwtEncoder encoder;
    private final LimiteIntentos limite;

    AuthControlador(UserDetailsService usuarios, PasswordEncoder claves, JwtEncoder encoder, LimiteIntentos limite) {
        DaoAuthenticationProvider proveedor = new DaoAuthenticationProvider(usuarios);
        proveedor.setPasswordEncoder(claves);
        this.autenticador = new ProviderManager(proveedor);
        this.encoder = encoder;
        this.limite = limite;
    }

    /**
     * Credenciales de login.
     *
     * @param usuario nombre de usuario
     * @param clave   contraseña
     */
    record Credenciales(@NotBlank @Size(max = 50) String usuario, @NotBlank @Size(max = 200) String clave) { }

    /**
     * Token emitido.
     *
     * @param token     JWT
     * @param tipo      siempre "Bearer"
     * @param expiraEn  segundos de validez
     */
    record Token(String token, String tipo, long expiraEn) { }

    @PostMapping("/login")
    Token login(@Valid @RequestBody Credenciales credenciales) {
        if (limite.bloqueado(credenciales.usuario())) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                    "Demasiados intentos fallidos. Espera 15 minutos.");
        }
        Authentication autenticado;
        try {
            autenticado = autenticador.authenticate(
                    UsernamePasswordAuthenticationToken.unauthenticated(credenciales.usuario(), credenciales.clave()));
        } catch (AuthenticationException e) {
            limite.registrarFallo(credenciales.usuario());
            // Mismo mensaje si el usuario no existe o si la clave es incorrecta: no revela qué usuarios hay.
            throw new BadCredentialsException("Usuario o contraseña incorrectos");
        }
        limite.limpiarFallos(credenciales.usuario());
        List<String> roles = autenticado.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority).map(r -> r.replaceFirst("^ROLE_", "")).toList();
        Instant ahora = Instant.now();
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer("liquidaciones").subject(autenticado.getName())
                .issuedAt(ahora).expiresAt(ahora.plus(DURACION)).claim("roles", roles).build();
        String jwt = encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
                .getTokenValue();
        return new Token(jwt, "Bearer", DURACION.toSeconds());
    }
}
