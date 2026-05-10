const SECRET_KEY = "AntiScanKey2026";
const SECRET_KEY_BYTES = new TextEncoder().encode(SECRET_KEY);
const ENCRYPT_SIZE = 2048; // Chuẩn mã hóa Header mới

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

  // Tìm marker IEND (49 45 4e 44) của PNG
  const maxSearch = Math.min(data.length, 300);
  for (let i = 0; i < maxSearch; i++) {
    if (data[i] === 0x49 && data[i + 1] === 0x45 && data[i + 2] === 0x4e && data[i + 3] === 0x44) {
      learnedOffset = i + 8;
      return learnedOffset;
    }
  }
  return 70; // Fallback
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

  let totalRawLength = 0;
  const rawParts: Uint8Array[] = [];

  for (const chunk of chunks) {
    const offset = getTsOffset(chunk);
    if (chunk.length > offset) {
      const tsPart = chunk.subarray(offset);
      rawParts.push(tsPart);
      totalRawLength += tsPart.length;
    }
  }

  if (totalRawLength <= 4) throw new Error("Dữ liệu TS trống hoặc không hợp lệ");

  // Gộp các mảnh nhỏ thành 1 mảng lớn (Cực nhanh)
  const combinedRaw = new Uint8Array(totalRawLength);
  let currentPos = 0;
  for (const part of rawParts) {
    combinedRaw.set(part, currentPos);
    currentPos += part.length;
  }

  // Đọc 4 byte size ở đầu
  const dataSize = ((combinedRaw[0] << 24) | (combinedRaw[1] << 16) | (combinedRaw[2] << 8) | combinedRaw[3]) >>> 0;

  if (dataSize === 0 || dataSize > totalRawLength - 4) {
    learnedOffset = null; 
    throw new Error(`Kích thước dữ liệu TS không khớp (Size: ${dataSize})`);
  }

  const encryptedData = combinedRaw.subarray(4, 4 + dataSize);
  const decryptedBuffer = new ArrayBuffer(dataSize);
  const decryptedView = new Uint8Array(decryptedBuffer);
  const keyLen = SECRET_KEY_BYTES.length;

  // ========================================================
  // LOGIC NHẬN DIỆN THÔNG MINH: CŨ vs MỚI
  // ========================================================
  let isFastMode = false;
  
  // Kiểm tra 2 vị trí Packet TS an toàn sau 2048 bytes
  // Packet thứ 11 bắt đầu ở byte 2068, Packet thứ 12 ở 2256
  if (dataSize > 2256) {
    if (encryptedData[2068] === 0x47 && encryptedData[2256] === 0x47) {
      isFastMode = true; // Format Mới: Đuôi không bị mã hóa
    } else {
      isFastMode = false; // Format Cũ: Bị mã hóa toàn bộ
    }
  }

  // ========================================================
  // XỬ LÝ GIẢI MÃ DỰA THEO FORMAT
  // ========================================================
  if (isFastMode) {
    // 🚀 TỐC ĐỘ BÀN THỜ (Cho Video Mới)
    decryptedView.set(encryptedData); // Lệnh chép bộ nhớ native (0.001s)
    const limit = Math.min(dataSize, ENCRYPT_SIZE);
    
    // Chỉ XOR 2048 byte đầu
    for (let i = 0; i < limit; i++) {
      decryptedView[i] = encryptedData[i] ^ SECRET_KEY_BYTES[i % keyLen];
    }
  } else {
    // 🐢 TỐC ĐỘ TRUYỀN THỐNG (Cho Video Cũ)
    // Tối ưu lại bằng một vòng lặp phẳng thay vì lặp lồng nhau
    for (let i = 0; i < dataSize; i++) {
      decryptedView[i] = encryptedData[i] ^ SECRET_KEY_BYTES[i % keyLen];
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