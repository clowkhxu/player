import { extractTsWithAbort, warmupDecodeWorker } from "../../../public/decoder";
import { parseVTT, SubtitleItem, VttCueItem } from "./utils";

export const createCustomPlaylistLoader = (
  artInstance: any,
  video: HTMLVideoElement,
  url: string,
  subUrl: string,
  isIOS: boolean,
  destroyedRef: React.MutableRefObject<boolean>,
  playerRef: React.RefObject<HTMLDivElement>,
  secondaryCuesRef: React.MutableRefObject<VttCueItem[]>,
  secondaryCueIndexRef: React.MutableRefObject<number>
) => {
  return class CustomPlaylistLoader extends window.Hls.DefaultConfig.loader {
    private disposed = false;

    destroy() {
      this.disposed = true;
      if (super.destroy) super.destroy();
    }

    constructor(config: any) {
      super(config);
      const originalLoad = this.load.bind(this);
      warmupDecodeWorker();

      this.load = (context: any, loadConfig: any, callbacks: any) => {
        const originalOnSuccess = callbacks.onSuccess;

        callbacks.onSuccess = (response: any, stats: any, ctx: any) => {
          if (this.disposed || destroyedRef.current) return;

          try {
            if (response?.data) {
              const isArrayBuffer = response.data instanceof ArrayBuffer;
              let text = isArrayBuffer
                ? new TextDecoder().decode(response.data)
                : String(response.data);

              let parsedSubs: SubtitleItem[] = [];

              if (text.includes("#EXTM3U")) {
                const lines = text.split(/\r?\n/);
                const newLines: string[] = [];
                const parts: string[] = [];
                
                let hasTargetDuration = false;
                let hasMediaSequence = false;
                let maxDuration = 0;

                for (let i = 0; i < lines.length; i++) {
                  const line = lines[i].trim();
                  if (!line) continue;

                  if (line.startsWith("#EXT-X-TARGETDURATION")) hasTargetDuration = true;
                  if (line.startsWith("#EXT-X-MEDIA-SEQUENCE")) hasMediaSequence = true;

                  if (line.startsWith("#EXT-X-VERSION")) {
                    newLines.push("#EXT-X-VERSION:3");
                    continue;
                  }

                  if (line.startsWith("#EXTINF:")) {
                    const match = line.match(/#EXTINF:([\d.]+)/);
                    if (match) {
                      const duration = parseFloat(match[1]);
                      if (duration > maxDuration) maxDuration = duration;
                    }
                  }

                  if (line.startsWith("#EXT-X-MEDIA:TYPE=SUBTITLES")) {
                    const nameMatch = line.match(/NAME="([^"]+)"/);
                    const uriMatch = line.match(/URI="([^"]+)"/);
                    const isDefault = line.includes("DEFAULT=YES");

                    if (nameMatch && uriMatch) {
                      let subAbsoluteUrl = uriMatch[1];

                      try {
                        subAbsoluteUrl = new URL(subAbsoluteUrl, url).href;
                        if (
                          window.location.protocol === "https:" &&
                          subAbsoluteUrl.startsWith("http:")
                        ) {
                          subAbsoluteUrl = subAbsoluteUrl.replace(/^http:/, "https:");
                        }
                      } catch (err) {
                        console.error("Lỗi parse URL Sub:", err);
                      }

                      parsedSubs.push({
                        name: nameMatch[1],
                        url: subAbsoluteUrl,
                        default: isDefault,
                      });
                    }

                    newLines.push(line);
                    continue;
                  }

                  if (line.startsWith("#EXT-X-PART:")) {
                    parts.push(line.replace("#EXT-X-PART:", ""));
                    continue;
                  }

                  if (line.startsWith("#EXT-X-PARTS-COUNT")) {
                    continue;
                  }

                  if (!line.startsWith("#") && parts.length > 0) {
                    newLines.push(parts.join("|"));
                    parts.length = 0;
                    continue;
                  }

                  newLines.push(line);
                }

                if (parts.length > 0) {
                  newLines.push(parts.join("|"));
                }

                if (!hasTargetDuration && maxDuration > 0) {
                  const targetDuration = Math.ceil(maxDuration);
                  const insertIndex = newLines.findIndex(l => l.startsWith("#EXT-X-VERSION")) + 1 || 1;
                  newLines.splice(insertIndex, 0, `#EXT-X-TARGETDURATION:${targetDuration}`);
                }

                if (!hasMediaSequence) {
                  const insertIndex = newLines.findIndex(l => l.startsWith("#EXT-X-TARGETDURATION")) + 1 || 1;
                  newLines.splice(insertIndex, 0, `#EXT-X-MEDIA-SEQUENCE:0`);
                }

                text = newLines.join("\n");
                response.data = isArrayBuffer
                  ? new TextEncoder().encode(text).buffer
                  : text;
              }

              if (parsedSubs.length > 0 && !artInstance.subsConfigured) {
                artInstance.subsConfigured = true;

                if (isIOS) {
                  video.querySelectorAll("track").forEach((t) => t.remove());

                  parsedSubs.forEach((s) => {
                    const track = document.createElement("track");
                    track.className = "ios-native-sub";
                    track.kind = "subtitles";
                    track.label = s.name;
                    track.srclang = "vi";
                    track.src = s.url;
                    video.appendChild(track);

                    setTimeout(() => {
                      if (track.track) track.track.mode = "hidden";
                    }, 80);
                  });

                  const onBeginFullscreen = () => {
                    const tracks = video.querySelectorAll("track.ios-native-sub");
                    tracks.forEach((t: any) => {
                      if (artInstance.currentSubUrl && t.src.includes(artInstance.currentSubUrl)) {
                        if (t.track) t.track.mode = "showing";
                      } else {
                        if (t.track) t.track.mode = "hidden";
                      }
                    });
                  };

                  const onEndFullscreen = () => {
                    const tracks = video.querySelectorAll("track.ios-native-sub");
                    tracks.forEach((t: any) => {
                      if (t.track) t.track.mode = "hidden";
                    });
                  };

                  video.addEventListener("webkitbeginfullscreen", onBeginFullscreen);
                  video.addEventListener("webkitendfullscreen", onEndFullscreen);

                  artInstance.on("destroy", () => {
                    video.removeEventListener("webkitbeginfullscreen", onBeginFullscreen);
                    video.removeEventListener("webkitendfullscreen", onEndFullscreen);
                  });
                }

                const selectors = [
                  { html: "Tắt", url: "" },
                  ...parsedSubs.map((s) => ({ html: s.name, url: s.url })),
                ];

                const dualSelectors = [
                  { html: "Tắt song ngữ", url: "" },
                  ...parsedSubs.map((s) => ({ html: s.name, url: s.url })),
                ];

                const defaultSub = parsedSubs.find((s) => s.default);
                const defaultTooltip = defaultSub?.name || "Tắt";

                setTimeout(() => {
                  if (destroyedRef.current) return;

                  artInstance.setting.add({
                    html: "Phụ đề",
                    width: 250,
                    tooltip: defaultTooltip,
                    selector: selectors,
                    onSelect: function (item: any) {
                      artInstance.currentSubUrl = item.url;

                      if (item.url) {
                        artInstance.subtitle.switch(item.url, { name: item.html });
                        artInstance.subtitle.show = true;
                      } else {
                        artInstance.subtitle.switch("", { name: "" });
                        artInstance.subtitle.show = false;
                      }

                      if (isIOS) {
                        setTimeout(() => {
                          video.querySelectorAll("track:not(.ios-native-sub)").forEach((t) => t.remove());
                        }, 80);
                      }

                      return item.html;
                    },
                  });

                  artInstance.setting.add({
                    html: "Song ngữ",
                    width: 250,
                    tooltip: "Tắt",
                    selector: dualSelectors,
                    onSelect: async function (item: any) {
                      const subDiv = playerRef.current?.querySelector(".art-subtitle-secondary") as HTMLElement;

                      if (item.url) {
                        playerRef.current?.classList.add("has-dual-sub");
                        if (subDiv) subDiv.style.display = "block";

                        try {
                          const res = await fetch(item.url, { cache: "force-cache" });
                          const vttText = await res.text();
                          secondaryCuesRef.current = parseVTT(vttText);
                          secondaryCueIndexRef.current = 0;
                        } catch (err) {
                          console.error("Lỗi tải phụ đề song ngữ:", err);
                          secondaryCuesRef.current = [];
                          secondaryCueIndexRef.current = 0;
                          if (subDiv) subDiv.innerHTML = "";
                        }
                      } else {
                        playerRef.current?.classList.remove("has-dual-sub");
                        if (subDiv) {
                          subDiv.style.display = "none";
                          subDiv.innerHTML = "";
                        }
                        secondaryCuesRef.current = [];
                        secondaryCueIndexRef.current = 0;
                      }

                      return item.html;
                    },
                  });

                  if (defaultSub?.url && !subUrl) {
                    artInstance.currentSubUrl = defaultSub.url;
                    artInstance.subtitle.switch(defaultSub.url, { name: defaultSub.name });
                    artInstance.subtitle.show = true;

                    if (isIOS) {
                      setTimeout(() => {
                        video.querySelectorAll("track:not(.ios-native-sub)").forEach((t) => t.remove());
                      }, 80);
                    }
                  }
                }, 300);
              }
            }
          } catch (err) {
            console.error("Lỗi xử lý playlist:", err);
          }

          originalOnSuccess(response, stats, ctx);
        };

        originalLoad(context, loadConfig, callbacks);
      };
    }
  };
};

