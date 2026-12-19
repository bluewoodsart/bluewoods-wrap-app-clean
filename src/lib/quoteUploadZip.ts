export type QuoteZipFile = { name: string; url: string };

const MAX_BYTES = 256 * 1024 * 1024;
const TOO_LARGE = 'These uploads exceed the 256 MB ZIP limit. Use the individual Download buttons.';

function safeName(name: string, fallback: string) {
  const clean = name.trim().split(/[\\/]/).pop() || '';
  const safe = Array.from(clean, (char) => {
    const code = char.charCodeAt(0);
    return code < 32 || code === 127 || '<>:"|?*'.includes(char) ? '_' : char;
  }).join('').replace(/^\.+|[. ]+$/g, '');
  const extensionAt = safe.lastIndexOf('.');
  const extension = extensionAt > 0 ? safe.slice(extensionAt, extensionAt + 21) : '';
  const stem = (extension ? safe.slice(0, extensionAt) : safe).slice(0, 150);
  const reserved = /^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])$/i;
  return (reserved.test(stem.split('.')[0]) ? `_${stem}` : stem || fallback) + extension;
}

async function readFile(response: Response, remaining: number) {
  if (Number(response.headers.get('Content-Length')) > remaining) {
    await response.body?.cancel();
    throw new Error(TOO_LARGE);
  }
  if (!response.body) throw new Error('The file did not return any data.');
  const reader = response.body.getReader();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > remaining) {
        await reader.cancel();
        throw new Error(TOO_LARGE);
      }
      parts.push(new Uint8Array(value));
    }
  } finally {
    reader.releaseLock();
  }
  return new Blob(parts);
}

export async function buildQuoteUploadsZip(
  files: QuoteZipFile[],
  onProgress: (done: number) => void,
  signal?: AbortSignal
) {
  if (!files.length) throw new Error('There are no files to download.');
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const addedNames = new Set<string>();
  let totalBytes = 0;

  for (const [index, file] of files.entries()) {
    signal?.throwIfAborted();
    const name = safeName(file.name, `upload-${index + 1}`);
    let data: ArrayBuffer;
    try {
      const response = await fetch(file.url, { signal });
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error('File could not be downloaded.');
      }
      const blob = await readFile(response, MAX_BYTES - totalBytes);
      totalBytes += blob.size;
      data = await blob.arrayBuffer();
    } catch (error) {
      signal?.throwIfAborted();
      if (error instanceof Error && error.message === TOO_LARGE) throw error;
      throw new Error(`Couldn't download "${name}". Try again or use the individual Download buttons.`);
    }
    const dot = name.lastIndexOf('.');
    const stem = dot > 0 ? name.slice(0, dot) : name;
    const extension = dot > 0 ? name.slice(dot) : '';
    let unique = name;
    for (let copy = 2; addedNames.has(unique.toLowerCase()); copy++) {
      unique = `${stem} (${copy})${extension}`;
    }
    addedNames.add(unique.toLowerCase());
    zip.file(unique, data, { compression: 'STORE' });
    onProgress(index + 1);
  }
  return zip.generateAsync({ type: 'blob', mimeType: 'application/zip' });
}

export function getQuoteUploadsZipName(quoteId: string) {
  return `${safeName(quoteId, 'quote')}-uploads.zip`;
}
