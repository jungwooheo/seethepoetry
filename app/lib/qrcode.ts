// ISO/IEC 18004 준수 순수 TypeScript QR 코드 생성기 (Byte 모드, 오류 복원 수준 M, Version 1~10)
// 외부 네트워크 API나 외부 패키지 의존성 없이 브라우저와 서버에서 즉시 스캔 가능한 QR 매트릭스를 생성합니다.

interface VersionSpec {
  version: number;
  size: number;
  totalCodewords: number;
  eccPerBlock: number;
  blocks: Array<[count: number, dataCodewords: number]>;
  alignPositions: number[];
}

// ECC Level M 기준 Version 1~10 명세
const VERSION_SPECS: VersionSpec[] = [
  { version: 1, size: 21, totalCodewords: 26, eccPerBlock: 10, blocks: [[1, 16]], alignPositions: [] },
  { version: 2, size: 25, totalCodewords: 44, eccPerBlock: 16, blocks: [[1, 28]], alignPositions: [6, 18] },
  { version: 3, size: 29, totalCodewords: 70, eccPerBlock: 26, blocks: [[1, 44]], alignPositions: [6, 22] },
  { version: 4, size: 33, totalCodewords: 100, eccPerBlock: 18, blocks: [[2, 32]], alignPositions: [6, 26] },
  { version: 5, size: 37, totalCodewords: 134, eccPerBlock: 24, blocks: [[2, 43]], alignPositions: [6, 30] },
  { version: 6, size: 41, totalCodewords: 172, eccPerBlock: 16, blocks: [[4, 27]], alignPositions: [6, 34] },
  { version: 7, size: 45, totalCodewords: 196, eccPerBlock: 18, blocks: [[4, 31]], alignPositions: [6, 22, 38] },
  { version: 8, size: 49, totalCodewords: 242, eccPerBlock: 22, blocks: [[2, 38], [2, 39]], alignPositions: [6, 24, 42] },
  { version: 9, size: 53, totalCodewords: 292, eccPerBlock: 22, blocks: [[3, 36], [2, 37]], alignPositions: [6, 26, 46] },
  { version: 10, size: 57, totalCodewords: 346, eccPerBlock: 26, blocks: [[4, 43], [1, 44]], alignPositions: [6, 28, 50] },
];

// GF(256) (원시 다항식 x^8 + x^4 + x^3 + x^2 + 1 = 0x11d)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function getGeneratorPoly(degree: number): Uint8Array {
  let poly: number[] = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return Uint8Array.from(poly);
}

export function computeReedSolomonEcc(data: Uint8Array, eccCount: number): Uint8Array {
  const gen = getGeneratorPoly(eccCount);
  const rem = new Uint8Array(eccCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[eccCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < eccCount; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

function totalDataCodewords(spec: VersionSpec): number {
  return spec.blocks.reduce((sum, [cnt, dc]) => sum + cnt * dc, 0);
}

function chooseVersion(byteLength: number): VersionSpec {
  for (const spec of VERSION_SPECS) {
    const countBits = spec.version >= 10 ? 16 : 8;
    const totalDataBits = totalDataCodewords(spec) * 8;
    const headerAndPayloadBits = 4 + countBits + byteLength * 8;
    if (headerAndPayloadBits <= totalDataBits) {
      return spec;
    }
  }
  throw new Error('QR 코드로 인코딩할 URL 길이가 지원 범위(최대 Version 10)를 초과했습니다.');
}

function buildDataCodewords(bytes: Uint8Array, spec: VersionSpec): Uint8Array {
  const dataCapacity = totalDataCodewords(spec);
  const totalBits = dataCapacity * 8;
  const bits: number[] = [];

  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >>> i) & 1);
    }
  };

  // Mode indicator: Byte (0100)
  pushBits(0b0100, 4);
  // Character count indicator
  pushBits(bytes.length, spec.version >= 10 ? 16 : 8);
  // Payload bytes
  for (const b of bytes) {
    pushBits(b, 8);
  }
  // Terminator (up to 4 zeros)
  const terminatorLen = Math.min(4, totalBits - bits.length);
  pushBits(0, terminatorLen);
  // Pad to byte boundary
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }
  // Pad bytes 0xEC, 0x11
  const out = new Uint8Array(dataCapacity);
  let byteIdx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let j = 0; j < 8; j++) val = (val << 1) | bits[i + j];
    out[byteIdx++] = val;
  }
  const padBytes = [0xec, 0x11];
  let padTurn = 0;
  while (byteIdx < dataCapacity) {
    out[byteIdx++] = padBytes[padTurn % 2];
    padTurn++;
  }
  return out;
}

