package cl.portafolio.liquidaciones.web;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.web.servlet.MockMvc;

/** Prueba la API completa: seguridad, validaciones y cálculo, con la base en memoria. */
@SpringBootTest(properties = {
    "seguridad.jwt-secreto=clave-de-prueba-de-al-menos-32-caracteres",
    "seguridad.clave-admin=admin-prueba",
    "seguridad.clave-lector=lector-prueba"})
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class ApiTest {

    @Autowired
    MockMvc mvc;

    @Test
    void sinTokenResponde401() throws Exception {
        mvc.perform(get("/api/empleados")).andExpect(status().isUnauthorized());
    }

    @Test
    void tokenFalsoResponde401() throws Exception {
        mvc.perform(get("/api/empleados").header("Authorization", "Bearer abc.def.ghi"))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void loginEntregaTokenYPermiteConsultar() throws Exception {
        mvc.perform(get("/api/empleados").header("Authorization", bearer("lector", "lector-prueba")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$", hasSize(4)))
            .andExpect(header().string("X-Content-Type-Options", "nosniff"));
    }

    @Test
    void claveIncorrectaResponde401SinDecirSiElUsuarioExiste() throws Exception {
        String malaClave = mvc.perform(login("admin", "otra")).andExpect(status().isUnauthorized())
            .andReturn().getResponse().getContentAsString();
        String noExiste = mvc.perform(login("nadie", "otra")).andExpect(status().isUnauthorized())
            .andReturn().getResponse().getContentAsString();
        org.junit.jupiter.api.Assertions.assertEquals(
            JsonPath.read(malaClave, "$.detail"), (String) JsonPath.read(noExiste, "$.detail"));
    }

    @Test
    void cincoFallosBloqueanElLogin() throws Exception {
        for (int i = 0; i < 5; i++) {
            mvc.perform(login("admin", "otra")).andExpect(status().isUnauthorized());
        }
        mvc.perform(login("admin", "admin-prueba")).andExpect(status().isTooManyRequests());
    }

    @Test
    void lectorNoPuedeCrearEmpleados() throws Exception {
        mvc.perform(post("/api/empleados").header("Authorization", bearer("lector", "lector-prueba"))
                .contentType(MediaType.APPLICATION_JSON).content(nuevo("15555555-K")))
            .andExpect(status().isForbidden());
    }

    @Test
    void adminCreaEmpleadoYRechazaRutDuplicadoOInvalido() throws Exception {
        String token = bearer("admin", "admin-prueba");
        mvc.perform(post("/api/empleados").header("Authorization", token)
                .contentType(MediaType.APPLICATION_JSON).content(nuevo("10000013-k")))
            .andExpect(status().isCreated())
            .andExpect(header().string("Location", containsString("/api/empleados/")))
            .andExpect(jsonPath("$.rut").value("10000013-K"));
        mvc.perform(post("/api/empleados").header("Authorization", token)
                .contentType(MediaType.APPLICATION_JSON).content(nuevo("10000013-K")))
            .andExpect(status().isConflict());
        mvc.perform(post("/api/empleados").header("Authorization", token)
                .contentType(MediaType.APPLICATION_JSON).content(nuevo("10000013-1")))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.title").value("Bad Request"));
    }

    @Test
    void calculaLaLiquidacionDeUnEmpleado() throws Exception {
        mvc.perform(post("/api/empleados/2/liquidacion").header("Authorization", bearer("lector", "lector-prueba"))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"diasTrabajados\":30,\"horasExtra\":0,\"bonosImponibles\":0,\"noImponibles\":60000}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.totalImponible").value(1409396))
            .andExpect(jsonPath("$.liquido").value(1194425));
    }

    @Test
    void validaLasNovedadesDelMes() throws Exception {
        mvc.perform(post("/api/empleados/2/liquidacion").header("Authorization", bearer("lector", "lector-prueba"))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"diasTrabajados\":31,\"horasExtra\":-1,\"bonosImponibles\":0,\"noImponibles\":0}"))
            .andExpect(status().isBadRequest());
        mvc.perform(post("/api/empleados/99/liquidacion").header("Authorization", bearer("lector", "lector-prueba"))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"diasTrabajados\":30,\"horasExtra\":0,\"bonosImponibles\":0,\"noImponibles\":0}"))
            .andExpect(status().isNotFound());
    }

    private org.springframework.test.web.servlet.RequestBuilder login(String usuario, String clave) {
        return post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
            .content("{\"usuario\":\"" + usuario + "\",\"clave\":\"" + clave + "\"}");
    }

    private String bearer(String usuario, String clave) throws Exception {
        String json = mvc.perform(login(usuario, clave)).andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString();
        return "Bearer " + JsonPath.read(json, "$.token");
    }

    private static String nuevo(String rut) {
        return "{\"rut\":\"" + rut + "\",\"nombre\":\"Ana Prueba\",\"sueldoBase\":800000,"
            + "\"afp\":\"ANDES\",\"contrato\":\"INDEFINIDO\"}";
    }
}
