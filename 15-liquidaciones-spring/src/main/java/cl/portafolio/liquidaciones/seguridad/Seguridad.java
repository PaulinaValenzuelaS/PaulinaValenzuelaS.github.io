package cl.portafolio.liquidaciones.seguridad;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import java.nio.charset.StandardCharsets;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;

/**
 * Seguridad de la API.
 *
 * <ul>
 *   <li>Sin sesiones: cada pedido trae un JWT firmado con HS256 ({@code Authorization: Bearer ...}).
 *   Por eso CSRF no aplica: el navegador no envía el token de forma automática.</li>
 *   <li>Roles: ADMIN crea empleados; LECTOR solo consulta y calcula.</li>
 *   <li>Secretos fuera del código: la clave de firma y las contraseñas vienen de variables de
 *   entorno, y si faltan la aplicación no arranca.</li>
 *   <li>Contraseñas con BCrypt y cabeceras de seguridad por defecto de Spring Security.</li>
 * </ul>
 */
@Configuration
public class Seguridad {

    private static final int LARGO_MINIMO_SECRETO = 32;

    @Bean
    SecurityFilterChain filtros(HttpSecurity http) throws Exception {
        http.csrf(csrf -> csrf.disable())
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(a -> a
                .requestMatchers(HttpMethod.POST, "/api/auth/login").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/empleados").hasRole("ADMIN")
                .requestMatchers("/api/**").hasAnyRole("ADMIN", "LECTOR")
                .anyRequest().denyAll())
            .oauth2ResourceServer(o -> o.jwt(j -> j.jwtAuthenticationConverter(convertidorRoles())));
        return http.build();
    }

    /** Lee los roles del claim {@code roles} del token. */
    private static JwtAuthenticationConverter convertidorRoles() {
        JwtGrantedAuthoritiesConverter roles = new JwtGrantedAuthoritiesConverter();
        roles.setAuthoritiesClaimName("roles");
        roles.setAuthorityPrefix("ROLE_");
        JwtAuthenticationConverter convertidor = new JwtAuthenticationConverter();
        convertidor.setJwtGrantedAuthoritiesConverter(roles);
        return convertidor;
    }

    @Bean
    SecretKey claveFirma(@Value("${seguridad.jwt-secreto}") String secreto) {
        if (secreto.getBytes(StandardCharsets.UTF_8).length < LARGO_MINIMO_SECRETO) {
            throw new IllegalStateException("JWT_SECRETO debe tener al menos " + LARGO_MINIMO_SECRETO + " caracteres");
        }
        return new SecretKeySpec(secreto.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
    }

    @Bean
    JwtEncoder jwtEncoder(SecretKey clave) {
        return new NimbusJwtEncoder(new ImmutableSecret<>(clave));
    }

    @Bean
    JwtDecoder jwtDecoder(SecretKey clave) {
        return NimbusJwtDecoder.withSecretKey(clave).macAlgorithm(MacAlgorithm.HS256).build();
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    /** Usuarios de la demo. Sus contraseñas vienen de variables de entorno y se guardan con BCrypt. */
    @Bean
    UserDetailsService usuarios(PasswordEncoder encoder, @Value("${seguridad.clave-admin}") String claveAdmin,
                                @Value("${seguridad.clave-lector}") String claveLector) {
        return new InMemoryUserDetailsManager(
            User.withUsername("admin").password(encoder.encode(claveAdmin)).roles("ADMIN").build(),
            User.withUsername("lector").password(encoder.encode(claveLector)).roles("LECTOR").build());
    }
}
