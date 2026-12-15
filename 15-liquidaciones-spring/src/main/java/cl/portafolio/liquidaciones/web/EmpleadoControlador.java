package cl.portafolio.liquidaciones.web;

import cl.portafolio.liquidaciones.calculo.CalculadoraLiquidacion;
import cl.portafolio.liquidaciones.calculo.CalculadoraLiquidacion.Liquidacion;
import cl.portafolio.liquidaciones.dominio.Afp;
import cl.portafolio.liquidaciones.dominio.AfpRepositorio;
import cl.portafolio.liquidaciones.dominio.Empleado;
import cl.portafolio.liquidaciones.dominio.EmpleadoRepositorio;
import cl.portafolio.liquidaciones.dominio.Rut;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.net.URI;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** Empleados y cálculo de su liquidación. */
@RestController
@RequestMapping("/api")
public class EmpleadoControlador {

    private final EmpleadoRepositorio empleados;
    private final AfpRepositorio afps;
    private final CalculadoraLiquidacion calculadora;

    EmpleadoControlador(EmpleadoRepositorio empleados, AfpRepositorio afps, CalculadoraLiquidacion calculadora) {
        this.empleados = empleados;
        this.afps = afps;
        this.calculadora = calculadora;
    }

    /**
     * Datos para crear un empleado.
     *
     * @param rut          RUT con guion y sin puntos
     * @param nombre       nombre completo
     * @param sueldoBase   sueldo base mensual, no menor al ingreso mínimo de ejemplo
     * @param afp          código de la AFP
     * @param planIsapreUf plan de isapre en UF, o vacío para Fonasa
     * @param contrato     INDEFINIDO o PLAZO_FIJO
     */
    record NuevoEmpleado(@NotBlank @Rut String rut, @NotBlank @Size(max = 120) String nombre,
                         @NotNull @DecimalMin("529000") @DecimalMax("50000000") BigDecimal sueldoBase,
                         @NotBlank String afp, @DecimalMin("0.1") @DecimalMax("50") BigDecimal planIsapreUf,
                         @NotNull Empleado.Contrato contrato) { }

    /**
     * Novedades del mes para calcular la liquidación.
     *
     * @param diasTrabajados  días trabajados (1 a 30)
     * @param horasExtra      horas extra
     * @param bonosImponibles bonos imponibles en pesos
     * @param noImponibles    colación y movilización en pesos
     */
    record NovedadesMes(@Min(1) @Max(30) int diasTrabajados, @NotNull @PositiveOrZero @DecimalMax("100") BigDecimal horasExtra,
                        @NotNull @PositiveOrZero BigDecimal bonosImponibles, @NotNull @PositiveOrZero BigDecimal noImponibles) { }

    /**
     * Vista de un empleado.
     *
     * @param id           id
     * @param rut          RUT
     * @param nombre       nombre
     * @param sueldoBase   sueldo base
     * @param afp          nombre de la AFP
     * @param planIsapreUf plan de isapre o {@code null}
     * @param contrato     tipo de contrato
     */
    record EmpleadoVista(Long id, String rut, String nombre, BigDecimal sueldoBase, String afp, BigDecimal planIsapreUf,
                         Empleado.Contrato contrato) {
        static EmpleadoVista de(Empleado e) {
            return new EmpleadoVista(e.getId(), e.getRut(), e.getNombre(), e.getSueldoBase(), e.getAfp().getNombre(),
                    e.getPlanIsapreUf(), e.getContrato());
        }
    }

    @GetMapping("/empleados")
    @Transactional(readOnly = true)
    List<EmpleadoVista> listar() {
        return empleados.findAll().stream().map(EmpleadoVista::de).toList();
    }

    @GetMapping("/empleados/{id}")
    @Transactional(readOnly = true)
    EmpleadoVista obtener(@PathVariable long id) {
        return EmpleadoVista.de(buscar(id));
    }

    @PostMapping("/empleados")
    @Transactional
    ResponseEntity<EmpleadoVista> crear(@Valid @RequestBody NuevoEmpleado datos) {
        String rut = datos.rut().toUpperCase();
        if (empleados.existsByRut(rut)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Ya existe un empleado con el RUT " + rut);
        }
        Afp afp = afps.findById(datos.afp()).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.UNPROCESSABLE_CONTENT, "No existe la AFP " + datos.afp()));
        Empleado nuevo = empleados.save(new Empleado(rut, datos.nombre().trim(), datos.sueldoBase(), afp,
                datos.planIsapreUf(), datos.contrato()));
        return ResponseEntity.created(URI.create("/api/empleados/" + nuevo.getId())).body(EmpleadoVista.de(nuevo));
    }

    @PostMapping("/empleados/{id}/liquidacion")
    @Transactional(readOnly = true)
    Liquidacion liquidacion(@PathVariable long id, @Valid @RequestBody NovedadesMes mes) {
        Empleado e = buscar(id);
        CalculadoraLiquidacion.Trabajador trabajador = new CalculadoraLiquidacion.Trabajador(e.getSueldoBase(),
                e.getAfp().getNombre(), e.getAfp().getComision(), e.getPlanIsapreUf(),
                e.getContrato() == Empleado.Contrato.INDEFINIDO);
        return calculadora.calcular(trabajador, new CalculadoraLiquidacion.Mes(mes.diasTrabajados(), mes.horasExtra(),
                mes.bonosImponibles(), mes.noImponibles()));
    }

    private Empleado buscar(long id) {
        return empleados.findById(id).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "No existe el empleado " + id));
    }
}
