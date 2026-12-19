// A plain .zip without compression: photos are already compressed, and the parts stay
// separate blobs, so a large wardrobe never has to fit in the phone's memory.
const LOCAL_HEADER = 0x04034b50;
const DIRECTORY_ENTRY = 0x02014b50;
const DIRECTORY_END = 0x06054b50;
const LOCAL_SIZE = 30;
const ENTRY_SIZE = 46;
const END_SIZE = 22;
const MAX_COMMENT = 0xffff;
const MAX_BYTES = 0xffffffff;
const MAX_FILES = 0xffff;
const UTF8_NAMES = 0x0800;
const VERSION = 20;
// 1 January 1980: the format needs a date and the real one is inside the backup.
const DOS_DATE = 0x21;

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, byte) => {
  let value = byte;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
  return value;
});

export function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ bytes[i]) & 0xff];
  return (crc ^ 0xffffffff) >>> 0;
}

function createBytes(size, fields, name = new Uint8Array(0)) {
  const bytes = new Uint8Array(size + name.length);
  const view = new DataView(bytes.buffer);
  for (const [offset, width, value] of fields) {
    if (width === 4) view.setUint32(offset, value, true);
    else view.setUint16(offset, value, true);
  }
  bytes.set(name, size);
  return bytes;
}

/** "files" is a list of { name, blob }. */
export async function createZip(files, type = 'application/zip') {
  const parts = [];
  const directory = [];
  let offset = 0;
  for (const { name, blob } of files) {
    const label = new TextEncoder().encode(name);
    const crc = crc32(new Uint8Array(await blob.arrayBuffer()));
    const shared = (start) => [
      [start, 2, VERSION], [start + 2, 2, UTF8_NAMES], [start + 8, 2, DOS_DATE],
      [start + 10, 4, crc], [start + 14, 4, blob.size], [start + 18, 4, blob.size], [start + 22, 2, label.length],
    ];
    parts.push(createBytes(LOCAL_SIZE, [[0, 4, LOCAL_HEADER], ...shared(4)], label), blob);
    directory.push(createBytes(ENTRY_SIZE, [[0, 4, DIRECTORY_ENTRY], [4, 2, VERSION], ...shared(6), [42, 4, offset]], label));
    offset += LOCAL_SIZE + label.length + blob.size;
  }
  const directorySize = directory.reduce((total, { length }) => total + length, 0);
  if (offset + directorySize > MAX_BYTES || files.length > MAX_FILES) throw new Error('Too much data for one zip file');
  const end = createBytes(END_SIZE, [
    [0, 4, DIRECTORY_END], [8, 2, files.length], [10, 2, files.length], [12, 4, directorySize], [16, 4, offset],
  ]);
  return new Blob([...parts, ...directory, end], { type });
}

const readView = async (blob, start, end) => new DataView(await blob.slice(start, end).arrayBuffer());

async function findDirectory(zip) {
  const tail = await readView(zip, Math.max(0, zip.size - END_SIZE - MAX_COMMENT), zip.size);
  for (let i = tail.byteLength - END_SIZE; i >= 0; i -= 1) {
    if (tail.getUint32(i, true) !== DIRECTORY_END) continue;
    const [count, size, offset] = [tail.getUint16(i + 10, true), tail.getUint32(i + 12, true), tail.getUint32(i + 16, true)];
    return { count, view: await readView(zip, offset, offset + size) };
  }
  throw new Error('Not a zip file');
}

/** Reads the list of files and returns a function that loads one by name, checked against damage. */
export async function openZip(zip) {
  const { count, view } = await findDirectory(zip);
  const entries = new Map();
  let at = 0;
  for (let i = 0; i < count; i += 1) {
    if (view.getUint32(at, true) !== DIRECTORY_ENTRY) throw new Error('The zip file is damaged');
    const nameLength = view.getUint16(at + 28, true);
    const name = new TextDecoder().decode(new Uint8Array(view.buffer, at + ENTRY_SIZE, nameLength));
    entries.set(name, {
      method: view.getUint16(at + 10, true),
      crc: view.getUint32(at + 16, true),
      size: view.getUint32(at + 20, true),
      offset: view.getUint32(at + 42, true),
    });
    at += ENTRY_SIZE + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return async (name) => {
    const entry = entries.get(name);
    if (!entry) throw new Error(`Missing from the zip file: ${name}`);
    if (entry.method !== 0) throw new Error('The zip file was compressed by another app');
    const header = await readView(zip, entry.offset, entry.offset + LOCAL_SIZE);
    const start = entry.offset + LOCAL_SIZE + header.getUint16(26, true) + header.getUint16(28, true);
    const bytes = new Uint8Array(await zip.slice(start, start + entry.size).arrayBuffer());
    if (bytes.length !== entry.size || crc32(bytes) !== entry.crc) throw new Error(`Damaged in the zip file: ${name}`);
    return bytes;
  };
}
