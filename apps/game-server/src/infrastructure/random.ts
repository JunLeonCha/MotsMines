import type { Random } from '../application/ports.js';
/** xorshift32; seed is chosen with crypto.randomBytes per room. For gameplay, never for tokens. */
export class SeededRandom implements Random {
  constructor(private seed: number) {
    if (!seed) this.seed = 0x9e3779b9;
  }
  next(): number {
    let x = this.seed;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.seed = x >>> 0;
    return this.seed / 4294967296;
  }
}
