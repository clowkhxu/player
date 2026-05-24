'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { VttCueItem, isIOSDevice, normalizeHttpUrl } from './utils';
import { createCustomFragmentLoader } from './loaders';
import { 
  ICON_LOADING, ICON_STATE, ICON_INDICATOR, ICON_SETTING,
  BTN_PLAY_PAUSE, BTN_BACKWARD, BTN_FORWARD, 
  ICON_PIP, ICON_FULLSCREEN_ON, ICON_FULLSCREEN_OFF
} from './icons';

declare global {
  interface Window {
    Artplayer: any;
    Hls: any;
    __V_DATA__?: string;
  }
}

function timeToSeconds(timeStr: string) {
  const parts = timeStr.split(':');
  let seconds = 0;
  if (parts.length === 3) {
    seconds = parseFloat(parts[0]) * 3600 + parseFloat(parts[1]) * 60 + parseFloat(parts[2]);
  } else if (parts.length === 2) {
    seconds = parseFloat(parts[0]) * 60 + parseFloat(parts[1]);
  }
  return seconds;
}

function parseVTT(data: string): VttCueItem[] {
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

function updateNativeTrack(video: HTMLVideoElement, url: string, label: string) {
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

export default function PlayerContent() {
  const params = useParams();
  const searchParams = useSearchParams();

  const playerRef = useRef<HTMLDivElement>(null);
  const artRef = useRef<any>(null);
  const subtitleSecondaryRef = useRef<HTMLElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const destroyedRef = useRef(false);
  const secondaryCueIndexRef = useRef(0);
  const secondaryCuesRef = useRef<VttCueItem[]>([]);

  const [error, setError] = useState<string | null>(null);
  const [isReady, setIsReady] = useState(false);

  const isIOS = useMemo(() => isIOSDevice(), []);

  useEffect(() => {
    destroyedRef.current = false;
    let mounted = true;
    let art: any = null;

    const rawData = params?.data;
    let rawUrl = Array.isArray(rawData) ? rawData.join('/') : rawData || '';
    
    // --- VÁ LỖI MẤT DẤU GẠCH CHÉO TRONG NEXT.JS ---
    rawUrl = rawUrl.replace(/(https?):\/+/g, "$1://");

    const poster = searchParams.get('poster') || '';
    const querySub = searchParams.get('sub') || '';

    if (!rawUrl) {
      setError('Không tìm thấy video');
      return;
    }

    const videoUrl = normalizeHttpUrl(rawUrl);
    const subUrl = querySub ? normalizeHttpUrl(querySub) : '';

    if (!videoUrl || !videoUrl.startsWith('http')) {
      setError('Link video không hợp lệ.');
      return;
    }

    const storageKey = `resume_position_${encodeURIComponent(videoUrl)}`;

    const getSecondarySubEl = () => {
      if (!subtitleSecondaryRef.current && playerRef.current) {
        subtitleSecondaryRef.current = playerRef.current.querySelector('.art-subtitle-secondary');
      }
      return subtitleSecondaryRef.current;
    };

    const updateSecondarySubtitle = (currentTime: number) => {
      const subDiv = getSecondarySubEl();
      if (!subDiv) return;

      const cues = secondaryCuesRef.current;
      if (!cues.length) {
        if (subDiv.innerHTML) subDiv.innerHTML = '';
        return;
      }

      let index = secondaryCueIndexRef.current;
      const currentCue = cues[index];

      if (currentCue && currentTime >= currentCue.start && currentTime <= currentCue.end) {
        if (subDiv.innerHTML !== currentCue.text) subDiv.innerHTML = currentCue.text;
        return;
      }

      if (currentCue && currentTime > currentCue.end) {
        while (index < cues.length && currentTime > cues[index].end) index++;
      } else {
        while (index > 0 && currentTime < cues[index]?.start) index--;
        while (index > 0 && currentTime < cues[index - 1].start) index--;
      }

      secondaryCueIndexRef.current = Math.max(0, Math.min(index, cues.length - 1));
      const nextCue = cues[secondaryCueIndexRef.current];

      if (nextCue && currentTime >= nextCue.start && currentTime <= nextCue.end) {
        if (subDiv.innerHTML !== nextCue.text) subDiv.innerHTML = nextCue.text;
      } else if (subDiv.innerHTML) {
        subDiv.innerHTML = '';
      }
    };

    const scheduleSaveResume = (time: number) => {
      if (saveTimerRef.current) return;
      saveTimerRef.current = window.setTimeout(() => {
        try { localStorage.setItem(storageKey, time.toFixed(3)); } catch {}
        saveTimerRef.current = null;
      }, 1200);
    };

    const clearSaveTimer = () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };

    const initPlayer = () => {
      if (!mounted || !window.Artplayer || !window.Hls || !playerRef.current) return;

      art = new window.Artplayer({
        container: playerRef.current,
        url: videoUrl,
        type: 'm3u8',
        poster,
        autoplay: true,
        autoSize: false,
        playbackRate: true,
        aspectRatio: true,
        setting: true,
        pip: true,
        fullscreen: true,
        fullscreenWeb: false,
        subtitleOffset: false,
        miniProgressBar: false,
        lock: false,
        fastForward: true,
        autoPlayback: false,
        mutex: true,
        theme: '#a2b2ff',
        lang: 'vi',
        i18n: {
          vi: {
            Play: 'Phát', Pause: 'Tạm dừng', Volume: 'Âm lượng', Mute: 'Tắt tiếng', Speed: 'Tốc độ', Normal: 'Bình thường', 'Aspect Ratio': 'Tỷ lệ khung hình', Default: 'Mặc định', Subtitle: 'Phụ đề', Off: 'Tắt', Auto: 'Tự động', 'Mini Player': 'Thu nhỏ', Fullscreen: 'Toàn màn hình', 'Web Fullscreen': 'Toàn màn hình web', 'Exit Fullscreen': 'Thoát toàn màn hình', Quality: 'Chất lượng', Setting: 'Cài đặt',
          },
        },
        icons: {
          loading: ICON_LOADING,
          state: ICON_STATE,
          indicator: ICON_INDICATOR,
          setting: ICON_SETTING,
          pip: ICON_PIP,
          fullscreenOn: ICON_FULLSCREEN_ON,
          fullscreenOff: ICON_FULLSCREEN_OFF
        },
        layers: [{ name: 'secondarySub', html: '<div class="art-subtitle-secondary"></div>' }],
        controls: [
          {
            name: 'btnCustomPlayPause',
            position: 'left',
            index: 1, 
            html: BTN_PLAY_PAUSE,
            tooltip: 'Phát/Tạm dừng',
            mounted: function ($control: any) {
              const artInstance = this as any;
              const playBtn = $control.querySelector('.play');
              const pauseBtn = $control.querySelector('.pause');

              const updateIcons = () => {
                if (artInstance.video.paused) {
                  if(pauseBtn) pauseBtn.style.display = 'none';
                  if(playBtn) playBtn.style.display = 'block';
                } else {
                  if(playBtn) playBtn.style.display = 'none';
                  if(pauseBtn) pauseBtn.style.display = 'block';
                }
              };

              $control.addEventListener('click', () => artInstance.toggle());
              artInstance.on('video:play', updateIcons);
              artInstance.on('video:playing', updateIcons);
              artInstance.on('video:pause', updateIcons);
              updateIcons();
            },
          },
          {
            name: 'btnRewind',
            position: 'left',
            index: 2,
            html: BTN_BACKWARD,
            tooltip: 'Lùi 10s',
            click: function (this: any) { this.seek = Math.max(0, this.currentTime - 10); },
          },
          {
            name: 'btnForward',
            position: 'left',
            index: 3,
            html: BTN_FORWARD,
            tooltip: 'Tiến 10s',
            click: function (this: any) { this.seek = Math.min(Number.isFinite(this.duration) ? this.duration : this.currentTime + 10, this.currentTime + 10); },
          },
        ],
        customType: {
          m3u8: function (video: HTMLVideoElement, url: string, artInstance: any) {
            artInstance.currentSubUrl = subUrl || '';
            video.crossOrigin = 'anonymous';
            video.preload = 'auto';
            video.playsInline = true;

            if (window.Hls?.isSupported()) {
              if (artInstance.hls) {
                artInstance.hls.destroy();
                artInstance.hls = null;
              }

              class CustomPlaylistLoader extends window.Hls.DefaultConfig.loader {
                constructor(config: any) {
                  super(config);
                  const originalLoad = this.load.bind(this);
                  this.load = (context: any, loadConfig: any, callbacks: any) => {
                    const originalOnSuccess = callbacks.onSuccess;
                    callbacks.onSuccess = (response: any, stats: any, context: any) => {
                      if (response.data) {
                        const isArrayBuffer = response.data instanceof ArrayBuffer;
                        let text = isArrayBuffer ? new TextDecoder().decode(response.data) : response.data;
                        
                        let parsedSubs: {name: string, url: string, default: boolean}[] = [];

                        if (text.includes('#EXTM3U')) {
                          let lines = text.split(/\r?\n/);
                          let newLines: string[] = [];
                          let parts: string[] = [];
                          
                          let hasTargetDuration = false;
                          let hasMediaSequence = false;
                          let maxDuration = 0;
                          
                          for (let i = 0; i < lines.length; i++) {
                            let line = lines[i].trim();
                            
                            if (line.startsWith('#EXT-X-TARGETDURATION')) hasTargetDuration = true;
                            if (line.startsWith('#EXT-X-MEDIA-SEQUENCE')) hasMediaSequence = true;
                            
                            if (line.startsWith('#EXTINF:')) {
                              const match = line.match(/#EXTINF:([\d.]+)/);
                              if (match) {
                                const duration = parseFloat(match[1]);
                                if (duration > maxDuration) maxDuration = duration;
                              }
                            }
                            
                            if (line.startsWith('#EXT-X-MEDIA:TYPE=SUBTITLES')) {
                              const nameMatch = line.match(/NAME="([^"]+)"/);
                              const uriMatch = line.match(/URI="([^"]+)"/);
                              const isDefault = line.includes('DEFAULT=YES');
                              if (nameMatch && uriMatch) {
                                parsedSubs.push({ name: nameMatch[1], url: uriMatch[1], default: isDefault });
                              }
                              newLines.push(line);
                            }
                            else if (line.startsWith('#EXT-X-PART:')) {
                              parts.push(line.substring(12));
                            } else if (line.startsWith('#EXT-X-PARTS-COUNT:')) {
                              // Skip
                            } else if (line.startsWith('http') && parts.length > 0) {
                              newLines.push(parts.join('|'));
                              parts = [];
                            } else if (line !== '') {
                              newLines.push(line);
                            }
                          }

                          if (!hasTargetDuration && maxDuration > 0) {
                            const targetDuration = Math.ceil(maxDuration);
                            const insertIndex = newLines.findIndex(l => l.startsWith('#EXT-X-VERSION')) + 1 || 1;
                            newLines.splice(insertIndex, 0, `#EXT-X-TARGETDURATION:${targetDuration}`);
                          }

                          if (!hasMediaSequence) {
                            const insertIndex = newLines.findIndex(l => l.startsWith('#EXT-X-TARGETDURATION')) + 1 || 1;
                            newLines.splice(insertIndex, 0, `#EXT-X-MEDIA-SEQUENCE:0`);
                          }

                          text = newLines.join('\n');
                          response.data = isArrayBuffer ? new TextEncoder().encode(text).buffer : text;
                        }

                        if (parsedSubs.length > 0 && !artInstance.subsConfigured) {
                          artInstance.subsConfigured = true;
                          let selectors = [{ html: 'Tắt', url: '' }];
                          let dualSelectors = [{ html: 'Tắt song ngữ', url: '' }];
                          
                          parsedSubs.forEach(s => {
                            selectors.push({ html: s.name, url: s.url });
                            dualSelectors.push({ html: s.name, url: s.url });
                          });

                          const defaultSub = parsedSubs.find(s => s.default);
                          const defaultTooltip = defaultSub ? defaultSub.name : 'Tắt';

                          setTimeout(() => {
                            if (destroyedRef.current) return;
                            try {
                                artInstance.setting.add({
                                  html: 'Phụ đề',
                                  width: 250,
                                  tooltip: defaultTooltip,
                                  selector: selectors,
                                  onSelect: function (item: any) {
                                    if (item.url) {
                                      artInstance.subtitle.url = item.url;
                                      artInstance.subtitle.show = true;
                                      artInstance.isMainSubActive = true;
                                      updateNativeTrack(video, item.url, item.html);
                                    } else {
                                      artInstance.subtitle.show = false;
                                      artInstance.isMainSubActive = false;
                                      if (artInstance.template && artInstance.template.$subtitle) {
                                        artInstance.template.$subtitle.innerHTML = '';
                                      }
                                      updateNativeTrack(video, '', '');
                                    }
                                    artInstance.updateFontSizeVisibility?.();
                                    return item.html;
                                  }
                                });
    
                                artInstance.setting.add({
                                  html: 'Song ngữ',
                                  width: 250,
                                  tooltip: 'Tắt',
                                  selector: dualSelectors,
                                  onSelect: async function (item: any) {
                                    const subDiv = getSecondarySubEl();
                                    if (item.url) {
                                      artInstance.isDualSubActive = true;
                                      if (playerRef.current) playerRef.current.classList.add('has-dual-sub');
                                      if (subDiv) subDiv.style.display = 'block';
                                      try {
                                        const res = await fetch(item.url);
                                        const vttText = await res.text();
                                        secondaryCuesRef.current = parseVTT(vttText);
                                        secondaryCueIndexRef.current = 0;
                                      } catch (e) {
                                        console.error(e);
                                      }
                                    } else {
                                      artInstance.isDualSubActive = false;
                                      if (playerRef.current) playerRef.current.classList.remove('has-dual-sub');
                                      if (subDiv) subDiv.style.display = 'none';
                                      secondaryCuesRef.current = [];
                                      secondaryCueIndexRef.current = 0;
                                      if (subDiv) subDiv.innerHTML = '';
                                    }
                                    artInstance.updateFontSizeVisibility?.();
                                    return item.html;
                                  }
                                });
    
                                if (defaultSub && defaultSub.url) {
                                  artInstance.subtitle.url = defaultSub.url;
                                  artInstance.subtitle.show = true;
                                  artInstance.isMainSubActive = true;
                                  updateNativeTrack(video, defaultSub.url, defaultSub.name);
                                } else {
                                  artInstance.isMainSubActive = false;
                                  if (artInstance.template && artInstance.template.$subtitle) {
                                      artInstance.template.$subtitle.innerHTML = '';
                                  }
                                }
                                artInstance.updateFontSizeVisibility?.();
                            } catch (e) {}
                          }, 1000);
                        }
                      }
                      originalOnSuccess(response, stats, context);
                    };
                    originalLoad(context, loadConfig, callbacks);
                  };
                }
              }

              const CustomFragmentLoader = createCustomFragmentLoader(destroyedRef);

              const hls = new window.Hls({
                pLoader: CustomPlaylistLoader,
                fLoader: CustomFragmentLoader,
                enableWorker: true,
                lowLatencyMode: false,
                
                backBufferLength: 30,
                maxBufferLength: 60,
                maxMaxBufferLength: 180,
                maxBufferSize: 100 * 1024 * 1024,
                startFragPrefetch: true,     
                fragLoadingTimeOut: 30000,   
                manifestLoadingTimeOut: 20000,
                levelLoadingTimeOut: 20000,
                appendErrorMaxRetry: 5,      
                stretchShortVideoTrack: true, 
                maxAudioFramesDrift: 1,       
                maxFragLookUpTolerance: 0.2,
                
                capLevelToPlayerSize: true,
                startLevel: -1,
                testBandwidth: true,
                abrEwmaFastLive: 2.0,
                abrEwmaSlowLive: 6.0,
                abrEwmaFastVoD: 2.0,
                abrEwmaSlowVoD: 8.0,
                maxStarvationDelay: 4,
                maxLoadingDelay: 4,
              });

              hls.loadSource(url);
              hls.attachMedia(video);
              artInstance.hls = hls;

              hls.on(window.Hls.Events.ERROR, (_event: any, data: any) => {
                if (destroyedRef.current) return;
                if (data?.fatal) {
                  switch (data.type) {
                    case window.Hls.ErrorTypes.NETWORK_ERROR:
                      hls.startLoad();
                      break;
                    case window.Hls.ErrorTypes.MEDIA_ERROR:
                      hls.recoverMediaError();
                      break;
                    default:
                      hls.destroy();
                      break;
                  }
                }
              });

              artInstance.on('destroy', () => {
                try { hls.destroy(); } catch {}
              });
            } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
              video.src = url;
            } else if (artInstance?.notice) {
              artInstance.notice.show = 'Unsupported playback format: m3u8';
            }
          },
        },
        subtitle: subUrl ? { url: subUrl, type: 'vtt', encoding: 'utf-8' } : {},
      });

      artRef.current = art;

      art.on('ready', () => {
        if (!mounted) return;
        setIsReady(true);
        subtitleSecondaryRef.current = playerRef.current?.querySelector('.art-subtitle-secondary') || null;

        if (art.subtitle) {
          art.subtitle.show = true;
        }

        if (subUrl) {
          updateNativeTrack(art.video, subUrl, 'Phụ đề');
        }

        art.isMainSubActive = !!subUrl;
        art.isDualSubActive = false;

        art.updateFontSizeVisibility = () => {
          const isActive = art.isMainSubActive || art.isDualSubActive;
          
          if (isActive) {
              playerRef.current?.classList.add('has-active-sub');
          } else {
              playerRef.current?.classList.remove('has-active-sub');
          }

          const label = playerRef.current?.querySelector('.font-size-label');
          if (label) {
              const item = label.closest('.art-setting-item') as HTMLElement;
              if (item) {
                  item.style.setProperty('display', isActive ? 'flex' : 'none', 'important');
              }
          }
        };

        art.setting.add({
          html: '<span class="font-size-label">Cỡ chữ</span>', tooltip: '100%',
          selector: [{ html: '80%', scale: '0.8' }, { html: '90%', scale: '0.9' }, { html: '100%', scale: '1', default: true }, { html: '115%', scale: '1.15' }, { html: '130%', scale: '1.3' }, { html: '150%', scale: '1.5' }],
          onSelect: function (item: any) { document.documentElement.style.setProperty('--sub-scale', item.scale); return item.html; },
        });

        art.on('setting', () => {
            setTimeout(() => art.updateFontSizeVisibility(), 50);
        });

        setTimeout(() => art.updateFontSizeVisibility(), 200);

        if (isIOS) {
          const videoEl = art.video;

          const handleBeginFullscreen = () => {
            if (art.template.$subtitle) {
              art.template.$subtitle.style.setProperty('display', 'none', 'important');
            }
            
            if (videoEl.textTracks) {
              for (let i = 0; i < videoEl.textTracks.length; i++) {
                const track = videoEl.textTracks[i];
                if (track.label && track.label !== 'artplayer' && track.label !== '') {
                  track.mode = 'showing';
                } else {
                  track.mode = 'disabled';
                }
              }
            }
          };

          const handleEndFullscreen = () => {
            if (art.template.$subtitle) {
              art.template.$subtitle.style.removeProperty('display');
            }

            if (videoEl.textTracks) {
              for (let i = 0; i < videoEl.textTracks.length; i++) {
                videoEl.textTracks[i].mode = 'hidden'; 
              }
            }
          };

          videoEl.addEventListener('webkitbeginfullscreen', handleBeginFullscreen);
          videoEl.addEventListener('webkitendfullscreen', handleEndFullscreen);

          art.on('destroy', () => {
            videoEl.removeEventListener('webkitbeginfullscreen', handleBeginFullscreen);
            videoEl.removeEventListener('webkitendfullscreen', handleEndFullscreen);
          });
        }

        try {
          const savedTime = Number(localStorage.getItem(storageKey) || '0');
          if (savedTime > 0 && Number.isFinite(savedTime)) art.seek = savedTime;
        } catch {}
      });

      art.on('video:timeupdate', () => {
        if (!mounted) return;
        const currentTime = art.currentTime || 0;
        if (currentTime > 0) scheduleSaveResume(currentTime);
        
        if (secondaryCuesRef.current.length) {
          window.requestAnimationFrame(() => updateSecondarySubtitle(currentTime));
        }
      });

      art.on('seek', () => {
        if (!mounted) return;
        const currentTime = art.currentTime || 0;
        scheduleSaveResume(currentTime);
        
        if (secondaryCuesRef.current.length) {
          window.requestAnimationFrame(() => updateSecondarySubtitle(currentTime));
        }
      });

      art.on('video:ended', () => { try { localStorage.removeItem(storageKey); } catch {} });
      art.on('error', () => { if (mounted) setIsReady(true); });
    };

    const waitForLibraries = () => {
      if (window.Artplayer && window.Hls) {
        initPlayer();
        return;
      }
      let retry = 0;
      const timer = window.setInterval(() => {
        retry += 1;
        if (window.Artplayer && window.Hls) {
          clearInterval(timer);
          initPlayer();
        } else if (retry >= 100) {
          clearInterval(timer);
          if (mounted) {
            setError('Không tải được thư viện player.');
            setIsReady(true);
          }
        }
      }, 50);
      return () => clearInterval(timer);
    };

    const cleanupWait = waitForLibraries();

    return () => {
      mounted = false;
      destroyedRef.current = true;
      cleanupWait?.();
      clearSaveTimer();
      if (artRef.current?.destroy) {
        try { artRef.current.destroy(false); } catch {}
        artRef.current = null;
      }
      secondaryCuesRef.current = [];
      secondaryCueIndexRef.current = 0;
      subtitleSecondaryRef.current = null;
    };
  }, [params, searchParams, isIOS]);

  if (error) {
    return <h3 className="error-message" style={{ color: 'white', fontFamily: 'Arial, sans-serif', textAlign: 'center', padding: '16px', zIndex: 10000, position: 'relative' }}>{error}</h3>;
  }

