import { VttCueItem } from './utils';

export function timeToSeconds(timeStr: string) {
  const parts = timeStr.split(':');
  let seconds = 0;
  if (parts.length === 3) {
    seconds = parseFloat(parts[0]) * 3600 + parseFloat(parts[1]) * 60 + parseFloat(parts[2]);
  } else if (parts.length === 2) {
    seconds = parseFloat(parts[0]) * 60 + parseFloat(parts[1]);
  }
  return seconds;
}

export function parseVTT(data: string): VttCueItem[] {
  const cues: VttCueItem[] = [];
  const blocks = data.split(/\n\s*\n/); 
  
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    if (!block || block.startsWith('WEBVTT')) continue;

    const lines = block.split(/\r?\n/);
    let timeLine = lines.find(l => l.includes('-->'));
    if (!timeLine) continue;

    const [startStr, endStr] = timeLine.split('-->');
    const start = timeToSeconds(startStr.trim());
    const end = timeToSeconds(endStr.trim());
    
    const textLines = lines.slice(lines.indexOf(timeLine) + 1);
    cues.push({ start, end, text: textLines.join('<br>') });
  }
  return cues;
}

export function updateNativeTrack(video: HTMLVideoElement, url: string, label: string) {
  if (!video) return;
  
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  
  const oldTracks = video.querySelectorAll ? video.querySelectorAll('track.ios-native-sub') : [];
  for (let i = 0; i < oldTracks.length; i++) {
    oldTracks[i].remove();
  }

  if (video.textTracks) {
    for (let i = 0; i < video.textTracks.length; i++) {
      video.textTracks[i].mode = 'disabled';
    }
  }
  
  if (url && isIOS) {
    const track = document.createElement('track');
    track.className = 'ios-native-sub';
    track.kind = 'subtitles';
    track.label = label || 'Subtitle';
    track.srclang = 'vi';
    track.src = url;
    track.default = true;
    video.appendChild(track);

    setTimeout(() => {
      if (!video.textTracks) return;
      const isFullscreen = (video as any).webkitDisplayingFullscreen; 
      for (let i = 0; i < video.textTracks.length; i++) {
        if (video.textTracks[i].label === track.label) {
          video.textTracks[i].mode = isFullscreen ? 'showing' : 'hidden';
        } else {
          video.textTracks[i].mode = 'disabled';
        }
      }
    }, 100);
  }
}