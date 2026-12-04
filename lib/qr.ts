// Client-side ISO/IEC 18004 QR Code encoder (Byte mode, Error Correction Level M, Versions 1–15).
// Runs purely in the browser with zero network calls or external dependencies, so URL fragments
// (#k and #pk) never leave the sender's device.

// [dataCodewords, ecCodewordsPerBlock, group1Blocks, group2Blocks] for EC Level M, Versions 1–15.
const EC_M_SPECS: readonly [number, number, number, number][] = [
  [16, 10, 1, 0],
  [28, 16, 1, 0],
  [44, 26, 1, 0],
  [64, 18, 2, 0],
  [86, 24, 2, 0],
  [108, 16, 4, 0],
  [124, 18, 4, 0],
  [154, 22, 2, 2],
  [182, 22, 3, 2],
  [216, 26, 4, 1],
  [254, 30, 1, 4],
  [290, 22, 6, 2],
  [334, 22, 8, 1],
  [365, 24, 4, 5],
  [415, 24, 5, 5],
];

const encoder = new TextEncoder();

function gfMul(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >> 7) * 0x11d);
    z ^= ((y >> i) & 1) * x;
  }
  return z;
}

function rsGenerator(degree: number): Uint8Array {
  const poly = new Uint8Array(degree);
  poly[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      poly[j] = gfMul(poly[j], root) ^ (j + 1 < degree ? poly[j + 1] : 0);
    }
    root = gfMul(root, 0x02);
  }
  return poly;
}

function rsRemainder(data: Uint8Array, poly: Uint8Array): Uint8Array {
  const result = new Uint8Array(poly.length);
  for (const byte of data) {
    const factor = byte ^ result[0];
    result.copyWithin(0, 1);
    result[result.length - 1] = 0;
    for (let i = 0; i < poly.length; i++) result[i] ^= gfMul(poly[i], factor);
  }
  return result;
}

function pickVersion(byteLength: number): number {
  for (let version = 1; version <= EC_M_SPECS.length; version++) {
    const countBits = version < 10 ? 8 : 16;
    const neededBits = 4 + countBits + byteLength * 8;
    if (neededBits <= EC_M_SPECS[version - 1][0] * 8) return version;
  }
  throw new Error('URL is too long for QR code');
}

function buildCodewords(bytes: Uint8Array, version: number): Uint8Array {
  const [dataCodewords, ecPerBlock, g1, g2] = EC_M_SPECS[version - 1];
  const countBits = version < 10 ? 8 : 16;
  const capacityBits = dataCodewords * 8;
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, countBits);
  for (const byte of bytes) pushBits(byte, 8);
  pushBits(0, Math.min(4, capacityBits - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);

  const data = new Uint8Array(dataCodewords);
  for (let i = 0; i < bits.length / 8; i++) {
    let byte = 0;
    for (let b = 0; b < 8; b++) byte = (byte << 1) | bits[i * 8 + b];
    data[i] = byte;
  }
  for (let i = bits.length / 8, pad = 0; i < dataCodewords; i++, pad ^= 1) {
    data[i] = pad ? 0x11 : 0xec;
  }

  const totalBlocks = g1 + g2;
  const shortLen = Math.floor(dataCodewords / totalBlocks);
  const poly = rsGenerator(ecPerBlock);
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (let b = 0; b < totalBlocks; b++) {
    const len = b < g1 ? shortLen : shortLen + 1;
    const block = data.subarray(offset, offset + len);
    offset += len;
    dataBlocks.push(block);
    ecBlocks.push(rsRemainder(block, poly));
  }

  const out = new Uint8Array(dataCodewords + totalBlocks * ecPerBlock);
  let pos = 0;
  const maxDataLen = g2 > 0 ? shortLen + 1 : shortLen;
  for (let i = 0; i < maxDataLen; i++) {
    for (let b = 0; b < totalBlocks; b++) {
      if (i < dataBlocks[b].length) out[pos++] = dataBlocks[b][i];
    }
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (let b = 0; b < totalBlocks; b++) out[pos++] = ecBlocks[b][i];
  }
  return out;
}

function alignmentPositions(version: number, size: number): number[] {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2;
  const step = Math.ceil((size - 13) / (count - 1) / 2) * 2;
  const result = new Array<number>(count);
  result[0] = 6;
  for (let i = count - 1, pos = size - 7; i >= 1; i--, pos -= step) result[i] = pos;
  return result;
}

function drawFunctionPatterns(version: number, modules: Uint8Array, isFunc: Uint8Array, size: number) {
  const setFunc = (r: number, c: number, dark: boolean) => {
    modules[r * size + c] = dark ? 1 : 0;
    isFunc[r * size + c] = 1;
  };

  for (let i = 0; i < size; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Three 7x7 finder patterns + 1-module white separators.
  for (const [fr, fc] of [[0, 0], [0, size - 7], [size - 7, 0]]) {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = fr + dr;
        const c = fc + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inFinder = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const edge = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const core = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFunc(r, c, inFinder && (edge || core));
      }
    }
  }

  // 5x5 alignment patterns (skipping the three finder corners).
  const align = alignmentPositions(version, size);
  for (let i = 0; i < align.length; i++) {
    for (let j = 0; j < align.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === align.length - 1) || (i === align.length - 1 && j === 0)) continue;
      const cr = align[i];
      const cc = align[j];
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          setFunc(cr + dr, cc + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
        }
      }
    }
  }

  // Reserve format info modules & dark module; filled per mask later.
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFunc(i, 8, false);
      setFunc(8, i, false);
    }
  }
  for (let i = 0; i < 8; i++) setFunc(8, size - 1 - i, false);
  for (let i = 0; i < 7; i++) setFunc(size - 7 + i, 8, false);
  setFunc(size - 8, 8, true);

  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >> 11) * 0x1f25);
    const vbits = (version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const dark = ((vbits >> i) & 1) === 1;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFunc(a, b, dark);
      setFunc(b, a, dark);
    }
  }
}

