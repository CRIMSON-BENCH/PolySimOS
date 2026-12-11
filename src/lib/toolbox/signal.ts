// Signal-processing toolbox: FFT (radix-2 Cooley–Tukey, zero-padded to the next power of two),
// window functions, and convolution. Returned spectra are single-sided magnitude.

function nextPow2(n: number): number {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

/** In-place iterative radix-2 FFT on real/imag arrays (length must be a power of two). */
function fftInPlace(re: number[], im: number[]) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k], ui = im[i + k];
        const vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci;
        const vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ur + vr; im[i + k] = ui + vi;
        re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr; cr = ncr;
      }
    }
  }
}

export interface Spectrum {
  freq: number[]; // bin indices (or Hz if sampleRate given)
  mag: number[]; // single-sided magnitude
}

/** FFT magnitude of a real signal. `sampleRate` (Hz) scales the freq axis; default bin index. */
export function fft(signal: number[], sampleRate?: number): Spectrum {
  const N = nextPow2(signal.length);
  const re = new Array(N).fill(0);
  const im = new Array(N).fill(0);
  for (let i = 0; i < signal.length; i++) re[i] = signal[i];
  fftInPlace(re, im);
  const half = N >> 1;
  const freq: number[] = [];
  const mag: number[] = [];
  for (let k = 0; k < half; k++) {
    freq.push(sampleRate ? (k * sampleRate) / N : k);
    mag.push((2 * Math.hypot(re[k], im[k])) / signal.length);
  }
  return { freq, mag };
}

export function hann(n: number): number[] {
  return Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)));
}
export function hamming(n: number): number[] {
  return Array.from({ length: n }, (_, i) => 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (n - 1)));
}
export function blackman(n: number): number[] {
  return Array.from({ length: n }, (_, i) => 0.42 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)) + 0.08 * Math.cos((4 * Math.PI * i) / (n - 1)));
}

export function conv(a: number[], b: number[]): number[] {
  const out = new Array(a.length + b.length - 1).fill(0);
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) out[i + j] += a[i] * b[j];
  return out;
}
