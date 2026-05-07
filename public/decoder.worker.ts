const SECRET_KEY = "AntiScanKey2026";
const SECRET_KEY_BYTES = new TextEncoder().encode(SECRET_KEY);

// Biến toàn cục trong Worker để ghi nhớ vị trí sau ảnh PNG (Offset)
let learnedOffset: number | null = null;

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

// Hàm tự động tìm Offset của TS Data
function getTsOffset(data: Uint8Array): number {
  if (learnedOffset !== null) return learnedOffset;

  // Tìm marker IEND (49 45 4e 44) trong 300 byte đầu tiên
  const maxSearch = Math.min(data.length, 300);
  for (let i = 0; i < maxSearch; i++) {
    if (data[i] === 0x49 && data[i + 1] === 0x45 && data[i + 2] === 0x4e && data[i + 3] === 0x44) {
      // Offset = Vị trí chữ 'I' + 4 byte 'IEND' + 4 byte CRC
      learnedOffset = i + 8;
      return learnedOffset;
    }
  }
  
  // Nếu vì lý do nào đó không tìm thấy, fallback về 70 (kích thước chuẩn thường gặp)
  return 70;
}

async function decodeUrlsToTsBuffer(urlsString: string, signal: AbortSignal): Promise<ArrayBuffer> {
  const urls = urlsString.split("|").map((u) => u.trim()).filter(Boolean);
  if (!urls.length) throw new Error("Danh sách URL rỗng");

  const responses = await Promise.all(
    urls.map((u) => fetch(normalizeUrl(u), { cache: "force-cache", signal }))
  );

  const chunks = await Promise.all(
    responses.map(async (res) => {
      if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
      return new Uint8Array(await res.arrayBuffer());
    })
  );

  let totalTsLength = 0;
  const tsSubarrays: Uint8Array[] = [];

  for (const chunk of chunks) {
    const offset = getTsOffset(chunk);
    if (chunk.length > offset) {
      const tsPart = chunk.subarray(offset);
      tsSubarrays.push(tsPart);
      totalTsLength += tsPart.length;
    }
  }

  if (totalTsLength <= 4) throw new Error("Dữ liệu TS trống hoặc không hợp lệ");

  // Đọc 4 byte size ở đầu mảnh đầu tiên (Big Endian, unsigned)
  const firstPart = tsSubarrays[0];
  const dataSize = ((firstPart[0] << 24) | (firstPart[1] << 16) | (firstPart[2] << 8) | firstPart[3]) >>> 0;

  if (dataSize === 0 || dataSize > totalTsLength - 4) {
    // Nếu sai kích thước, reset learnedOffset để học lại ở segment sau
    learnedOffset = null; 
    throw new Error(`Kích thước dữ liệu TS không khớp (Size: ${dataSize}, Total: ${totalTsLength - 4})`);
  }

  // Khởi tạo Buffer chính xác kích thước và giải mã XOR trực tiếp
  const decryptedBuffer = new ArrayBuffer(dataSize);
  const decryptedView = new Uint8Array(decryptedBuffer);

  const keyLen = SECRET_KEY_BYTES.length;
  let writeOffset = 0;
  let globalReadIdx = 0;

  for (const sub of tsSubarrays) {
    for (let i = 0; i < sub.length; i++) {
      // Bỏ qua 4 byte đầu tiên chứa thông tin size
      if (globalReadIdx < 4) {
        globalReadIdx++;
        continue;
      }
      
      // XOR và ghi thẳng vào Buffer cuối cùng
      if (writeOffset < dataSize) {
        decryptedView[writeOffset] = sub[i] ^ SECRET_KEY_BYTES[writeOffset % keyLen];
        writeOffset++;
      }
      globalReadIdx++;
    }
  }

  return decryptedBuffer;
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
      // Sử dụng Transferables để đẩy ArrayBuffer qua Main Thread siêu tốc không tốn bộ nhớ copy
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