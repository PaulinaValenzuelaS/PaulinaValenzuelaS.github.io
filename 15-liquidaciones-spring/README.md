# Liquidaciones de sueldo con Spring Boot

API REST que calcula liquidaciones de sueldo con las reglas chilenas: gratificación legal con tope, AFP, salud (Fonasa o isapre), seguro de cesantía e impuesto único por tramos. Guarda a los trabajadores en una base de datos y protege el acceso con usuarios, roles y tokens JWT.

Java 21 + Spring Boot 4 (Spring MVC, Spring Data JPA, Spring Security con OAuth2 Resource Server, Bean Validation) + H2 + JUnit 5.

> **Datos de ejemplo.** Los trabajadores y las AFP son ficticios, y los parámetros legales (UF, UTM, topes, comisiones y tramos) son valores de referencia de ejemplo. No uses este proyecto para liquidaciones reales.

## El problema

Calcular una liquidación en planillas es propenso a errores que se notan tarde: el tope imponible, la gratificación con su tope anual, el 7 % de salud frente a un plan de isapre más caro, que solo el 7 % legal rebaja la base del impuesto, y los tramos del impuesto único. Esta API concentra esas reglas en un solo lugar, probado.

## Cómo está hecho

```
POST /api/auth/login ──► JWT (30 min, roles en el token)
GET  /api/empleados                    LECTOR o ADMIN
POST /api/empleados                    solo ADMIN (valida RUT, sueldo, AFP)
POST /api/empleados/{id}/liquidacion   LECTOR o ADMIN
           │
           ▼
CalculadoraLiquidacion (Java puro, sin Spring) ◄── parámetros del período (application.properties)
```

- **El cálculo no depende del framework.** [`CalculadoraLiquidacion`](src/main/java/cl/portafolio/liquidaciones/calculo/CalculadoraLiquidacion.java) es Java puro con `BigDecimal` y redondeo explícito a pesos. Spring la crea una vez y la **inyecta** en el controlador (inyección de dependencias): el controlador nunca hace `new`.
- **Parámetros por configuración.** UF, UTM, topes y tramos vienen de [`application.properties`](src/main/resources/application.properties) con `@ConfigurationProperties`. Cambiar de período es cambiar la configuración, no el código.
- **Seguridad** ([`Seguridad.java`](src/main/java/cl/portafolio/liquidaciones/seguridad/Seguridad.java)):
  - API sin sesiones: cada pedido trae un JWT firmado con HS256.
  - Roles ADMIN y LECTOR; lo que no está permitido se niega (`denyAll`).
  - Contraseñas con BCrypt.
  - Secretos solo por variables de entorno: si falta la clave de firma o es corta, la aplicación no arranca.
  - 5 logins fallidos en 15 minutos bloquean al usuario (respuesta 429) para frenar ataques de fuerza bruta.
  - El login responde lo mismo si el usuario no existe o si la clave es incorrecta: no revela qué usuarios hay.
  - Cabeceras de seguridad de Spring Security y errores sin trazas internas.
- **Validaciones.** RUT con dígito verificador (anotación propia [`@Rut`](src/main/java/cl/portafolio/liquidaciones/dominio/Rut.java)), rangos de sueldo, días y horas. Los errores salen en formato Problem Details (RFC 9457): 400, 401, 403, 404, 409, 422 o 429.
- **Base de datos en 3FN.** [`schema.sql`](src/main/resources/schema.sql) crea `afp` y `empleado` con llave foránea, `UNIQUE` en el RUT y restricciones `CHECK`. Hibernate solo valida que las entidades calcen (`ddl-auto=validate`).

## Reglas del cálculo

| Concepto | Regla |
|---|---|
| Sueldo | Proporcional a los días trabajados (base 30) |
| Horas extra | Sueldo / 30 × 28 / 42 horas semanales × 1,5 |
| Gratificación legal | 25 % de lo devengado, con tope de 4,75 ingresos mínimos al año |
| AFP | 10 % + comisión, sobre la renta imponible con tope de 87,8 UF |
| Salud | 7 % (Fonasa), o el mayor entre el 7 % y el plan de isapre |
| Seguro de cesantía | 0,6 % solo con contrato indefinido, con tope de 131,9 UF |
| Impuesto único | Base tributable × factor del tramo − rebaja, en UTM. Solo el 7 % legal de salud rebaja la base |

## Ejecutar

Con JDK 21 y Maven 3.9, desde esta carpeta. Define los secretos (en PowerShell) y arranca:

```powershell
$env:JWT_SECRETO = -join ((1..48) | ForEach-Object { [char](Get-Random -Minimum 65 -Maximum 91) })
$env:CLAVE_ADMIN = 'elige-una-clave'
$env:CLAVE_LECTOR = 'elige-otra-clave'
mvn spring-boot:run
```

Pide un token y calcula una liquidación:

```powershell
$token = (Invoke-RestMethod -Method Post http://localhost:8080/api/auth/login -ContentType 'application/json' `
  -Body '{"usuario":"lector","clave":"elige-otra-clave"}').token
Invoke-RestMethod -Method Post http://localhost:8080/api/empleados/2/liquidacion -ContentType 'application/json' `
  -Headers @{ Authorization = "Bearer $token" } `
  -Body '{"diasTrabajados":30,"horasExtra":0,"bonosImponibles":0,"noImponibles":60000}'
```

## Demo en el navegador

[`demo/index.html`](demo/index.html) replica el cálculo en JavaScript ([`calculo.js`](demo/calculo.js)) para probarlo sin instalar nada. La prueba [`calculo.test.js`](demo/calculo.test.js) comprueba que la réplica dé los mismos montos que las pruebas de Java.

## Pruebas

```powershell
mvn test
node --test demo/
```

27 pruebas con JUnit 5:

- **Cálculo:** cuatro liquidaciones completas con montos calculados aparte (Fonasa e isapre, plazo fijo con días proporcionales y horas extra, topes imponible y de cesantía) y la continuidad del impuesto en los límites de tramo.
- **RUT:** dígitos verificadores correctos, `K` en mayúscula o minúscula, y formatos inválidos.
- **Límite de intentos:** bloqueo tras 5 fallos, por usuario, y desbloqueo al pasar la ventana (con un reloj controlado).
- **API con MockMvc:** 401 sin token o con token falso, 403 cuando LECTOR intenta crear, 409 por RUT duplicado, 400 por RUT inválido, 404 por empleado inexistente, 429 tras 5 fallos y el cálculo completo por HTTP.
