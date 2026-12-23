import type { FmaResult, Ieee754Breakdown } from '../types';

const buffer = new ArrayBuffer(8);
const view = new DataView(buffer);

function float64Bits(value: number): bigint {
  view.setFloat64(0, value, false);
  return view.getBigUint64(0, false);
}

function roundRightEven(value: bigint, shift: number): bigint {
  if (shift <= 0) return value << BigInt(-shift);
  const amount = BigInt(shift);
  const quotient = value >> amount;
  const remainder = value - (quotient << amount);
  const halfway = 1n << BigInt(shift - 1);
  return remainder > halfway || (remainder === halfway && (quotient & 1n) === 1n)
    ? quotient + 1n
    : quotient;
}

function bitLength(value: bigint): number {
  return value === 0n ? 0 : value.toString(2).length;
}

function encodeBinary(
  significand: bigint,
  exponent: number,
  negative: boolean,
  fractionBits: number,
  exponentBits: number,
): number {
  const signShift = fractionBits + exponentBits;
  const sign = negative ? 2 ** signShift : 0;
  const exponentMask = 2 ** exponentBits - 1;
  const bias = 2 ** (exponentBits - 1) - 1;
  const fractionMask = 2 ** fractionBits - 1;

  if (significand === 0n) return sign;
  const length = bitLength(significand);
  let unbiased = length - 1 + exponent;
  if (unbiased > bias) return sign + exponentMask * 2 ** fractionBits;

  if (unbiased >= 1 - bias) {
    let rounded = roundRightEven(significand, length - (fractionBits + 1));
    if (rounded >= 1n << BigInt(fractionBits + 1)) {
      rounded >>= 1n;
      unbiased += 1;
    }
    if (unbiased > bias) return sign + exponentMask * 2 ** fractionBits;
    const encodedExponent = unbiased + bias;
    const fraction = Number(rounded - (1n << BigInt(fractionBits)));
    return sign + encodedExponent * 2 ** fractionBits + (fraction & fractionMask);
  }

  const subnormal = roundRightEven(significand, -(exponent + bias - 1 + fractionBits));
  if (subnormal >= 1n << BigInt(fractionBits)) return sign + 2 ** fractionBits;
  return sign + Number(subnormal);
}

function encodeNumber(value: number, fractionBits: number, exponentBits: number): number {
  const bits = float64Bits(value);
  const negative = bits >> 63n !== 0n;
  const rawExponent = Number((bits >> 52n) & 0x7ffn);
  const fraction = bits & ((1n << 52n) - 1n);
  const maxExponent = 2 ** exponentBits - 1;

  if (rawExponent === 0x7ff) {
    return (
      (negative ? 2 ** (fractionBits + exponentBits) : 0) +
      maxExponent * 2 ** fractionBits +
      (fraction === 0n ? 0 : 2 ** (fractionBits - 1))
    );
  }

  if (rawExponent === 0 && fraction === 0n) {
    return negative ? 2 ** (fractionBits + exponentBits) : 0;
  }

  const significand = rawExponent === 0 ? fraction : (1n << 52n) | fraction;
  const exponent = rawExponent === 0 ? -1074 : rawExponent - 1023 - 52;
  return encodeBinary(significand, exponent, negative, fractionBits, exponentBits);
}

function decodeBits(
  rawBits: number,
  fractionBits: number,
  exponentBits: number,
  precision: 'fp32' | 'fp16',
): Ieee754Breakdown {
  const signShift = fractionBits + exponentBits;
  const sign = (rawBits >>> signShift) & 1;
  const exponentMask = 2 ** exponentBits - 1;
  const fractionMask = 2 ** fractionBits - 1;
  const exponentRaw = (rawBits >>> fractionBits) & exponentMask;
  const fractionRaw = rawBits & fractionMask;
  const bias = 2 ** (exponentBits - 1) - 1;
  const exponentBitsText = exponentRaw.toString(2).padStart(exponentBits, '0');
  const fractionBitsText = fractionRaw.toString(2).padStart(fractionBits, '0');
  const bits = rawBits.toString(2).padStart(signShift + 1, '0');
  let classification: Ieee754Breakdown['classification'];
  let value: number;
  let formula: string;

  if (exponentRaw === exponentMask) {
    classification = fractionRaw === 0 ? 'infinity' : 'nan';
    value = fractionRaw === 0 ? (sign === 1 ? -Infinity : Infinity) : NaN;
    formula = fractionRaw === 0 ? `${sign ? '−' : '+'}∞` : 'NaN';
  } else if (exponentRaw === 0) {
    if (fractionRaw === 0) {
      classification = 'zero';
      value = sign === 1 ? -0 : 0;
      formula = `${sign ? '−' : '+'}0`;
    } else {
      classification = 'subnormal';
      value = (sign === 1 ? -1 : 1) * fractionRaw * 2 ** (1 - bias - fractionBits);
      formula = `(-1)^${sign} × ${fractionRaw} × 2^${1 - bias - fractionBits}`;
    }
  } else {
    classification = 'normal';
    const significand = 1 + fractionRaw / 2 ** fractionBits;
    const unbiased = exponentRaw - bias;
    value = (sign === 1 ? -1 : 1) * significand * 2 ** unbiased;
    formula = `(-1)^${sign} × ${significand} × 2^${unbiased}`;
  }

  if (precision === 'fp32') {
    view.setUint32(0, rawBits >>> 0, false);
    value = view.getFloat32(0, false);
  }

  return {
    precision,
    bits,
    hex: `0x${rawBits.toString(16).padStart(precision === 'fp32' ? 8 : 4, '0')}`,
    sign: sign as 0 | 1,
    exponentBits: exponentBitsText,
    exponentRaw,
    exponentUnbiased: exponentRaw === 0 ? 1 - bias : exponentRaw - bias,
    fractionBits: fractionBitsText,
    fractionRaw,
    value,
    classification,
    formula,
  };
}