export const createCustomFragmentLoader = (
  destroyedRef: React.MutableRefObject<boolean>
) => {
  return class CustomFragmentLoader extends window.Hls.DefaultConfig.loader {
    private disposed = false;
    private abortCurrentLoad: (() => void) | null = null;

    abort() {
      if (this.abortCurrentLoad) {
        this.abortCurrentLoad();
        this.abortCurrentLoad = null;
      }
    }

    destroy() {
      this.disposed = true;
      this.abort();
      if (super.destroy) super.destroy();
    }

    constructor(config: any) {
      super(config);
      const originalLoad = this.load.bind(this);
      warmupDecodeWorker();

      this.load = async (context: any, loadConfig: any, callbacks: any) => {
        if (this.disposed || destroyedRef.current) return;

        let urlStr = String(context.url || "");
        
        if (window.location.protocol === "https:") {
          urlStr = urlStr.replace(/http:\/\//gi, "https://");
          context.url = urlStr;
        }

        const isStandardTs = urlStr.split('?')[0].toLowerCase().endsWith(".ts");
        if (isStandardTs) {
          originalLoad(context, loadConfig, callbacks);
          return;
        }

        try {
          const trequest = performance.now();
          const { promise, abort } = extractTsWithAbort(urlStr);
          this.abortCurrentLoad = abort;

          const buffer = await promise;
          this.abortCurrentLoad = null;

          if (this.disposed || destroyedRef.current) return;

          const tnow = performance.now();

          callbacks.onSuccess(
            { url: urlStr, data: buffer }, 
            {
              trequest,
              tfirst: tnow,
              tload: tnow,
              loaded: buffer.byteLength,
              total: buffer.byteLength,
            },
            context
          );
        } catch (err: any) {
          if (err.message === "ABORTED") {
            if (callbacks.onAbort) callbacks.onAbort(context.stats, context, null);
            return;
          }
          console.error("Lỗi giải mã TS:", err);
          callbacks.onError({ code: 404, text: err.message }, context, null);
        }
      };
    }
  };
};