// Front-page publisher for the news-image-20261206 entry.
//
// What this program does: it takes the finished front page, entry.png,
// sitting next to this file, checks it against the competition's image
// gate, and only then places a copy in the directory the grader reads
// (MAKEFUN_OUTPUT_DIR, or /output when that variable is unset).
//
// The picture itself was drawn ahead of time by render.py
// (~/workspace/makefun/render_news_image.py) from the news reported on
// Sunday 6 December 2026, and is shipped in this repository as
// entry.png. This program never draws anything and never touches the
// network; it only guards and delivers the finished image.
//
// How to run it locally:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The guard runs before any copy happens, so a picture that breaks
// the gate fails loudly — a plain message on stderr and exit code 1 —
// instead of leaving a bad image in the output directory behind a
// success exit code. Runs on Node 22 using only the standard library.

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Where the finished picture lives, and where it has to end up.
const entryDir = dirname(fileURLToPath(import.meta.url));
const sourceImage = join(entryDir, "entry.png");
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// Gate limits from the competition rules (RULES.txt): the image may
// weigh at most 1 MiB and measure at most 1024 pixels on either side,
// and it must be a PNG or a JPEG. entry.png is a PNG, so its size is
// read out of the PNG IHDR chunk.
const BYTE_LIMIT = 1048576;
const SIDE_LIMIT = 1024;

// The eight bytes every PNG file starts with.
const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

// Which bit depths the PNG spec allows for each colour type. A header
// whose pair is not in this table is not a decodable image, even if
// its signature and chunk name look right.
const DEPTHS_BY_COLOUR_TYPE: Record<number, number[]> = {
  0: [1, 2, 4, 8, 16], // greyscale
  2: [8, 16], // truecolour
  3: [1, 2, 4, 8], // indexed colour
  4: [8, 16], // greyscale with alpha
  6: [8, 16], // truecolour with alpha
};

// Read the width and height out of a PNG's IHDR chunk, or return null
// when the bytes are not a well-formed PNG header at all. Only the
// first 29 bytes are needed: the 8-byte signature, the IHDR chunk
// header, and its 13-byte payload, whose last byte (the interlace
// flag) sits at offset 28.
function parsePngHeader(prefix: Buffer): { width: number; height: number } | null {
  if (prefix.length < 29) return null;
  if (!prefix.subarray(0, 8).equals(PNG_SIGNATURE)) return null;
  if (prefix.toString("ascii", 12, 16) !== "IHDR") return null;

  const width = prefix.readUInt32BE(16);
  const height = prefix.readUInt32BE(20);
  if (width === 0 || height === 0) return null;

  const bitDepth = prefix[24];
  const colourType = prefix[25];
  const allowedDepths = DEPTHS_BY_COLOUR_TYPE[colourType];
  if (allowedDepths === undefined || !allowedDepths.includes(bitDepth)) {
    return null;
  }
  // Compression method and filter method have exactly one legal value
  // each (0); the interlace flag is 0 or 1.
  if (prefix[26] !== 0 || prefix[27] !== 0) return null;
  if (prefix[28] !== 0 && prefix[28] !== 1) return null;

  return { width, height };
}

// CRC-32 (IEEE 802.3) table, built once at startup. PNG stores a CRC
// after every chunk, so this is what lets the chunk walk below prove
// the file is intact instead of merely well-shaped.
function buildCrcTable(): Uint32Array {
  const table = new Uint32Array(256);
  for (let value = 0; value < 256; value++) {
    let remainder = value;
    for (let bit = 0; bit < 8; bit++) {
      remainder =
        remainder & 1 ? 0xedb88320 ^ (remainder >>> 1) : remainder >>> 1;
    }
    table[value] = remainder >>> 0;
  }
  return table;
}

const CRC32_TABLE = buildCrcTable();

function crc32Ieee(bytes: Buffer): number {
  let checksum = 0xffffffff;
  for (const byte of bytes) {
    const index = (checksum ^ byte) & 0xff;
    checksum = CRC32_TABLE[index] ^ (checksum >>> 8);
  }
  return (checksum ^ 0xffffffff) >>> 0;
}

