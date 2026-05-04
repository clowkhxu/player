const IEND_MARKER = new Uint8Array([
  0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

const SECRET_KEY = "AntiScanKey2026";
const SECRET_KEY_BYTES = new TextEncoder().encode(SECRET_KEY);

const abortControllers = new Map<number, AbortController>();

type DecodeRequestMessage = { id: number; urlsString: string; action?: "decode" | "abort" };
type DecodeSuccessMessage = { id: number; ok: true; buffer: ArrayBuffer };
type DecodeErrorMessage = { id: number; ok: false; error: string; isAborted?: boolean };

function normalizeUrl(fetchUrl: string): string {
  if (
    typeof self !== "undefined" &&
    self.location?.protocol === "https:" &&
    fetchUrl.startsWith("http://")
  ) {
    return fetchUrl.replace(/^http:\/\//i, "https://");
  }
  return fetchUrl;
}

function extractAppendedPngData(buffer: ArrayBuffer): Uint8Array | null {
  const data = new Uint8Array(buffer);
  const markerLen = IEND_MARKER.length;

  for (let j = data.length - markerLen; j >= 0; j--) {
    if (data[j] === IEND_MARKER[0]) {
      let match = true;
      for (let k = 1; k < markerLen; k++) {
        if (data[j + k] !== IEND_MARKER[k]) {
          match = false;
          break;
        }
      }
      if (match) {
        const start = j + markerLen;
        return start < data.length ? data.subarray(start) : null;
      }
    }
  }
  return null;
}

function xorDecryptInPlace(data: Uint8Array) {
  const keyLen = SECRET_KEY_BYTES.length;
  for (let i = 0, len = data.length; i < len; i++) {
    data[i] ^= SECRET_KEY_BYTES[i % keyLen];
  }
}

async function decodeUrlsToTsBuffer(urlsString: string, signal: AbortSignal): Promise<ArrayBuffer> {
  const urls = urlsString.split("|").map((u) => u.trim()).filter(Boolean);
  if (!urls.length) throw new Error("Danh sách URL rỗng");

  const chunks = await Promise.all(
    urls.map(async (rawUrl) => {
      const fetchUrl = normalizeUrl(rawUrl);
      const response = await fetch(fetchUrl, { cache: "force-cache", signal });
      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
      return extractAppendedPngData(await response.arrayBuffer());
    })
  );

  const validChunks = chunks.filter((c): c is Uint8Array => !!c);
  if (!validChunks.length) throw new Error("Không tìm thấy dữ liệu TS");

  const totalLength = validChunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const combinedData = new Uint8Array(totalLength);

  let offset = 0;
  for (const chunk of validChunks) {
    combinedData.set(chunk, offset);
    offset += chunk.length;
  }

  if (combinedData.length < 4) throw new Error("Dữ liệu không hợp lệ");

  const dataView = new DataView(combinedData.buffer, combinedData.byteOffset, combinedData.byteLength);
  const dataSize = dataView.getUint32(0, false);

  if (dataSize <= 0 || dataSize > combinedData.length - 4) {
    throw new Error("Kích thước dữ liệu TS không hợp lệ");
  }

  const encryptedData = combinedData.subarray(4, 4 + dataSize);
  xorDecryptInPlace(encryptedData);

  return encryptedData.buffer.slice(
    encryptedData.byteOffset,
    encryptedData.byteOffset + encryptedData.byteLength
  );
}

self.onmessage = async (event: MessageEvent<DecodeRequestMessage>) => {
  const { id, urlsString, action } = event.data;

  if (action === "abort") {
    const controller = abortControllers.get(id);
    if (controller) {
      controller.abort();
      abortControllers.delete(id);
    }
    return;
  }

  const controller = new AbortController();
  abortControllers.set(id, controller);

  try {
    const buffer = await decodeUrlsToTsBuffer(urlsString, controller.signal);
    
    if (abortControllers.has(id)) {
      abortControllers.delete(id);
      const message: DecodeSuccessMessage = { id, ok: true, buffer };
      (self as any).postMessage(message, [buffer]);
    }
  } catch (err: any) {
    abortControllers.delete(id);
    const isAborted = err.name === 'AbortError';
    const message: DecodeErrorMessage = {
      id,
      ok: false,
      error: err?.message || "Decode worker error",
      isAborted
    };
    (self as any).postMessage(message);
  }
};

export {};