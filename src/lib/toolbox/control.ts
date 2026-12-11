// Control toolbox for the standard 2nd-order system G(s) = ωn² / (s² + 2ζωn s + ωn²):
// step response, Bode (frequency response), and pole locations.

export interface XY {
  xs: number[];
  ys: number[];
}

/** Unit-step response of a 2nd-order system. */
export function stepResponse(wn: number, zeta: number, tEnd = 10, n = 500): XY {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = (tEnd * i) / n;
    let y: number;
    if (zeta < 1) {
      const wd = wn * Math.sqrt(1 - zeta * zeta);
      y = 1 - Math.exp(-zeta * wn * t) * (Math.cos(wd * t) + (zeta / Math.sqrt(1 - zeta * zeta)) * Math.sin(wd * t));
    } else if (zeta === 1) {
      y = 1 - Math.exp(-wn * t) * (1 + wn * t);
    } else {
      const s1 = -wn * (zeta - Math.sqrt(zeta * zeta - 1));
      const s2 = -wn * (zeta + Math.sqrt(zeta * zeta - 1));
      y = 1 - (s1 * Math.exp(s2 * t) - s2 * Math.exp(s1 * t)) / (s1 - s2);
    }
    xs.push(t);
    ys.push(y);
  }
  return { xs, ys };
}

export interface Bode {
  w: number[];
  magDb: number[];
  phaseDeg: number[];
}

/** Bode magnitude (dB) and phase (deg) over a log frequency sweep. */
export function bode(wn: number, zeta: number, wMin = 0.01, wMax = 100, n = 200): Bode {
  const w: number[] = [];
  const magDb: number[] = [];
  const phaseDeg: number[] = [];
  const l0 = Math.log10(wMin), l1 = Math.log10(wMax);
  for (let i = 0; i <= n; i++) {
    const wi = Math.pow(10, l0 + ((l1 - l0) * i) / n);
    const reDen = wn * wn - wi * wi;
    const imDen = 2 * zeta * wn * wi;
    const num = wn * wn;
    const mag = num / Math.hypot(reDen, imDen);
    const phase = -Math.atan2(imDen, reDen);
    w.push(wi);
    magDb.push(20 * Math.log10(mag));
    phaseDeg.push((phase * 180) / Math.PI);
  }
  return { w, magDb, phaseDeg };
}

/** Pole locations of the 2nd-order system. */
export function poles(wn: number, zeta: number): { re: number; im: number }[] {
  if (zeta < 1) {
    const wd = wn * Math.sqrt(1 - zeta * zeta);
    return [{ re: -zeta * wn, im: wd }, { re: -zeta * wn, im: -wd }];
  }
  const d = wn * Math.sqrt(zeta * zeta - 1);
  return [{ re: -zeta * wn + d, im: 0 }, { re: -zeta * wn - d, im: 0 }];
}
