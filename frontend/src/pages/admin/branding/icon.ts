const MAX_BYTES = 200 * 1024;
const PNG_START = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** What is wrong with an icon, or null. The API has the same rules. */
export async function checkIcon(file: File): Promise<string | null> {
  if (file.size > MAX_BYTES) return 'The icon must be 200 KB or smaller.';
  const bytes = await readBytes(file);
  // A PNG file has its width and height at the bytes 16 and 20
  if (bytes.length < 24 || PNG_START.some((byte, i) => bytes[i] !== byte)) {
    return 'The icon must be a PNG file.';
  }
  const view = new DataView(bytes.buffer);
  const [width, height] = [view.getUint32(16), view.getUint32(20)];
  if (width !== height) {
    return `The icon must be square. This one is ${width} × ${height} pixels.`;
  }
  return width < 64 || width > 1024 ? 'The icon must be 64 to 1024 pixels wide.' : null;
}

function read<T>(start: (reader: FileReader) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as T);
    reader.onerror = () => reject(reader.error);
    start(reader);
  });
}

const readBytes = async (file: File) =>
  new Uint8Array(await read<ArrayBuffer>((reader) => reader.readAsArrayBuffer(file)));

export const toDataUrl = (file: File) => read<string>((reader) => reader.readAsDataURL(file));