export function decodeFloat32(value: number): Ieee754Breakdown {
  return decodeBits(encodeNumber(value, 23, 8), 23, 8, 'fp32');
}

export function decodeFloat32Bits(bits32: number): Ieee754Breakdown {
  return decodeBits(bits32 >>> 0, 23, 8, 'fp32');
}

export function decodeFloat16(value: number): Ieee754Breakdown {
  return decodeBits(encodeNumber(value, 10, 5), 10, 5, 'fp16');
}

export function decodeFloat16Bits(bits16: number): Ieee754Breakdown {
  return decodeBits(bits16 & 0xffff, 10, 5, 'fp16');
}

export function toggleIeeeBit(
  breakdown: Ieee754Breakdown,
  bitIndexFromMsb: number,
): Ieee754Breakdown {
  const width = breakdown.precision === 'fp32' ? 32 : 16;
  if (!Number.isInteger(bitIndexFromMsb) || bitIndexFromMsb < 0 || bitIndexFromMsb >= width) {
    throw new RangeError(`Bit index must be an integer from 0 to ${width - 1}`);
  }
  const bits = Number.parseInt(breakdown.bits, 2) ^ (1 << (width - 1 - bitIndexFromMsb));
  return breakdown.precision === 'fp32' ? decodeFloat32Bits(bits) : decodeFloat16Bits(bits);
}

function exactParts(value: number): { significand: bigint; exponent: number; negative: boolean } {
  const bits = float64Bits(value);
  const negative = bits >> 63n !== 0n;
  const rawExponent = Number((bits >> 52n) & 0x7ffn);
  const fraction = bits & ((1n << 52n) - 1n);
  if (rawExponent === 0x7ff) throw new RangeError('FMA operands must be finite');
  if (rawExponent === 0) return { significand: fraction, exponent: -1074, negative };
  return { significand: (1n << 52n) | fraction, exponent: rawExponent - 1075, negative };
}

function exactFmaBits(a: number, b: number, c: number): number {
  const left = exactParts(a);
  const right = exactParts(b);
  const addend = exactParts(c);
  const productSignificand = left.significand * right.significand;
  const productExponent = left.exponent + right.exponent;
  const commonExponent = Math.min(productExponent, addend.exponent);
  const product = productSignificand << BigInt(productExponent - commonExponent);
  const term = addend.significand << BigInt(addend.exponent - commonExponent);
  const signedProduct = left.negative !== right.negative ? -product : product;
  const signedTerm = addend.negative ? -term : term;
  const total = signedProduct + signedTerm;
  if (total === 0n) {
    const negativeZero =
      productSignificand === 0n &&
      addend.significand === 0n &&
      left.negative !== right.negative &&
      addend.negative;
    return negativeZero ? 0x80000000 : 0;
  }
  return encodeBinary(total < 0n ? -total : total, commonExponent, total < 0n, 23, 8);
}

function orderedFloat32(bits: number): number {
  return (bits & 0x80000000) !== 0 ? ~bits >>> 0 : (bits | 0x80000000) >>> 0;
}

export function compareFma(a: number, b: number, c: number): FmaResult {
  const separateFp32 = Math.fround(Math.fround(a * b) + c);
  const fmaBits = exactFmaBits(a, b, c);
  view.setUint32(0, fmaBits >>> 0, false);
  const fmaFp32 = view.getFloat32(0, false);
  const exactDouble = a * b + c;
  const separateBits = encodeNumber(separateFp32, 23, 8);
  const ulpDiff =
    Number.isNaN(separateFp32) || Number.isNaN(fmaFp32)
      ? 0
      : Math.abs(orderedFloat32(separateBits) - orderedFloat32(fmaBits));
  return {
    a,
    b,
    c,
    separateFp32,
    fmaFp32,
    exactDouble,
    separateErr: Math.abs(separateFp32 - exactDouble),
    fmaErr: Math.abs(fmaFp32 - exactDouble),
    ulpDiff,
  };
}

export const FMA_PRESETS: Array<{ id: string; label: string; a: number; b: number; c: number }> = [
  {
    id: 'cancel-positive',
    label: '相消误差 / Cancellation residue',
    a: 1 + 2 ** -23,
    b: 1 + 2 ** -23,
    c: -(1 + 2 ** -22),
  },
  {
    id: 'cancel-scaled',
    label: '缩放相消 / Scaled cancellation',
    a: 2 * (1 + 2 ** -23),
    b: 1 + 2 ** -23,
    c: -2 * (1 + 2 ** -22),
  },
  {
    id: 'cancel-negative',
    label: '负相消误差 / Negative cancellation residue',
    a: 1 + 2 ** -23,
    b: 1 - 2 ** -23,
    c: -1,
  },
];