function interleaveBlocks(data: Uint8Array, spec: VersionSpec): Uint8Array {
  const dataBlocks: Uint8Array[] = [];
  const eccBlocks: Uint8Array[] = [];
  let offset = 0;

  for (const [count, dc] of spec.blocks) {
    for (let i = 0; i < count; i++) {
      const slice = data.slice(offset, offset + dc);
      offset += dc;
      dataBlocks.push(slice);
      eccBlocks.push(computeReedSolomonEcc(slice, spec.eccPerBlock));
    }
  }

  const maxDataLen = Math.max(...dataBlocks.map(b => b.length));
  const result = new Uint8Array(spec.totalCodewords);
  let outIdx = 0;

  for (let col = 0; col < maxDataLen; col++) {
    for (const blk of dataBlocks) {
      if (col < blk.length) result[outIdx++] = blk[col];
    }
  }
  for (let col = 0; col < spec.eccPerBlock; col++) {
    for (const blk of eccBlocks) {
      result[outIdx++] = blk[col];
    }
  }
  return result;
}

function createMatrix(size: number) {
  // -1: empty, 0: white, 1: black
  const modules = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
  const isFunction = Array.from({ length: size }, () => new Uint8Array(size));

  const setFn = (r: number, c: number, dark: boolean) => {
    modules[r][c] = dark ? 1 : 0;
    isFunction[r][c] = 1;
  };

  return { modules, isFunction, setFn };
}

function drawFinderPattern(
  setFn: (r: number, c: number, dark: boolean) => void,
  row: number,
  col: number,
  size: number
) {
  for (let dr = -1; dr <= 7; dr++) {
    for (let dc = -1; dc <= 7; dc++) {
      const r = row + dr;
      const c = col + dc;
      if (r < 0 || r >= size || c < 0 || c >= size) continue;
      if (dr === -1 || dr === 7 || dc === -1 || dc === 7) {
        setFn(r, c, false);
      } else {
        const dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
        setFn(r, c, dist !== 2);
      }
    }
  }
}

function drawAlignmentPattern(
  setFn: (r: number, c: number, dark: boolean) => void,
  centerR: number,
  centerC: number
) {
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const dist = Math.max(Math.abs(dr), Math.abs(dc));
      setFn(centerR + dr, centerC + dc, dist !== 1);
    }
  }
}

function reserveFormatAndVersion(
  setFn: (r: number, c: number, dark: boolean) => void,
  spec: VersionSpec
) {
  const { size, version } = spec;

  // Format information areas (placeholder, filled after mask selection)
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFn(8, i, false);
      setFn(i, 8, false);
    }
  }
  for (let i = 0; i < 8; i++) {
    setFn(8, size - 1 - i, false);
  }
  for (let i = 0; i < 7; i++) {
    setFn(size - 1 - i, 8, false);
  }
  // Dark module
  setFn(4 * version + 9, 8, true);

  // Version information for Version >= 7 (BCH 18,6)
  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i++) {
      rem = (rem << 1) ^ (((rem >>> 11) & 1) * 0x1f25);
    }
    const verBits = (version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const bit = Boolean((verBits >>> i) & 1);
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFn(a, b, bit);
      setFn(b, a, bit);
    }
  }
}