function writeFormatBits(modules: Uint8Array, size: number, mask: number) {
  // EC Level M format indicator is 00 (0).
  const data = (0b00 << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
  const bits = ((data << 10) | rem) ^ 0x5412;
  const bit = (i: number) => (bits >> i) & 1;

  for (let i = 0; i <= 5; i++) modules[i * size + 8] = bit(i);
  modules[7 * size + 8] = bit(6);
  modules[8 * size + 8] = bit(7);
  modules[8 * size + 7] = bit(8);
  for (let i = 9; i < 15; i++) modules[8 * size + (14 - i)] = bit(i);

  for (let i = 0; i < 8; i++) modules[8 * size + (size - 1 - i)] = bit(i);
  for (let i = 8; i < 15; i++) modules[(size - 15 + i) * size + 8] = bit(i);
  modules[(size - 8) * size + 8] = 1;
}

function maskBit(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return ((((r * c) % 2) + ((r * c) % 3)) % 2) === 0;
    default: return ((((r + c) % 2) + ((r * c) % 3)) % 2) === 0;
  }
}

function penaltyScore(m: Uint8Array, size: number): number {
  let score = 0;

  // Rule 1 & 3: runs of >= 5 and 1:1:3:1:1 finder-like patterns with 4 light modules.
  const scanLine = (at: (i: number) => number) => {
    let runColor = at(0);
    let runLen = 1;
    for (let i = 1; i < size; i++) {
      const c = at(i);
      if (c === runColor) {
        runLen++;
        if (runLen === 5) score += 3;
        else if (runLen > 5) score += 1;
      } else {
        runColor = c;
        runLen = 1;
      }
    }
    for (let i = 0; i <= size - 11; i++) {
      const p1 =
        at(i) === 1 && at(i + 1) === 0 && at(i + 2) === 1 && at(i + 3) === 1 && at(i + 4) === 1 &&
        at(i + 5) === 0 && at(i + 6) === 1 && at(i + 7) === 0 && at(i + 8) === 0 && at(i + 9) === 0 && at(i + 10) === 0;
      const p2 =
        at(i) === 0 && at(i + 1) === 0 && at(i + 2) === 0 && at(i + 3) === 0 && at(i + 4) === 1 &&
        at(i + 5) === 0 && at(i + 6) === 1 && at(i + 7) === 1 && at(i + 8) === 1 && at(i + 9) === 0 && at(i + 10) === 1;
      if (p1 || p2) score += 40;
    }
  };

  for (let r = 0; r < size; r++) scanLine((c) => m[r * size + c]);
  for (let c = 0; c < size; c++) scanLine((r) => m[r * size + c]);

  // Rule 2: 2x2 same-colored blocks.
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = m[r * size + c];
      if (v === m[r * size + c + 1] && v === m[(r + 1) * size + c] && v === m[(r + 1) * size + c + 1]) {
        score += 3;
      }
    }
  }

  // Rule 4: dark/light ratio.
  let dark = 0;
  for (let i = 0; i < m.length; i++) dark += m[i];
  const total = size * size;
  const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
  if (k > 0) score += k * 10;

  return score;
}

export type QrMatrix = { size: number; modules: Uint8Array };

export function encodeQr(text: string): QrMatrix {
  const bytes = encoder.encode(text);
  const version = pickVersion(bytes.length);
  const size = version * 4 + 17;
  const base = new Uint8Array(size * size);
  const isFunc = new Uint8Array(size * size);
  drawFunctionPatterns(version, base, isFunc, size);

  // Place codewords in 2-column upward/downward zig-zags (skipping vertical timing col 6).
  const codewords = buildCodewords(bytes, version);
  let bitIdx = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const upward = ((right + 1) & 2) === 0;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (isFunc[r * size + c]) continue;
        let dark = 0;
        if (bitIdx < codewords.length * 8) {
          dark = (codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1;
          bitIdx++;
        }
        base[r * size + c] = dark;
      }
    }
  }

  let bestModules = base;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const candidate = base.slice();
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!isFunc[r * size + c] && maskBit(mask, r, c)) {
          candidate[r * size + c] ^= 1;
        }
      }
    }
    writeFormatBits(candidate, size, mask);
    const score = penaltyScore(candidate, size);
    if (score < bestScore) {
      bestScore = score;
      bestModules = candidate;
    }
  }

  return { size, modules: bestModules };
}

/** Builds a compact SVG path ("M...h...v1h...z") with a 4-module quiet zone around the QR matrix. */
export function qrSvgData(text: string, margin = 4): { viewBoxSize: number; path: string } {
  const { size, modules } = encodeQr(text);
  let path = '';
  for (let r = 0; r < size; r++) {
    let c = 0;
    while (c < size) {
      if (!modules[r * size + c]) { c++; continue; }
      let run = 1;
      while (c + run < size && modules[r * size + c + run]) run++;
      path += `M${c + margin} ${r + margin}h${run}v1h-${run}z`;
      c += run;
    }
  }
  return { viewBoxSize: size + margin * 2, path };
}
