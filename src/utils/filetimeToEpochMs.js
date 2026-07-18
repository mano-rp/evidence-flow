const EPOCH_DIFF_100NS = 116444736000000000n;

export function filetimeToEpochMs(low, high) {
  const filetime = (BigInt(high) << 32n) | BigInt(low >>> 0);
  const unixMs = Number((filetime - EPOCH_DIFF_100NS) / 10000n);
  return unixMs > 0 ? unixMs : null;
}

