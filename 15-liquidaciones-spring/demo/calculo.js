/**
 * Réplica en JavaScript de CalculadoraLiquidacion.java, para la demo en el navegador.
 * El código de referencia es el de Java; las pruebas de esta carpeta comparan ambos.
 */
(function (global) {
  'use strict';

  /** Parámetros DE EJEMPLO, los mismos de application.properties. */
  const PARAMETROS = {
    uf: 39500, utm: 68000, ingresoMinimo: 529000, topeImponibleUf: 87.8, topeCesantiaUf: 131.9, horasSemanales: 42,
    tramos: [[13.5, 0.04, 0.54], [30, 0.08, 1.74], [50, 0.135, 4.49], [70, 0.23, 11.14], [90, 0.304, 17.8],
      [120, 0.35, 23.32], [310, 0.4, 38.82]],
  };

  /** Redondeo a pesos, mitad hacia arriba (como RoundingMode.HALF_UP); corrige el ruido de coma flotante. */
  const pesos = x => Math.round(Math.round(x * 1e6) / 1e6);
  const coma = n => String(n).replace('.', ',');

  /** Impuesto único: factor del tramo por la base, menos la rebaja del tramo. */
  function impuestoUnico(base, p = PARAMETROS) {
    const enUtm = base / p.utm;
    const tramo = p.tramos.filter(t => enUtm > t[0]).pop();
    return tramo ? pesos(Math.max(0, base * tramo[1] - tramo[2] * p.utm)) : 0;
  }

  /**
   * @param {{sueldoBase:number, nombreAfp:string, comisionAfp:number, planIsapreUf:number|null, contratoIndefinido:boolean}} t
   * @param {{diasTrabajados:number, horasExtra:number, bonosImponibles:number, noImponibles:number}} mes
   */
  function calcular(t, mes, p = PARAMETROS) {
    const haberes = [];
    const sueldo = pesos(t.sueldoBase * mes.diasTrabajados / 30);
    haberes.push({ concepto: `Sueldo base (${mes.diasTrabajados} días)`, monto: sueldo, imponible: true });
    const horasExtra = pesos(t.sueldoBase / 30 * 28 / p.horasSemanales * 1.5 * mes.horasExtra);
    if (horasExtra > 0) haberes.push({ concepto: `Horas extra (${coma(mes.horasExtra)} h)`, monto: horasExtra, imponible: true });
    const bonos = pesos(mes.bonosImponibles);
    if (bonos > 0) haberes.push({ concepto: 'Bonos imponibles', monto: bonos, imponible: true });

    const devengado = sueldo + horasExtra + bonos;
    const gratificacion = Math.min(pesos(devengado * 0.25), pesos(p.ingresoMinimo * 4.75 / 12));
    haberes.push({ concepto: 'Gratificación legal', monto: gratificacion, imponible: true });
    const imponible = devengado + gratificacion;
    if (mes.noImponibles > 0) {
      haberes.push({ concepto: 'Colación y movilización (no imponible)', monto: pesos(mes.noImponibles), imponible: false });
    }

    const topado = Math.min(imponible, pesos(p.topeImponibleUf * p.uf));
    const descuentos = [];
    const afp = pesos(topado * (0.10 + t.comisionAfp));
    descuentos.push({ concepto: `AFP ${t.nombreAfp} (10 % + ${coma(+(t.comisionAfp * 100).toFixed(2))} % comisión)`, monto: afp });
    const saludLegal = pesos(topado * 0.07);
    let salud = saludLegal;
    let nombreSalud = 'Fonasa (7 %)';
    if (t.planIsapreUf != null) {
      salud = Math.max(saludLegal, pesos(t.planIsapreUf * p.uf));
      nombreSalud = `Isapre (plan de ${coma(t.planIsapreUf)} UF)`;
    }
    descuentos.push({ concepto: nombreSalud, monto: salud });
    let cesantia = 0;
    if (t.contratoIndefinido) {
      cesantia = pesos(Math.min(imponible, pesos(p.topeCesantiaUf * p.uf)) * 0.006);
      descuentos.push({ concepto: 'Seguro de cesantía (0,6 %)', monto: cesantia });
    }
    const baseTributable = imponible - afp - Math.min(salud, saludLegal) - cesantia;
    const impuesto = impuestoUnico(baseTributable, p);
    if (impuesto > 0) descuentos.push({ concepto: 'Impuesto único', monto: impuesto });

    const totalHaberes = haberes.reduce((s, l) => s + l.monto, 0);
    const totalDescuentos = descuentos.reduce((s, l) => s + l.monto, 0);
    return { haberes, descuentos, totalImponible: imponible, imponibleTopado: topado, baseTributable,
      totalHaberes, totalDescuentos, liquido: totalHaberes - totalDescuentos };
  }

  const api = { PARAMETROS, calcular, impuestoUnico };
  if (typeof module !== 'undefined') module.exports = api;
  else global.Liquidacion = api;
})(this);
