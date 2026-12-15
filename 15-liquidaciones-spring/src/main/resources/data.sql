-- AFP y empleados FICTICIOS. Las comisiones son de ejemplo.
INSERT INTO afp (codigo, nombre, comision) VALUES
  ('ANDES', 'Andes', 0.0127),
  ('PACIFICO', 'Pacífico', 0.0058),
  ('DESIERTO', 'Desierto', 0.0145);

INSERT INTO empleado (rut, nombre, sueldo_base, afp_codigo, plan_isapre_uf, contrato) VALUES
  ('11111111-1', 'Camila Rojas Pérez', 650000, 'PACIFICO', NULL, 'PLAZO_FIJO'),
  ('12345678-5', 'Diego Muñoz Soto', 1200000, 'ANDES', NULL, 'INDEFINIDO'),
  ('22222222-2', 'Valentina Araya Díaz', 3500000, 'DESIERTO', 4.2, 'INDEFINIDO'),
  ('9876543-3', 'Tomás Fuentes Vega', 6500000, 'ANDES', 6.5, 'INDEFINIDO');
