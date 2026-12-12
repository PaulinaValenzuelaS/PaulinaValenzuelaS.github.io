-- Análisis con CTE (WITH) y funciones de ventana (OVER).
-- Se carga después de modelo.sql. Las vistas suman todos los canales.
--
-- Una CTE es una consulta con nombre que se usa como tabla dentro de otra consulta.
-- Una función de ventana calcula sobre un grupo de filas (la "ventana") sin agruparlas:
-- cada fila conserva su detalle y además recibe el total, el puesto o el valor anterior.

DROP VIEW IF EXISTS v_mensual_acumulado;
DROP VIEW IF EXISTS v_ranking_productos;
DROP VIEW IF EXISTS v_pareto_clientes;

-- Tendencia mensual: acumulado del año, mes anterior, mismo mes del año anterior
-- y promedio móvil de 3 meses.
CREATE VIEW v_mensual_acumulado AS
WITH venta_mes AS (
    SELECT anio, mes, SUM(venta_neta_clp) AS venta_neta_clp
    FROM v_mensual
    GROUP BY anio, mes
)
SELECT anio, mes, venta_neta_clp,
       SUM(venta_neta_clp) OVER (PARTITION BY anio ORDER BY mes) AS acumulado_anio_clp,
       LAG(venta_neta_clp) OVER (ORDER BY anio, mes)              AS mes_anterior_clp,
       LAG(venta_neta_clp) OVER (PARTITION BY mes ORDER BY anio)  AS mismo_mes_anio_anterior_clp,
       ROUND(AVG(venta_neta_clp) OVER (
           ORDER BY anio, mes ROWS BETWEEN 2 PRECEDING AND CURRENT ROW
       )) AS promedio_movil_3m_clp
FROM venta_mes;

-- Ranking de productos dentro de su categoría y su participación en ella.
CREATE VIEW v_ranking_productos AS
WITH venta_producto AS (
    SELECT anio, sku, nombre, categoria,
           SUM(venta_neta_clp)             AS venta_neta_clp,
           SUM(venta_neta_clp - costo_clp) AS margen_clp
    FROM v_producto
    GROUP BY anio, sku, nombre, categoria
)
SELECT anio, categoria, sku, nombre, venta_neta_clp, margen_clp,
       RANK() OVER (PARTITION BY anio, categoria ORDER BY venta_neta_clp DESC) AS puesto_categoria,
       ROUND(100.0 * venta_neta_clp
             / SUM(venta_neta_clp) OVER (PARTITION BY anio, categoria), 1) AS participacion_pct
FROM venta_producto;

-- Análisis de Pareto (ABC) de clientes: A suma el primer 80 % de la venta,
-- B el siguiente 15 % y C el 5 % restante.
CREATE VIEW v_pareto_clientes AS
WITH venta_cliente AS (
    SELECT f.anio, cl.cliente_id, cl.segmento, SUM(v.venta_neta_clp) AS venta_neta_clp
    FROM fact_ventas v
    JOIN dim_fecha f    ON f.fecha_key = v.fecha_key
    JOIN dim_cliente cl ON cl.cliente_key = v.cliente_key
    GROUP BY f.anio, cl.cliente_id, cl.segmento
),
acumulado AS (
    SELECT *,
           ROW_NUMBER() OVER orden AS puesto,
           SUM(venta_neta_clp) OVER (orden ROWS UNBOUNDED PRECEDING) AS acumulado_clp,
           SUM(venta_neta_clp) OVER (PARTITION BY anio) AS total_anio_clp
    FROM venta_cliente
    WINDOW orden AS (PARTITION BY anio ORDER BY venta_neta_clp DESC, cliente_id)
)
SELECT anio, puesto, cliente_id, segmento, venta_neta_clp,
       ROUND(100.0 * acumulado_clp / total_anio_clp, 1) AS acumulado_pct,
       CASE
           WHEN acumulado_clp - venta_neta_clp < 0.80 * total_anio_clp THEN 'A'
           WHEN acumulado_clp - venta_neta_clp < 0.95 * total_anio_clp THEN 'B'
           ELSE 'C'
       END AS clase
FROM acumulado;