return (
    <>
      <style dangerouslySetInnerHTML={{__html: `
        /* 1. Import phông chữ từ Google Fonts */
        @import url('https://fonts.googleapis.com/css2?family=Montserrat:wght@600&display=swap');

        /* 2. Tăng sức mạnh Selector để đè hoàn toàn CSS bên page.tsx */
        html body .artplayer-app .art-video-player .art-subtitle, 
        html body .artplayer-app .art-subtitle-secondary {
            font-family: 'Montserrat', sans-serif !important;
            font-weight: 600 !important; /* In đậm 100% giống nhau */
            font-style: normal !important; /* Ép bỏ in nghiêng (italic) của sub song ngữ cũ nếu có */
            color: #ffffff !important;
            
            /* Đổ bóng 8 hướng để tạo viền đen (Stroke) sắc nét kết hợp bóng mờ bên dưới */
            text-shadow: 
                2px 2px 0 #000, 
               -2px -2px 0 #000, 
                2px -2px 0 #000, 
               -2px 2px 0 #000, 
                0px 2px 0 #000, 
                2px 0px 0 #000, 
                0px -2px 0 #000, 
               -2px 0px 0 #000,
                0px 4px 5px rgba(0,0,0,0.5) !important;
        }

        /* 3. Canh lề mobile để các nút không bị che */
        @media (max-width: 768px) {
          .art-controls-left .art-control {
            margin-left: 0 !important;
            margin-right: 0 !important;
            padding: 0 4px !important;
          }
        }

        /* 4. Ẩn menu cỡ chữ khi không có class has-active-sub */
        .artplayer-app:not(.has-active-sub) .art-setting-item:has(.font-size-label) {
            display: none !important;
        }
      `}} />

      <div id="player-loader-overlay" style={{ opacity: isReady ? 0 : 1, pointerEvents: isReady ? 'none' : 'auto' }}>
        <div className="ripple-loader"><div /><div /></div>
      </div>
      <div ref={playerRef} className={`artplayer-app ${isReady ? 'ready' : ''}`} style={{ width: '100%', height: '100%', position: 'absolute', top: 0, left: 0 }} />
    </>
  );
}