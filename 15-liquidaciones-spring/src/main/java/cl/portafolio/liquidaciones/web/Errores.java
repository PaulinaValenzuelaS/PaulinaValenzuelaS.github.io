package cl.portafolio.liquidaciones.web;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/**
 * Respuestas de error en formato Problem Details (RFC 9457). Las validaciones (400) y los
 * {@code ResponseStatusException} ya salen en ese formato con {@code spring.mvc.problemdetails.enabled}.
 */
@RestControllerAdvice
class Errores {

    @ExceptionHandler(BadCredentialsException.class)
    ProblemDetail credenciales(BadCredentialsException e) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.UNAUTHORIZED, e.getMessage());
    }
}
