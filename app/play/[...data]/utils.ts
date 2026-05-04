export type SubtitleItem = {
  name: string;
  url: string;
  default: boolean;
};

export type VttCueItem = {
  start: number;
  end: number;
  text: string;
};

export const SECRET_KEY = 'AntiScanKey2026';

const IEND_MARKER = new Uint8Array([
  0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

export function extractAppendedData(buffer: ArrayBuffer): Uint8Array {
  const data = new Uint8Array(buffer);
  let iendIndex = -1;

  for (let i = data.length - IEND_MARKER.length; i >= 0; i--) {
    let match = true;
    for (let j = 0; j < IEND_MARKER.length; j++) {
      if (data[i + j] !== IEND_MARKER[j]) {
        match = false;
        break;
      }
    }
    if (match) {
      iendIndex = i + IEND_MARKER.length;
      break;
    }
  }

  if (iendIndex === -1) {
    throw new Error('Không tìm thấy IEND trong PNG');
  }

  return data.subarray(iendIndex);
}

export function timeToSeconds(timeStr: string): number {
  const cleaned = timeStr.split(/\s+/)[0].replace(',', '.');
  const parts = cleaned.split(':').map(Number);

  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }

  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }

  return Number(cleaned) || 0;
}

export function parseVTT(data: string): VttCueItem[] {
  const cues: VttCueItem[] = [];
  const lines = data.split(/\r?\n/);
  let currentCue: VttCueItem | null = null;

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    if (!line) {
      currentCue = null;
      continue;
    }

    if (line.startsWith('WEBVTT') || /^\d+$/.test(line)) {
      continue;
    }

    if (line.includes('-->')) {
      const [startStr, endStrRaw] = line.split('-->');
      const endStr = endStrRaw.trim().split(/\s+/)[0];

      currentCue = {
        start: timeToSeconds(startStr.trim()),
        end: timeToSeconds(endStr),
        text: '',
      };
      cues.push(currentCue);
      continue;
    }

    if (currentCue) {
      currentCue.text += currentCue.text ? `<br>${rawLine}` : rawLine;
    }
  }

  return cues;
}

export function normalizeHttpUrl(url: string): string {
  let value = decodeURIComponent(url);

  if (value.startsWith('http:/') && !value.startsWith('http://')) {
    value = value.replace('http:/', 'http://');
  } else if (value.startsWith('https:/') && !value.startsWith('https://')) {
    value = value.replace('https:/', 'https://');
  }

  if (typeof window !== 'undefined' && window.location.protocol === 'https:' && value.startsWith('http://')) {
    value = value.replace(/^http:\/\//i, 'https://');
  }

  return value;
}

export function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}