function computeFormatBits(mask: number): number {
  // ECC Level M = 00
  const data = (0b00 << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) {
    rem = (rem << 1) ^ (((rem >>> 9) & 1) * 0x537);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function writeFormatBits(
  modules: Int8Array[],
  size: number,
  mask: number
) {
  const bits = computeFormatBits(mask);

  // ISO/IEC 18004: i=0 (LSB) -> i=14 (MSB)
  for (let i = 0; i < 15; i++) {
    const bit = (bits >>> i) & 1;

    // 1. 좌측 상단 파인더 패턴 주변
    if (i < 6) {
      modules[i][8] = bit;
    } else if (i === 6) {
      modules[7][8] = bit;
    } else if (i === 7) {
      modules[8][8] = bit;
    } else if (i === 8) {
      modules[8][7] = bit;
    } else {
      modules[8][14 - i] = bit;
    }

    // 2. 우측 상단 및 좌측 하단 파인더 패턴 주변
    if (i < 8) {
      modules[8][size - 1 - i] = bit;
    } else {
      modules[size - 15 + i][8] = bit;
    }
  }
}

function maskCondition(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return false;
  }
}

function evaluatePenalty(modules: Int8Array[], size: number): number {
  let penalty = 0;

  // Rule 1: 5+ consecutive same color in row/col
  for (let r = 0; r < size; r++) {
    let runColor = modules[r][0];
    let runLen = 1;
    for (let c = 1; c < size; c++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  for (let c = 0; c < size; c++) {
    let runColor = modules[0][c];
    let runLen = 1;
    for (let r = 1; r < size; r++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  // Rule 2: 2x2 blocks
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const col = modules[r][c];
      if (
        modules[r][c + 1] === col &&
        modules[r + 1][c] === col &&
        modules[r + 1][c + 1] === col
      ) {
        penalty += 3;
      }
    }
  }

  // Rule 3: 1:1:3:1:1 finder-like ratio
  const matchesPattern = (arr: number[], start: number, pat: number[]) =>
    pat.every((v, idx) => arr[start + idx] === v);
  const p1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
  const p2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
  for (let r = 0; r < size; r++) {
    const rowArr = Array.from(modules[r]);
    for (let c = 0; c <= size - 11; c++) {
      if (matchesPattern(rowArr, c, p1) || matchesPattern(rowArr, c, p2)) penalty += 40;
    }
  }
  for (let c = 0; c < size; c++) {
    const colArr: number[] = [];
    for (let r = 0; r < size; r++) colArr.push(modules[r][c]);
    for (let r = 0; r <= size - 11; r++) {
      if (matchesPattern(colArr, r, p1) || matchesPattern(colArr, r, p2)) penalty += 40;
    }
  }

  // Rule 4: dark ratio balance
  let darkCount = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules[r][c] === 1) darkCount++;
    }
  }
  const percent = (darkCount * 100) / (size * size);
  const prevMultiple = Math.floor(percent / 5) * 5;
  const nextMultiple = prevMultiple + 5;
  penalty += Math.min(Math.abs(prevMultiple - 50) / 5, Math.abs(nextMultiple - 50) / 5) * 10;

  return penalty;
}

export interface QrCodeResult {
  version: number;
  size: number;
  matrix: boolean[][];
}

export function generateQrCode(text: string): QrCodeResult {
  const bytes = new TextEncoder().encode(text);
  const spec = chooseVersion(bytes.length);
  const data = buildDataCodewords(bytes, spec);
  const codewords = interleaveBlocks(data, spec);

  const { size, alignPositions } = spec;
  const base = createMatrix(size);

  // 1. Finder patterns (top-left, top-right, bottom-left)
  drawFinderPattern(base.setFn, 0, 0, size);
  drawFinderPattern(base.setFn, 0, size - 7, size);
  drawFinderPattern(base.setFn, size - 7, 0, size);

  // 2. Timing patterns
  for (let i = 8; i < size - 8; i++) {
    const dark = i % 2 === 0;
    base.setFn(6, i, dark);
    base.setFn(i, 6, dark);
  }

  // 3. Alignment patterns
  for (const r of alignPositions) {
    for (const c of alignPositions) {
      if (base.isFunction[r][c]) continue;
      drawAlignmentPattern(base.setFn, r, c);
    }
  }

  // 4. Format & version reserved bits
  reserveFormatAndVersion(base.setFn, spec);

  // 5. Place data + ECC bits in zigzag columns
  let bitIndex = 0;
  const totalBits = codewords.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      const upward = ((right + 1) & 2) === 0;
      const r = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (!base.isFunction[r][c]) {
          let bit = 0;
          if (bitIndex < totalBits) {
            bit = (codewords[bitIndex >>> 3] >>> (7 - (bitIndex & 7))) & 1;
            bitIndex++;
          }
          base.modules[r][c] = bit;
        }
      }
    }
  }

  // 6. Pick optimal mask (0..7)
  let bestPenalty = Infinity;
  let bestModules: Int8Array[] | null = null;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = base.modules.map(row => new Int8Array(row));
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!base.isFunction[r][c] && maskCondition(mask, r, c)) {
          candidate[r][c] ^= 1;
        }
      }
    }
    writeFormatBits(candidate, size, mask);
    const p = evaluatePenalty(candidate, size);
    if (p < bestPenalty) {
      bestPenalty = p;
      bestModules = candidate;
    }
  }

  const finalModules = bestModules!;
  return {
    version: spec.version,
    size,
    matrix: finalModules.map(row => Array.from(row, v => v === 1)),
  };
}
