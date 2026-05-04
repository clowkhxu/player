function initPlayer(config) {
    const startTime = performance.now();
    const log = (msg) => {}; 

    const PLAYER_ASSETS = {
        icons: {
            loading: `<svg class="art-icon-loading" viewBox="0 0 50 50" fill="none" xmlns="http://www.w3.org/2000/svg"><path opacity="0.1" fill-rule="evenodd" clip-rule="evenodd" d="M25 45C36.0457 45 45 36.0457 45 25C45 13.9543 36.0457 5 25 5C13.9543 5 5 13.9543 5 25C5 36.0457 13.9543 45 25 45ZM25 50C38.8071 50 50 38.8071 50 25C50 11.1929 38.8071 0 25 0C11.1929 0 0 11.1929 0 25C0 38.8071 11.1929 50 25 50Z" fill="currentColor"/><path d="M25 0C11.1929 0 0 11.1929 0 25H5C5 13.9543 13.9543 5 25 5V0Z" fill="currentColor"><animateTransform attributeName="transform" type="rotate" from="0 25 25" to="360 25 25" dur="0.8s" repeatCount="indefinite" /></path></svg>`,
            state: `<svg class="art-icon-state" viewBox="0 0 1408 1600"><path fill="currentColor" d="M1384 831L56 1569q-23 13-39.5 3T0 1536V64q0-26 16.5-36T56 31l1328 738q23 13 23 31t-23 31"/></svg>`,
            indicator: `<svg class="art-icon-indicator" viewBox="0 0 22 22"><path d="M16.118 3.667h.382a3.667 3.667 0 013.667 3.667v7.333a3.667 3.667 0 01-3.667 3.667h-11a3.667 3.667 0 01-3.667-3.667V7.333A3.667 3.667 0 015.5 3.666h.382L4.95 2.053a1.1 1.1 0 011.906-1.1 l1.567 2.714h5.156L15.146.953a1.101 1.101 0 011.906 1.1l-.934 1.614z" fill="#333"/><path d="M5.561 5.194h10.878a2.2 2.2 0 012.2 2.2v7.211a2.2 2.2 0 01-2.2 2.2H5.561a2.2 2.2 0 01-2.2-2.2V7.394a2.2 2.2 0 01-2.2-2.2z" fill="#fff"/><path d="M6.967 8.556a1.1 1.1 0 011.1 1.1v2.689a1.1 1.1 0 11-2.2 0V9.656a1.1 1.1 0 011.1-1.1zM15.033 8.556a1.1 1.1 0 011.1 1.1v2.689a1.1 1.1 0 11-2.2 0V9.656a1.1 1.1 0 011.1-1.1z" fill="#333"/></svg>`
        }
    };

    const utils = {
        hexToRgba: (hex, opacity) => {
            if (!hex || hex === 'none') return 'rgba(0,0,0,0)';
            var r = 0, g = 0, b = 0;
            if (hex.length == 4) {
                r = "0x" + hex[1] + hex[1]; g = "0x" + hex[2] + hex[2]; b = "0x" + hex[3] + hex[3];
            } else if (hex.length == 7) {
                r = "0x" + hex[1] + hex[2]; g = "0x" + hex[3] + hex[4]; b = "0x" + hex[5] + hex[6];
            }
            return "rgba(" + +r + "," + +g + "," + +b + "," + opacity + ")";
        },
        createHlsLoader: (Hls) => {
            return class TiktokLoader extends Hls.DefaultConfig.loader {
                constructor(config) {
                    super(config);
                    const load = this.load.bind(this);
                    this.load = (context, config, callbacks) => {
                        if (context.type === 'frag') {
                            const onSuccess = callbacks.onSuccess;
                            callbacks.onSuccess = (response, stats, context, networkDetails) => {
                                const url = response.url || context.url;
                                if ((url.includes('ibyteimg.com') || url.includes('tiktokcdn.com')) && (!context.rangeStart || context.rangeStart === 0)) {
                                    if (response.data && response.data.byteLength > 188) {
                                        const view = new Uint8Array(response.data);
                                        if (view[0] === 0x89 && view[1] === 0x50 && view[2] === 0x4E && view[3] === 0x47) {
                                            response.data = response.data.slice(188);
                                        }
                                    }
                                }
                                onSuccess(response, stats, context, networkDetails);
                            };
                        }
                        load(context, config, callbacks);
                    };
                }
            };
        }
    };
    var vttUrl = config.vttUrl;
    var vttContent = config.vttContent;
    var useLogo = config.useLogo;
    var logoUrl = config.logoUrl;
    var logoPos = config.logoPos;
    var logoDuration = config.logoDuration;
    var logoFade = config.logoFade;
    var enableAds = config.enableAds;
    var adOverlayAds = config.adOverlayAds || [];
    var subtitles = config.subtitles || [];
    var adShownSet = {};
    var adShownSet = {};
    
    var m3u8Promise = null;
    if (config.m3u8Url && window.SECURE_PAYLOAD) {
        const fetchMethod = window._m3u8PreFetch ? Promise.resolve(window._m3u8PreFetch) : fetch(config.m3u8Url).then(r => r.arrayBuffer());
        
        m3u8Promise = fetchMethod
            .then(async buffer => {
                const decryptedBuffer = await decryptBuffer(buffer);
                if (decryptedBuffer) {
                    const m3u8Plain = new TextDecoder("utf-8").decode(decryptedBuffer);
                    return URL.createObjectURL(new Blob([m3u8Plain], { type: 'application/x-mpegURL' }));
                }
                throw new Error("Decrypt failed");
            })
            .catch(e => {
                throw e;
            });
    }

    const urlSafeBase64ToUint8Array = (str) => {
        if (!str) return new Uint8Array(0);
        let base64 = str.trim().replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/');
        while (base64.length % 4) base64 += '=';
        try {
            const binaryString = atob(base64);
            const len = binaryString.length;
            const bytes = new Uint8Array(len);
            for (let i = 0; i < len; i++) bytes[i] = binaryString.charCodeAt(i);
            return bytes;
        } catch (e) {
            console.error("[Base64] Decode Error. String length:", base64.length, "Error:", e);
            return new Uint8Array(0);
        }
    };

    let _cachedKey = null;
    async function getDecryptionKey() {
        if (_cachedKey) return _cachedKey;
        const base64Key = window.SECURE_PAYLOAD.payloadKey;
        const keyBytes = urlSafeBase64ToUint8Array(base64Key);
        _cachedKey = await window.crypto.subtle.importKey(
            "raw", keyBytes, { name: "AES-GCM" }, false, ["decrypt"]
        );
        return _cachedKey;
    }

    async function decryptBuffer(buffer) {
        try {
            const bytes = new Uint8Array(buffer);
            const iv = bytes.slice(0, 12);
            const cipherTextWithTag = bytes.slice(12);
            const cryptoKey = await getDecryptionKey();
            return await window.crypto.subtle.decrypt(
                { name: "AES-GCM", iv: iv }, cryptoKey, cipherTextWithTag
            );
        } catch (e) {
            console.error("[Decrypt] Error:", e);
            return null;
        }
    }

    async function decryptSubtitle(buffer, url) {
        const result = await decryptBuffer(buffer);
        return result;
    }

    var subtitleStyles = {
        color: '#ffffff',
        fontSize: '54px',
        opacity: 1,
        fontFamily: 'Arial',
        edge: 'outline',
        bg: '#000000',
        bgOpacity: 0
    };

    function updateSubtitleStyle() {
        var subEl = document.querySelector('.art-subtitle');
        if (!subEl) return;

        var shadow = 'none';
        if (subtitleStyles.edge === 'shadow') {
            shadow = '2px 2px 4px rgba(0,0,0,0.8)';
        } else if (subtitleStyles.edge === 'outline') {
            const color = '#000000';
            const isMobile = window.innerWidth <= 1024;
            const w = isMobile ? 0.8 : 1.6;
            shadow = `
                ${w}px ${w}px 0 ${color}, -${w}px -${w}px 0 ${color}, 
                ${w}px -${w}px 0 ${color}, -${w}px ${w}px 0 ${color},
                ${w}px 0 0 ${color}, -${w}px 0 0 ${color}, 
                0 ${w}px 0 ${color}, 0 -${w}px 0 ${color},
                ${w * 0.7}px ${w * 1.3}px 0 ${color}, -${w * 0.7}px -${w * 1.3}px 0 ${color},
                ${w * 1.3}px -${w * 0.7}px 0 ${color}, -${w * 1.3}px ${w * 0.7}px 0 ${color},
                ${w * 0.7}px -${w * 1.3}px 0 ${color}, -${w * 0.7}px ${w * 1.3}px 0 ${color},
                ${w * 1.3}px ${w * 0.7}px 0 ${color}, -${w * 1.3}px -${w * 0.7}px 0 ${color}
            `.replace(/\s+/g, ' ');
        }

        subEl.style.setProperty('--sub-color', utils.hexToRgba(subtitleStyles.color, subtitleStyles.opacity), 'important');
        subEl.style.setProperty('--sub-size', subtitleStyles.fontSize, 'important');
        subEl.style.setProperty('--sub-font', subtitleStyles.fontFamily, 'important');
        subEl.style.setProperty('--sub-shadow', shadow, 'important');
        subEl.style.setProperty('--sub-bg', utils.hexToRgba(subtitleStyles.bg, subtitleStyles.bgOpacity), 'important');
        subEl.style.webkitTextStroke = '0px';
    }

    const BACK_CHEVRON = '<svg width="16" height="16" viewBox="0 0 24 24" style="margin-right: 8px; vertical-align: middle; opacity: 0.8;"><path fill="currentColor" d="M11.67 3.87L9.9 2.1L0 12l9.9 9.9l1.77-1.77L3.54 12z"/></svg>';
    const wrapItem = (text) => `<div style="display:flex;justify-content:space-between;align-items:center;width:100%;"><span>${text}</span></div>`;
    const wrapColorItem = (text, color) => `<div style="display:flex;align-items:center;gap:10px;width:100%;"><span style="width:10px;height:10px;border-radius:50%;background:${color};border:1px solid rgba(255,255,255,0.2);flex-shrink:0;"></span><span>${text}</span></div>`;

    var subtitleSetting = {
        width: 250,
        html: 'CĂ i Ä‘áº·t sub',
        icon: '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24"><path fill="currentColor" d="M12 15.5A3.5 3.5 0 0 1 8.5 12A3.5 3.5 0 0 1 12 8.5a3.5 3.5 0 0 1 3.5 3.5a3.5 3.5 0 0 1-3.5 3.5m7 2l-1.43-1.39c.56-.96.93-2.04.93-3.21s-.37-2.25-.93-3.21l1.43-1.39l-2.08-3.6l-1.93.81c-.81-.69-1.74-1.22-2.76-1.55L12 2l-4.16 0l-.25 2.05c-1.02.33-1.95.86-2.76 1.55l-1.93-.81-2.08 3.6l1.43 1.39c-.56.96-.93 2.04-.93 3.21s.37 2.25.93 3.21L1.5 16.4l2.08 3.6l1.93-.81c.81.69 1.74 1.22 2.76 1.55L12 22l4.16 0l.25-2.05c1.02-.33 1.95-.86 2.76-1.55l1.93.81L19 17.5z"/></svg>',
        selector: [
            {
                html: 'MĂ u chá»¯',
                tooltip: 'Tráº¯ng',
                selector: [
                    { html: wrapColorItem('Tráº¯ng', '#ffffff'), label: 'Tráº¯ng', value: '#ffffff', default: true },
                    { html: wrapColorItem('VĂ ng', '#ffff00'), label: 'VĂ ng', value: '#ffff00' },
                    { html: wrapColorItem('Xanh lĂ¡', '#00ff00'), label: 'Xanh lĂ¡', value: '#00ff00' },
                    { html: wrapColorItem('Xanh dÆ°Æ¡ng', '#00ffff'), label: 'Xanh dÆ°Æ¡ng', value: '#00ffff' },
                    { html: wrapColorItem('Há»“ng', '#ff00ff'), label: 'Há»“ng', value: '#ff00ff' },
                    { html: wrapColorItem('Äá»', '#ff0000'), label: 'Äá»', value: '#ff0000' },
                    { html: wrapColorItem('Cam', '#ffa500'), label: 'Cam', value: '#ffa500' },
                    { html: wrapColorItem('Xanh Ä‘áº­m', '#0000ff'), label: 'Xanh Ä‘áº­m', value: '#0000ff' },
                    { html: wrapColorItem('Äen', '#000000'), label: 'Äen', value: '#000000' }
                ],
                onSelect: function (item) { subtitleStyles.color = item.value; updateSubtitleStyle(); return item.label; }
            },
            {
                html: 'Cá»¡ chá»¯',
                tooltip: '54px',
                selector: [
                    { html: wrapItem('18px'), value: '18px' },
                    { html: wrapItem('24px'), value: '24px' },
                    { html: wrapItem('32px'), value: '32px' },
                    { html: wrapItem('42px'), value: '42px' },
                    { html: wrapItem('54px'), value: '54px', default: true },
                    { html: wrapItem('62px'), value: '62px' },
                    { html: wrapItem('72px'), value: '72px' },
                    { html: wrapItem('84px'), value: '84px' }
                ],
                onSelect: function (item) { subtitleStyles.fontSize = item.value; updateSubtitleStyle(); return item.value; }
            },
            {
                html: 'Äá»™ trong',
                tooltip: '100%',
                selector: [
                    { html: wrapItem('100%'), value: 1, default: true },
                    { html: wrapItem('75%'), value: 0.75 },
                    { html: wrapItem('50%'), value: 0.5 },
                    { html: wrapItem('25%'), value: 0.25 }
                ],
                onSelect: function (item) { subtitleStyles.opacity = item.value; updateSubtitleStyle(); return item.html.match(/>([^<]+)</)[1]; }
            },
            {
                html: 'Viá»n chá»¯',
                tooltip: 'Viá»n chá»¯',
                selector: [
                    { html: wrapItem('KhĂ´ng viá»n'), label: 'KhĂ´ng viá»n', value: 'none' },
                    { html: wrapItem('Viá»n chá»¯'), label: 'Viá»n chá»¯', value: 'outline', default: true },
                    { html: wrapItem('BĂ³ng Ä‘á»•'), label: 'BĂ³ng Ä‘á»•', value: 'shadow' }
                ],
                onSelect: function (item) { subtitleStyles.edge = item.value; updateSubtitleStyle(); return item.label; }
            },
            {
                html: 'MĂ u ná»n',
                tooltip: 'Táº¯t',
                selector: [
                    { html: wrapColorItem('KhĂ´ng ná»n', 'transparent'), label: 'KhĂ´ng ná»n', value: 'transparent', default: true },
                    { html: wrapColorItem('Äen', '#000000'), label: 'Äen', value: '#000000' },
                    { html: wrapColorItem('Tráº¯ng', '#ffffff'), label: 'Tráº¯ng', value: '#ffffff' },
                    { html: wrapColorItem('XĂ¡m', '#808080'), label: 'XĂ¡m', value: '#808080' },
                    { html: wrapColorItem('Xanh biá»ƒn', '#1e90ff'), label: 'Xanh biá»ƒn', value: '#1e90ff' }
                ],
                onSelect: function (item) { subtitleStyles.bg = item.value; updateSubtitleStyle(); return item.label; }
            },
            {
                html: 'Äá»™ trong ná»n',
                tooltip: '0%',
                selector: [
                    { html: wrapItem('0%'), value: 0, default: true },
                    { html: wrapItem('25%'), value: 0.25 },
                    { html: wrapItem('50%'), value: 0.5 },
                    { html: wrapItem('75%'), value: 0.75 },
                    { html: wrapItem('100%'), value: 1 }
                ],
                onSelect: function (item) { subtitleStyles.bgOpacity = item.value; updateSubtitleStyle(); return item.html.match(/>([^<]+)</)[1]; }
            },
            {
                html: 'Font chá»¯',
                tooltip: 'Arial',
                selector: [
                    { html: 'Arial', value: 'Arial', default: true },
                    { html: 'Roboto', value: '"Roboto", sans-serif' },
                    { html: 'Tahoma', value: 'Tahoma, sans-serif' },
                    { html: 'Verdana', value: 'Verdana, sans-serif' },
                    { html: 'Times New Roman', value: '"Times New Roman", serif' },
                    { html: 'Georgia', value: 'Georgia, serif' },
                    { html: 'Courier New', value: '"Courier New", monospace' }
                ],
                onSelect: function (item) { subtitleStyles.fontFamily = item.value; updateSubtitleStyle(); return item.html; }
            }
        ]
    };

    var subtitleSelector = [
        {
            html: 'Hiá»ƒn thá»‹',
            tooltip: 'Báº­t',
            switch: true,
            onSwitch: function (item) {
                item.tooltip = item.switch ? 'Táº¯t' : 'Báº­t';
                art.subtitle.show = !item.switch;
                return !item.switch;
            },
        },
        ...subtitles.map(s => ({
            default: s.default,
            html: s.html,
            url: s.url
        }))
    ];

    var defaultSubtitle = subtitles.find(s => s.default) || subtitles[0];
    var subtitleUrl = defaultSubtitle ? defaultSubtitle.url : '';

    async function fetchSecureData(url) {
        if (!url || url === 'undefined' || url.includes('null')) return null;
        try {
            const response = await fetch(url, { priority: 'low' }); 
            if (!response.ok) {
                return null;
            }
            const buffer = await response.arrayBuffer();
            const decryptedBuffer = await decryptSubtitle(buffer, url);
            if (!decryptedBuffer) return null;

            let c = new TextDecoder('utf-8').decode(decryptedBuffer);
            
            const decoder = document.createElement('div');
            c = c.replace(/&[a-z0-9#]+;/gi, (match) => {
                decoder.innerHTML = match;
                return decoder.textContent;
            });

            c = c.replace(/<[^>]+>|\{[^}]+\}/g, ''); // Clean tags

            const isVtt = c.includes('WEBVTT');
            if (!isVtt) {
                c = "WEBVTT\n\n" + c.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
            }

            const blobUrl = URL.createObjectURL(new Blob([c], { type: 'text/vtt' }));
            return { url: blobUrl, type: 'vtt' };
        } catch (e) {
            console.error("[Subtitle] Fetch Error:", e);
            return null;
        }
    }

    var logoStyle = {};
    switch (logoPos) {
        case 'top_left': logoStyle = { top: '20px', left: '20px' }; break;
        case 'top_right': logoStyle = { top: '20px', right: '20px' }; break;
        case 'bottom_left': logoStyle = { bottom: '40px', left: '20px' }; break;
        case 'bottom_right': logoStyle = { bottom: '40px', right: '20px' }; break;
        case 'center': logoStyle = { top: '50%', left: '50%', transform: 'translate(-50%, -50%)' }; break;
        default: logoStyle = { top: '20px', left: '20px' };
    }

    function playM3U8(video, url, art) {
        if (Hls.isSupported()) {
            if (art.hls) art.hls.destroy();

            const TiktokLoader = utils.createHlsLoader(Hls);

            const hls = new Hls({
                fLoader: TiktokLoader,
                enableWorker: true,
                progressive: false, 
                lowLatencyMode: false,
                maxBufferLength: 600,
                maxMaxBufferLength: 600,
                maxBufferSize: 300 * 1024 * 1024,
                autoStartLoad: true,
                startFragPrefetch: false,
                fragLoadingMaxRetry: 10,
                manifestLoadingMaxRetry: 5,
                testBandwidth: false,
                maxBufferHole: 2,
                nudgeOffset: 0.1,
                nudgeMaxRetries: 30,
                backBufferLength: Infinity,
                xhrSetup: function(xhr, url) {
                    xhr.withCredentials = false;
                }
            });

            hls.loadSource(url);
            hls.attachMedia(video);

            let seekDebounce = null;
            video.addEventListener('seeked', () => {
                clearTimeout(seekDebounce);
                seekDebounce = setTimeout(() => {
                    hls.startLoad();
                }, 200);
            });

            art.hls = hls;
            art.on('destroy', () => hls.destroy());
        } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
            video.src = url;
        }
    }

    var art = new Artplayer({
        container: ".artplayer-app",
        type: "m3u8",
        fullscreen: true,
        fullscreenWeb: true,
        playbackRate: false,
        aspectRatio: false,
        setting: true,
        pip: true,
        autoSize: false,
        autoPlayback: false, 
        autoPreload: true,
        playsInline: true,
        volume: 1,
        muted: false, 
        theme: '#a2b2ff',
        videoAttributes: {
            crossOrigin: 'anonymous',
            style: 'object-fit: contain',
            preload: 'auto',
            playsinline: 'true'
        },
        subtitle: {
            url: subtitleUrl,
            type: subtitleUrl.split('.').pop() || 'vtt',
            style: {
                color: '#fff',
                fontSize: '24px',
            },
            encoding: 'utf-8',
            escape: true, 
        },
        settings: [
            { html: '<span class="art-setting-header">CĂ i Ä‘áº·t</span>' },
            {
                html: 'Tá»‘c Ä‘á»™ phĂ¡t',
                tooltip: 'BĂ¬nh thÆ°á»ng',
                selector: [
                    { html: '0.5x', value: 0.5 },
                    { html: '0.75x', value: 0.75 },
                    { html: 'BĂ¬nh thÆ°á»ng', value: 1, default: true },
                    { html: '1.25x', value: 1.25 },
                    { html: '1.5x', value: 1.5 },
                    { html: '2.0x', value: 2 },
                    { html: '2.5x', value: 2.5 },
                    { html: '3.0x', value: 3 },
                ],
                onSelect: function (item) {
                    art.playbackRate = item.value;
                    return item.html;
                },
            },
            {
                html: 'Tá»· lá»‡ khung hĂ¬nh',
                tooltip: 'Máº·c Ä‘á»‹nh',
                selector: [
                    { html: 'Máº·c Ä‘á»‹nh', value: 'default', default: true },
                    { html: '4:3', value: '4:3' },
                    { html: '16:9', value: '16:9' },
                ],
                onSelect: function (item) {
                    art.aspectRatio = item.value;
                    return item.html;
                },
            },
            ...(subtitles.length > 0 ? [
                {
                    html: 'Phá»¥ Ä‘á»',
                    tooltip: defaultSubtitle ? defaultSubtitle.html : 'Táº¯t',
                    icon: '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24"><path fill="currentColor" d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2m-1 12H5V8h14v8M7 10h2v2H7v-2m0 3h6v2H7v-2m8-3h2v2h-2v-2m-2 3h4v2h-4v-2Z"/></svg>',
                    selector: subtitleSelector,
                    onSelect: function (item) {
                        if (item.html === 'Hiá»ƒn thá»‹') return 'Hiá»ƒn thá»‹';
                        art.subtitle.switch(item.url, { name: item.html });
                        art.notice.show = ""; // Táº¯t thĂ´ng bĂ¡o switch
                        return item.html;
                    },
                },
                subtitleSetting
            ] : [])
        ],
        icons: {
            loading: PLAYER_ASSETS.icons.loading,
            state: PLAYER_ASSETS.icons.state,
            indicator: PLAYER_ASSETS.icons.indicator,
        },
        layers: [
            ...(useLogo ? [{
                name: 'logo-layer',
                html: `<img id="playerLogo" class="player-logo" src="${logoUrl}" style="opacity:1; filter:drop-shadow(0 2px 4px rgba(0,0,0,0.5)); ${logoFade ? 'transition:opacity 1s ease;' : ''}">`,
                style: {
                    ...logoStyle,
                    position: 'absolute',
                    zIndex: 999,
                },
            }] : []),
            // {
            //     name: 'rewind-layer',
            //     html: ICON_REWIND,
            //     style: {
            //         position: 'absolute', top: '50%', left: '25%',
            //         transform: 'translate(-50%, -50%)',
            //         cursor: 'pointer', zIndex: 100, display: 'none'
            //     },
            //     click: function () {
            //         art.seek = Math.max(0, art.currentTime - 10);
            //     },
            // },
            // {
            //     name: 'forward-layer',  
            //     html: ICON_FORWARD,
            //     style: {
            //         position: 'absolute', top: '50%', right: '25%',
            //         transform: 'translate(50%, -50%)',
            //         cursor: 'pointer', zIndex: 100, display: 'none'
            //     },
            //     click: function () {
            //         art.seek = Math.min(art.duration, art.currentTime + 10);
            //     },
            // }
        ],
        controls: [
            {
                position: 'left',
                index: 10,
                html: `
                    <button aria-label="Play/Pause" class="art-icon art-icon-playpause custom-play-pause">
                        <svg class="pause" fill="none" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                            <path d="m10 16c.55 0 1-.45 1-1v-6c0-.55-.45-1-1-1s-1 .45-1 1v6c0 .55.45 1 1 1zm2-14c-5.52 0-10 4.48-10 10s4.48 10 10 10 10-4.48 10-10-4.48-10-10-10zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm2-4c.55 0 1-.45 1-1v-6c0-.55-.45-1-1-1s-1 .45-1 1v6c0 .55.45 1 1 1z" fill="currentColor"></path>
                        </svg>
                        <svg class="play hidden" fill="none" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                            <path d="m10.8 15.9 4.67-3.5c.27-.2.27-.6 0-.8l-4.67-3.5c-.33-.25-.8-.01-.8.4v7c0 .41.47.65.8.4zm1.2-13.9c-5.52 0-10 4.48-10 10s4.48 10 10 10 10-4.48 10-10-4.48-10-10-10zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z" fill="currentColor"></path>
                        </svg>
                    </button>
                `,
                mounted: function ($control) {
                    const art = this;
                    const playBtn = $control.querySelector('.play');
                    const pauseBtn = $control.querySelector('.pause');
                    const updateIcons = () => {
                        if (art.video.paused) {
                            pauseBtn.classList.add('hidden');
                            playBtn.classList.remove('hidden');
                        } else {
                            playBtn.classList.add('hidden');
                            pauseBtn.classList.remove('hidden');
                        }
                    };
                    $control.addEventListener('click', () => art.toggle());
                    art.on('video:play', updateIcons);
                    art.on('video:playing', updateIcons);
                    art.on('video:pause', updateIcons);
                    updateIcons();
                }
            },
            {
                position: 'left',
                index: 11,
                html: '<svg width="22" height="22" viewBox="0 0 24 24" style="opacity: 0.9;"><g fill="none"><path d="m12.594 23.258l-.012.002l-.071.035l-.02.004l-.014-.004l-.071-.036q-.016-.004-.024.006l-.004.01l-.017.428l.005.02l.01.013l.104.074l.015.004l.012-.004l.104-.074l.012-.016l.004-.017l-.017-.427q-.004-.016-.016-.018m.264-.113l-.014.002l-.184.093l-.01.01l-.003.011l.018.43l.005.012l.008.008l.201.092q.019.005.029-.008l.004-.014l-.034-.614q-.005-.019-.02-.022m-.715.002a.02.02 0 0 0-.027.006l-.006.014l-.034.614q.001.018.017.024l.015-.002l.201-.093l.01-.008l.003-.011l.018-.43l-.003-.012l-.01-.01z"/><path fill="currentColor" d="M5.46 1a1 1 0 0 1 .992.694l.028.11l.327 1.627a9.97 9.97 0 0 1 7.394-1.211c5.388 1.214 8.771 6.566 7.557 11.954c-1.214 5.387-6.566 8.77-11.954 7.557c-4.644-1.047-7.797-5.166-7.803-9.733a1 1 0 1 1 2-.003a8 8 0 1 0 1.772-5.042a1 1 0 0 1-1.779-.624l.007-.12l.506-4.325A1 1 0 0 1 5.459 1m4.012 6.618A1 1 0 0 1 10 8.5v7a1 1 0 0 1-2 0v-5.134a1 1 0 0 1-1.054-1.698l1.5-1a1 1 0 0 1 1.026-.05M14 7.5a3 3 0 0 1 2.995 2.824L17 10.5v3a3 3 0 0 1-5.995.176L11 13.5v-3a3 3 0 0 1 3-3m0 2a1 1 0 0 0-.993.884L13 10.5v3a1 1 0 0 0 1.993.117L15 13.5v-3a1 1 0 0 0-1-1"/></g></svg>',
                tooltip: 'LĂ¹i 10s',
                mounted: function ($control) {
                    const art = this;
                    $control.addEventListener('click', () => {
                        art.seek = Math.max(0, art.currentTime - 10);
                    });
                }
            },
            {
                position: 'left',
                index: 12,
                html: '<svg width="22" height="22" viewBox="0 0 24 24" style="opacity: 0.9;"><g fill="none"><path d="m12.594 23.258l-.012.002l-.071.035l-.02.004l-.014-.004l-.071-.036q-.016-.004-.024.006l-.004.01l-.017.428l.005.02l.01.013l.104.074l.015.004l.012-.004l.104-.074l.012-.016l.004-.017l-.017-.427q-.004-.016-.016-.018m.264-.113l-.014.002l-.184.093l-.01.01l-.003.011l.018.43l.005.012l.008.008l.201.092q.019.005.029-.008l.004-.014l-.034-.614q-.005-.019-.02-.022m-.715.002a.02.02 0 0 0-.027.006l-.006.014l-.034.614q.001.018.017.024l.015-.002l.201-.093l.01-.008l.003-.011l.018-.43l-.003-.012l-.01-.01z"/><path fill="currentColor" d="M18.541 1a1 1 0 0 1 .952.884L20 6.209a1 1 0 0 1-1.771.745A8 8 0 1 0 20 11.996a1 1 0 1 1 2 .002c-.007 4.567-3.16 8.686-7.804 9.733c-5.388 1.214-10.74-2.17-11.954-7.557S4.412 3.434 9.8 2.22a9.97 9.97 0 0 1 7.394 1.211l.327-1.628a1 1 0 0 1 1.021-.802m-9.07 6.618A1 1 0 0 1 10 8.5v7a1 1 0 0 1-2 0v-5.134a1 1 0 0 1-1.054-1.698l1.5-1a1 1 0 0 1 1.026-.05M14 7.5a3 3 0 0 1 2.995 2.824L17 10.5v3a3 3 0 0 1-5.995.176L11 13.5v-3a3 3 0 0 1 3-3m0 2a1 1 0 0 0-.993.884L13 10.5v3a1 1 0 0 0 1.993.117L15 13.5v-3a1 1 0 0 0-1-1"/></g></svg>',
                tooltip: 'Tiáº¿n 10s',
                mounted: function ($control) {
                    const art = this;
                    $control.addEventListener('click', () => {
                        art.seek = Math.min(art.duration, art.currentTime + 10);
                    });
                }
            }
        ],
        subtitle: {
            url: (subtitles.find(s => s.default) || subtitles[0])?.url || '',
            type: (subtitles.find(s => s.default) || subtitles[0])?.type || 'srt',
            encoding: 'utf-8',
            style: subtitleStyles || { color: '#ffffff', fontSize: '100px', fontWeight: '600' }
        },
        thumbnails: {
            url: vttUrl && !vttUrl.includes('/api/v/secure-vtt/') ? vttUrl : '',
            number: 100,
            column: 10,
        },
        customType: {
            m3u8: playM3U8
        }
    });

    art.on('ready', async () => {
        const overlay = document.getElementById('player-loader-overlay');
        const app = document.querySelector('.artplayer-app');
        if (overlay) overlay.style.opacity = '0';
        if (app) app.classList.add('ready');
        setTimeout(() => { if (overlay) overlay.style.display = 'none'; }, 800);
        setTimeout(updateSubtitleStyle, 200);

        art.on('video:play', () => setTimeout(updateSubtitleStyle, 100));
        art.on('subtitle:switch', () => setTimeout(updateSubtitleStyle, 100));
        window.addEventListener('resize', updateSubtitleStyle);

        // Náº¡p Metadata (Sub/VTT) ngay sau khi ready vá»›i priority tháº¥p
        const loadMetadata = async () => {
            if (vttUrl && vttUrl !== "undefined" && (vttUrl.includes('/api/v/t/') || vttUrl.includes('/api/v/secure-vtt/'))) {
                fetchSecureData(vttUrl).then(secureVttData => {
                    if (secureVttData && secureVttData.url) {
                        art.plugins.thumbnails && art.plugins.thumbnails.update({ url: secureVttData.url });
                        fetch(secureVttData.url).then(res => res.text()).then(processVtt);
                    }
                }).catch(() => {});
            }

            try {
                if (subtitles && subtitles.length > 0) {
                    await Promise.all(subtitles.map(async s => {
                        if (s.url && (s.url.includes('/api/v/s/') || s.url.includes('/api/v/secure-sub/')) && !s.url.startsWith('blob:')) {
                            const res = await fetchSecureData(s.url);
                            if (res && res.url) {
                                s.url = res.url;
                                s.type = res.type;
                            }
                        }
                    }));
                    const currentSettings = art.setting.option || [];
                    const subMenu = currentSettings.find(item => item.html === 'Phá»¥ Ä‘á»');
                    if (subMenu && subMenu.selector) {
                        subMenu.selector.forEach(opt => {
                            const match = subtitles.find(s => s.html === opt.html);
                            if (match) opt.url = match.url;
                        });
                    }
                    
                    // Ă‰p Artplayer náº¡p láº¡i sub báº±ng Blob URL Ä‘Ă£ giáº£i mĂ£
                    const activeSub = subtitles.find(s => s.default) || subtitles[0];
                    if (activeSub && activeSub.url.startsWith('blob:')) {
                        art.subtitle.switch(activeSub.url, { name: activeSub.html });
                    }
                }
            } catch (e) {
                console.error("[Subtitle] loadMetadata error:", e);
            }
        };
        loadMetadata();
    });

    art.on('video:canplay', () => {
        const overlay = document.getElementById('player-loader-overlay');
        const app = document.querySelector('.artplayer-app');
        if (overlay) {
            overlay.style.opacity = '0';
            setTimeout(() => { overlay.style.display = 'none'; }, 300);
        }
        if (app) app.classList.add('ready');
    });

    function processVtt(text) {
        if (!text) return;
        const progress = document.querySelector('.art-control-progress');
        if (!progress) return;
        const el = document.createElement('div');
        el.className = 'art-thumb-preview';
        el.innerHTML = '<div class="img"></div>';
        progress.appendChild(el);
        const imgEl = el.querySelector('.img');
        let vttData = [];
        text.split(/\r?\n\r?\n/).forEach(block => {
            const lines = block.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
            const tLine = lines.find(l => l.includes('-->'));
            const iLine = lines.find(l => l.includes('#xywh='));
            if (tLine && iLine) {
                const [s, e] = tLine.split(' --> ').map(t => {
                    const p = t.split(':');
                    if (p.length === 3) return +p[0] * 3600 + +p[1] * 60 + parseFloat(p[2]);
                    if (p.length === 2) return +p[0] * 60 + parseFloat(p[1]);
                    return 0;
                });
                const [img, coords] = iLine.split('#xywh=');
                const [x, y, w, h] = coords.split(',').map(Number);
                vttData.push({ start: s, end: e, img, x, y, w, h });
            }
        });
        art.on('setBar', (type, pct) => {
            if (type !== 'hover' || !vttData.length || !art.duration) return;
            const time = pct * art.duration;
            const entry = vttData.find(d => time >= d.start && time < d.end);
            if (entry) {
                el.classList.add('show');
                const left = Math.min(Math.max(0, pct * progress.clientWidth - 89), progress.clientWidth - 182);
                el.style.left = left + 'px';
                imgEl.style.backgroundImage = `url('${entry.img}')`;
                imgEl.style.backgroundSize = '1246px 700px';
                imgEl.style.backgroundPosition = `-${entry.x}px -${entry.y}px`;
            } else { el.classList.remove('show'); }
        });
        progress.addEventListener('mouseleave', () => el.classList.remove('show'));
    }

    if (useLogo && logoDuration > 0) {
        art.on('ready', function () {
            setTimeout(function () {
                var logoEl = document.getElementById('playerLogo');
                if (!logoEl) return;
                if (logoFade) {
                    logoEl.style.opacity = '0';
                    setTimeout(function () {
                        var layer = logoEl.closest('[class*="art-layer"]') || logoEl.parentElement;
                        if (layer) layer.style.display = 'none';
                    }, 1000);
                } else {
                    var layer = logoEl.closest('[class*="art-layer"]') || logoEl.parentElement;
                    if (layer) layer.style.display = 'none';
                }
            }, logoDuration * 1000);
        });
    }

    if (enableAds && adOverlayAds && adOverlayAds.length > 0) {
        var adContainer = document.getElementById('ad-container');

        async function parseVastUrl(vastUrl) {
            try {
                const resp = await fetch(vastUrl);
                if (!resp.ok) return null;
                const xmlText = await resp.text();
                const parser = new DOMParser();
                const doc = parser.parseFromString(xmlText, 'application/xml');
                // Try to find MediaFile (video URL) in VAST XML
                const mediaFiles = doc.querySelectorAll('MediaFile');
                let bestUrl = null;
                for (const mf of mediaFiles) {
                    const url = (mf.textContent || '').trim();
                    if (url) { bestUrl = url; break; }
                }
                // Fallback: try VASTAdTagURI (wrapper VAST)
                if (!bestUrl) {
                    const wrapper = doc.querySelector('VASTAdTagURI');
                    if (wrapper) {
                        const wrapperUrl = (wrapper.textContent || '').trim();
                        if (wrapperUrl) return await parseVastUrl(wrapperUrl);
                    }
                }
                return bestUrl;
            } catch (e) {
                console.error('[VAST] Parse error:', e);
                return null;
            }
        }

        async function showAdOverlay(adItem, onDone) {
            // Resolve video URL (direct or from VAST)
            var adUrl = adItem.url;
            if (adItem.vast_url) {
                try {
                    adUrl = await parseVastUrl(adItem.vast_url);
                    if (!adUrl) { console.warn('[VAST] No video URL found, skipping ad'); onDone(); return; }
                } catch (e) { console.error('[VAST] Error:', e); onDone(); return; }
            }
            if (!adUrl) { onDone(); return; }

            art.pause();
            adContainer.style.display = 'block';
            adContainer.innerHTML = '';

            var adVideoBox = document.createElement('div');
            adVideoBox.style.cssText = 'width:100%;height:100%;';
            adContainer.appendChild(adVideoBox);

            var timeLeft = adItem.skip_time || 5;
            var skipBtn = document.createElement('button');
            skipBtn.className = 'ad-skip-btn';
            skipBtn.innerHTML = 'Bá» qua sau <span id="adSkipCount">' + timeLeft + '</span> giĂ¢y';
            adContainer.appendChild(skipBtn);

            // Countdown starts IMMEDIATELY - independent of video loading
            var adClosed = false;
            var adArt = null;

            function closeAd() {
                if (adClosed) return;
                adClosed = true;
                clearInterval(countdownTimer);
                try { if (adArt) adArt.destroy(); } catch (e) { }
                adContainer.style.display = 'none';
                adContainer.innerHTML = '';
                onDone();
            }

            var countdownTimer = setInterval(function () {
                timeLeft--;
                var el = document.getElementById('adSkipCount');
                if (timeLeft <= 0) {
                    clearInterval(countdownTimer);
                    skipBtn.innerHTML = 'Bá» qua';
                    skipBtn.style.cursor = 'pointer';
                    skipBtn.style.opacity = '1';
                    skipBtn.onclick = closeAd;
                } else if (el) { el.innerText = timeLeft; }
            }, 1000);

            adArt = new Artplayer({
                container: adVideoBox,
                url: adUrl,
                type: adUrl.includes('.m3u8') ? 'm3u8' : undefined,
                autoplay: true,
                muted: false,
                volume: 1,
                setting: false,
                pip: false,
                playbackRate: false,
                aspectRatio: false,
                fullscreen: true,
                hotkey: false,
                theme: '#10b981',
                icons: {
                    state: PLAYER_ASSETS.icons.state,
                },
                videoAttributes: { style: 'object-fit: contain' },
                customType: { m3u8: playM3U8 },
                controls: [
                    {
                        position: 'left',
                        index: 10,
                        html: `
                            <button aria-label="Play/Pause" class="art-icon art-icon-playpause custom-play-pause">
                                <svg class="pause" fill="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                    <path d="m10 16c.55 0 1-.45 1-1v-6c0-.55-.45-1-1-1s-1 .45-1 1v6c0 .55.45 1 1 1zm2-14c-5.52 0-10 4.48-10 10s4.48 10 10 10 10-4.48 10-10-4.48-10-10-10zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm2-4c.55 0 1-.45 1-1v-6c0-.55-.45-1-1-1s-1 .45-1 1v6c0 .55.45 1 1 1z"></path>
                                </svg>
                                <svg class="play" fill="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style="display:none;">
                                    <path d="m10.8 15.9 4.67-3.5c.27-.2.27-.6 0-.8l-4.67-3.5c-.33-.25-.8-.01-.8.4v7c0 .41.47.65.8.4zm1.2-13.9c-5.52 0-10 4.48-10 10s4.48 10 10 10 10-4.48 10-10-4.48-10-10-10zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z"></path>
                                </svg>
                            </button>
                        `,
                        mounted: function ($control) {
                            const art = this;
                            const playBtn = $control.querySelector('.play');
                            const pauseBtn = $control.querySelector('.pause');
                            const updateIcons = () => {
                                if (art.video.paused) {
                                    pauseBtn.style.display = 'none';
                                    playBtn.style.display = 'block';
                                } else {
                                    playBtn.style.display = 'none';
                                    pauseBtn.style.display = 'block';
                                }
                            };
                            $control.addEventListener('click', () => art.toggle());
                            art.on('video:play', updateIcons);
                            art.on('video:playing', updateIcons);
                            art.on('video:pause', updateIcons);
                            updateIcons();
                        }
                    },
                    {
                        position: 'left',
                        index: 30,
                        html: '<span id="ad-custom-time" style="font-size:12px;margin-left:10px;white-space:nowrap;color:rgba(255,255,255,0.9);font-family:sans-serif;">Äang táº£i quáº£ng cĂ¡o...</span>',
                    }
                ],
                mounted: function (art) {
                }
            });

            adArt.on('video:timeupdate', () => {
                var remain = Math.max(0, Math.floor(adArt.duration - adArt.currentTime));
                var infoEl = document.getElementById('ad-custom-time');
                if (infoEl) {
                    infoEl.innerHTML = 'Quáº£ng cĂ¡o sáº½ káº¿t thĂºc sau <b>' + remain + '</b> giĂ¢y';
                }
            });

            adArt.on('video:ended', closeAd);
            adArt.on('video:error', () => {
                console.error('Ad play error');
                closeAd();
            });

            adArt.on('ready', () => {
                adArt.play().catch(() => {
                    adArt.muted = true;
                    adArt.play();
                    adArt.notice.show = 'Quáº£ng cĂ¡o Ä‘ang phĂ¡t (Muted)';
                });
            });
        }

        art.on('video:timeupdate', function () {
            var currentTime = art.video.currentTime;
            adOverlayAds.forEach(function (adItem, idx) {
                if (!adShownSet[idx] && currentTime >= adItem.sec) {
                    adShownSet[idx] = true;
                    showAdOverlay(adItem, function () { art.play(); });
                }
            });
        });
    }

    if (config.m3u8Url) {
        if (!window.SECURE_PAYLOAD) {
            art.url = config.m3u8Url;
        } else if (m3u8Promise) {
            m3u8Promise.then(url => {
                log("M3U8 assigned (" + (performance.now() - startTime).toFixed(2) + "ms)");
                art.url = url;
            }).catch(e => {
                art.notice.show = "Lá»—i báº£o máº­t!";
                log("M3U8 Promise failed: " + e.message);
            });
        }
    }

    art.on('ready', () => {
        art.play().catch(() => {
            log("Autoplay with sound blocked.");
        });
    });

    return art;
}
