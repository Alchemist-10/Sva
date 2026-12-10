import { randomBytes } from "node:crypto";

// UUIDv7 per RFC 9562 with method 1 (fixed-length dedicated counter): the 12 bits
// of rand_a plus the top 30 bits of rand_b form a 42-bit counter seeded randomly
// each new millisecond, so ids minted in the same millisecond still sort ascending.
const CTR_BITS = 42n;
const CTR_MAX = (1n << CTR_BITS) - 1n;

let lastMs = -1;
let ctr = 0n;

function seed(): bigint {
  // Top bit left clear so a millisecond has at least 2^41 increments of headroom.
  return BigInt(`0x${randomBytes(6).toString("hex")}`) & (CTR_MAX >> 1n);
}

export function newId(now: number = Date.now()): string {
  let ms = Math.max(Math.floor(now), 0);
  if (ms > lastMs) {
    lastMs = ms;
    ctr = seed();
  } else {
    ms = lastMs;
    ctr += 1n;
    if (ctr > CTR_MAX) {
      lastMs += 1;
      ms = lastMs;
      ctr = seed();
    }
  }
  const hi = (ctr >> 30n) & 0xfffn;
  const lo = ctr & 0x3fffffffn;
  const rnd = BigInt(`0x${randomBytes(4).toString("hex")}`);
  const v =
    (BigInt(ms) << 80n) | (0x7n << 76n) | (hi << 64n) | (0x2n << 62n) | (lo << 32n) | rnd;
  const h = v.toString(16).padStart(32, "0");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
