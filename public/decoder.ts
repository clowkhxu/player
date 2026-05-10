export function decryptData(data: string | null): string {
  if (!data) return "";
  try {
    let base64 = data.replace(/-/g, "+").replace(/_/g, "/");
    while (base64.length % 4) base64 += "=";
    return atob(base64);
  } catch (e) {
    console.error("Lỗi đọc link Base64:", e);
    return "";
  }
}

type WorkerSuccessMessage = { id: number; ok: true; buffer: ArrayBuffer };
type WorkerErrorMessage = { id: number; ok: false; error: string; isAborted?: boolean };
type WorkerResponseMessage = WorkerSuccessMessage | WorkerErrorMessage;

function getOptimalWorkers(): number {
  if (typeof navigator === "undefined") return 1;
  const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  const hardwareCores = navigator.hardwareConcurrency || 4;
  return isMobile ? Math.min(hardwareCores, 2) : Math.min(hardwareCores, 4);
}

let workerPool: Worker[] = [];
let maxWorkers = getOptimalWorkers();
let currentWorkerIndex = 0;
let requestId = 0;

const pendingRequests = new Map<
  number,
  {
    resolve: (buffer: ArrayBuffer) => void;
    reject: (error: Error) => void;
    worker: Worker;
  }
>();

const decodedTsCache = new Map<string, Promise<ArrayBuffer>>();

function setLimitedCache<T>(map: Map<string, T>, key: string, value: T, max = 40) {
  map.set(key, value);
  if (map.size > max) {
    const oldestKey = map.keys().next().value;
    if (oldestKey) map.delete(oldestKey);
  }
}

function getWorker(): Worker {
  if (typeof window === "undefined") {
    throw new Error("Worker không thể chạy trên Server (SSR)");
  }

  if (workerPool.length < maxWorkers) {
    const worker = new Worker(new URL("./decoder.worker.ts", import.meta.url), {
      type: "module",
    });

    worker.onmessage = (event: MessageEvent<WorkerResponseMessage>) => {
      const data = event.data;
      const pending = pendingRequests.get(data.id);
      if (!pending) return;

      pendingRequests.delete(data.id);

      if (data.ok) {
        pending.resolve(data.buffer);
      } else {
        if (data.isAborted) {
          pending.reject(new Error("ABORTED"));
        } else {
          pending.reject(new Error(data.error || "Worker decode failed"));
        }
      }
    };

    worker.onerror = (err) => console.error("Worker runtime error:", err);
    workerPool.push(worker);
    return worker;
  }

  const worker = workerPool[currentWorkerIndex];
  currentWorkerIndex = (currentWorkerIndex + 1) % maxWorkers;
  return worker;
}

export function extractTsWithAbort(urlsString: string): { promise: Promise<ArrayBuffer>, abort: () => void } {
  const cached = decodedTsCache.get(urlsString);
  if (cached) {
    return { promise: cached, abort: () => {} };
  }

  const worker = getWorker();
  const id = ++requestId;

  const promise = new Promise<ArrayBuffer>((resolve, reject) => {
    const timeoutId = setTimeout(() => {
      pendingRequests.delete(id);
      reject(new Error("Worker timeout (30s)"));
    }, 30000);

    pendingRequests.set(id, { 
      resolve: (buffer) => { clearTimeout(timeoutId); resolve(buffer); }, 
      reject: (err) => { clearTimeout(timeoutId); reject(err); }, 
      worker 
    });
    worker.postMessage({ id, urlsString, action: "decode" });
  });

  setLimitedCache(decodedTsCache, urlsString, promise, 40);

  const abort = () => {
    const req = pendingRequests.get(id);
    if (req) {
      req.worker.postMessage({ id, action: "abort" });
      req.reject(new Error("ABORTED"));
      pendingRequests.delete(id);
      decodedTsCache.delete(urlsString);
    }
  };

  promise.catch((err) => {
    if (err.message !== "ABORTED") {
      decodedTsCache.delete(urlsString);
    }
  });

  return { promise, abort };
}

export async function extractTs(urlsString: string): Promise<ArrayBuffer> {
  return extractTsWithAbort(urlsString).promise;
}

export function warmupDecodeWorker() {
  if (typeof window === "undefined") return;
  try {
    getWorker();
  } catch (err) {}
}