// Walk the PNG chunk by chunk from the end of the signature, checking
// every chunk's stored CRC against the CRC of its type plus data.
// Returns a description of the first problem found, or null when the
// file is a complete PNG that ends in IEND with nothing after it.
function checkPngChunks(fileBytes: Buffer): string | null {
  let cursor = 8; // the signature occupies bytes 0..7
  let sawEnd = false;
  while (cursor + 8 <= fileBytes.length) {
    const payloadLength = fileBytes.readUInt32BE(cursor);
    const chunkType = fileBytes.toString("ascii", cursor + 4, cursor + 8);
    const chunkEnd = cursor + 12 + payloadLength;
    if (chunkEnd > fileBytes.length) {
      return `PNG chunk ${chunkType} at offset ${cursor} is truncated`;
    }
    const storedCrc = fileBytes.readUInt32BE(cursor + 8 + payloadLength);
    const computedCrc = crc32Ieee(
      fileBytes.subarray(cursor + 4, cursor + 8 + payloadLength),
    );
    if (storedCrc !== computedCrc) {
      return `PNG chunk ${chunkType} at offset ${cursor} has a bad CRC`;
    }
    cursor = chunkEnd;
    if (chunkType === "IEND") {
      sawEnd = true;
      break;
    }
  }
  if (!sawEnd) return "PNG has no IEND chunk";
  if (cursor !== fileBytes.length) {
    return "PNG has trailing bytes after IEND";
  }
  return null;
}

// Print every gate violation and stop with a failure exit code.
function abortWithGateErrors(violations: string[]): never {
  for (const violation of violations) {
    console.error(`gate: ${violation}`);
  }
  process.exit(1);
}

// Load the picture and run every gate check on it. Returns the
// validated bytes together with their dimensions, or stops the
// program with a gate error when anything is wrong.
function loadAndValidateImage(): {
  fileBytes: Buffer;
  dimensions: { width: number; height: number };
} {
  if (!existsSync(sourceImage)) {
    abortWithGateErrors([`entry.png is missing (${sourceImage})`]);
  }

  const byteCount = statSync(sourceImage).size;
  const fileBytes = readFileSync(sourceImage);
  const dimensions = parsePngHeader(fileBytes.subarray(0, 64));

  const violations: string[] = [];
  if (byteCount > BYTE_LIMIT) {
    violations.push(`entry.png is ${byteCount} bytes (max ${BYTE_LIMIT})`);
  }
  if (dimensions === null) {
    violations.push(
      "entry.png is not a PNG (its first bytes are no PNG header)",
    );
  } else if (dimensions.width > SIDE_LIMIT || dimensions.height > SIDE_LIMIT) {
    violations.push(
      `entry.png is ${dimensions.width}x${dimensions.height} px (max ${SIDE_LIMIT}x${SIDE_LIMIT})`,
    );
  }
  if (dimensions !== null) {
    const chunkProblem = checkPngChunks(fileBytes);
    if (chunkProblem !== null) violations.push(chunkProblem);
  }
  if (violations.length > 0) abortWithGateErrors(violations);

  return { fileBytes, dimensions: dimensions! };
}

// Copy the validated picture into the output directory, then prove
// the copy landed intact by comparing it byte for byte with the
// source that just passed the gate. A copy that differs — even at the
// same size — is reported as a failure, not as a success.
function publishImage(
  fileBytes: Buffer,
  dimensions: { width: number; height: number },
): void {
  mkdirSync(outputDir, { recursive: true });
  const destination = join(outputDir, "entry.png");
  copyFileSync(sourceImage, destination);

  const delivered = readFileSync(destination);
  if (!delivered.equals(fileBytes)) {
    abortWithGateErrors([
      `copied entry.png differs from the validated entry.png (${delivered.length} bytes, expected ${fileBytes.length})`,
    ]);
  }

  console.log(
    `copied entry.png (${fileBytes.length} bytes, ${dimensions.width}x${dimensions.height} px) to ${outputDir}`,
  );
}

const { fileBytes, dimensions } = loadAndValidateImage();
publishImage(fileBytes, dimensions);
