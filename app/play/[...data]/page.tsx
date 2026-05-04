'use client';

import { Suspense } from 'react';
import Script from 'next/script';
import PlayerContent from './Player';

export default function PlayPage() {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        backgroundColor: '#000',
        overflow: 'hidden',
        position: 'fixed',
        inset: 0,
      }}
    >
      <link rel="stylesheet" href="/player.css" />

      <Script src="/hls.min.js" strategy="afterInteractive" />
      <Script src="/artplayer.js" strategy="afterInteractive" />

      <Suspense fallback={<div style={{ color: 'white' }}>Đang tải...</div>}>
        <PlayerContent />
      </Suspense>

      <style
        dangerouslySetInnerHTML={{
          __html: `
        #nprogress { display: none !important; visibility: hidden !important; }

        :root {
          --yellow: #ffdd95;
          --purple: #a2b2ff;
          --sub-scale: 1;
        }

        html, body {
          margin: 0;
          padding: 0;
          width: 100vw;
          height: 100vh;
          width: 100dvw;
          height: 100dvh;
          overflow: hidden;
          background: #000;
        }

        #player-loader-overlay {
          position: fixed;
          inset: 0;
          background: #000;
          display: flex;
          justify-content: center;
          align-items: center;
          z-index: 9999;
          transition: opacity 0.5s ease;
          will-change: opacity;
        }

        .ripple-loader { position: relative; width: 64px; height: 64px; }
        .ripple-loader div {
          position: absolute;
          border: 3px solid #ffffff;
          opacity: 1;
          border-radius: 50%;
          animation: ripple-anim 1s cubic-bezier(0, 0.2, 0.8, 1) infinite;
        }
        .ripple-loader div:nth-child(2) { animation-delay: -0.5s; }

        @keyframes ripple-anim {
          0% { top: 32px; left: 32px; width: 0; height: 0; opacity: 1; }
          100% { top: 12px; left: 12px; width: 40px; height: 40px; opacity: 0; }
        }

        .hover-yellow:hover svg { fill: var(--yellow) !important; color: var(--yellow) !important; }
        .hover-white:hover { color: #ffffff !important; opacity: 1 !important; fill: #ffffff !important; }
        .art-control-volume:hover .art-icon-volume svg { fill: #ffffff !important; color: #ffffff !important; }
        .art-control-setting:hover svg { fill: #ffffff !important; color: #ffffff !important; }
        .art-setting-item:hover { color: #ffffff !important; }

        .art-icon-loading {
          color: var(--purple) !important;
          width: 40px;
          height: 40px;
        }

        @media (min-width: 1024px) {
          .art-icon-loading {
            width: 80px;
            height: 80px;
          }
        }

        .art-video-player .art-video {
          object-fit: contain !important;
          width: 100% !important;
          height: 100% !important;
          max-width: 100% !important;
          max-height: 100% !important;
        }

        .player-center-icon {
          width: 70px;
          height: 70px;
          opacity: 0.8;
          filter: drop-shadow(0 0 10px rgba(0,0,0,0.5));
        }

        @media (max-width: 768px) {
          .art-control-backward,
          .art-control-forward {
            display: none !important;
          }
        }

        .art-contextmenus .art-contextmenu-playbackRate,
        .art-contextmenus .art-contextmenu-aspectRatio {
          display: none !important;
        }

        /* --- SUB CHÍNH --- */
        .art-video-player .art-subtitle {
          display: block !important;
          opacity: 1 !important;
          visibility: visible !important;
          z-index: 60 !important;
          font-family: Arial, "Helvetica Neue", Helvetica, sans-serif !important;
          font-size: calc(50px * var(--sub-scale)) !important;
          font-weight: 700 !important;
          color: #ffffff !important;
          text-shadow:
            -1.5px -1.5px 0 #000,
             1.5px -1.5px 0 #000,
            -1.5px  1.5px 0 #000,
             1.5px  1.5px 0 #000,
             0px 2px 5px rgba(0,0,0,0.8) !important;
          bottom: 5% !important;
          margin-bottom: 100px !important;
          line-height: 1.2 !important;
          transition: bottom 0.2s ease, margin-bottom 0.2s ease, font-size 0.2s ease;
          will-change: transform;
        }

        .art-video-player .art-layer-secondarySub {
          opacity: 1 !important;
          visibility: visible !important;
        }

        .artplayer-app.has-dual-sub .art-subtitle {
          margin-bottom: calc(40px + 40px * var(--sub-scale)) !important;
        }

        /* --- SUB SONG NGỮ --- */
        .art-subtitle-secondary {
          position: absolute;
          bottom: 5%;
          margin-bottom: 40px !important;
          left: 50%;
          transform: translateX(-50%);
          width: 90%;
          text-align: center;
          pointer-events: none;
          color: #ffdd95 !important;
          font-style: italic !important;
          font-size: calc(30px * var(--sub-scale)) !important;
          text-shadow: 1px 1px 0 #000, -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 0px 0px 4px rgba(0,0,0,0.8) !important;
          white-space: pre-wrap;
          z-index: 60 !important;
          display: none;
          transition: font-size 0.2s ease;
          font-family: Arial, "Helvetica Neue", Helvetica, sans-serif;
          line-height: 1.2 !important;
          will-change: contents;
        }

        /* --- RESPONSIVE MOBILE PORTRAIT --- */
        @media (max-width: 768px) and (orientation: portrait) {
          .art-video-player .art-subtitle {
            font-size: calc(14px * var(--sub-scale)) !important;
            margin-bottom: 270px !important;
            text-shadow:
              -1px -1px 0 #000,
               1px -1px 0 #000,
              -1px  1px 0 #000,
               1px  1px 0 #000,
               0px 1px 3px rgba(0,0,0,0.8) !important;
          }

          .art-subtitle-secondary {
            font-size: calc(12px * var(--sub-scale)) !important;
            margin-bottom: 250px !important;
          }

          .artplayer-app.has-dual-sub .art-subtitle {
            margin-bottom: calc(270px + 18px * var(--sub-scale)) !important;
          }
        }

        /* --- RESPONSIVE MOBILE LANDSCAPE --- */
        @media (max-width: 932px) and (orientation: landscape) {
          .art-video-player .art-subtitle {
            font-size: calc(18px * var(--sub-scale)) !important;
            margin-bottom: 30px !important;
            text-shadow:
              -1px -1px 0 #000,
               1px -1px 0 #000,
              -1px  1px 0 #000,
               1px  1px 0 #000,
               0px 1px 3px rgba(0,0,0,0.8) !important;
          }

          .art-subtitle-secondary {
            font-size: calc(14px * var(--sub-scale)) !important;
            margin-bottom: 30px !important;
          }

          .artplayer-app.has-dual-sub .art-subtitle {
            margin-bottom: calc(30px + 20px * var(--sub-scale)) !important;
          }
        }
      `,
        }}
      />
    </div>
  );
}