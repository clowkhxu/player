import { BTN_PLAY_PAUSE, BTN_BACKWARD, BTN_FORWARD } from './icons';

export const customControls = [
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
          if (pauseBtn) pauseBtn.style.display = 'none';
          if (playBtn) playBtn.style.display = 'block';
        } else {
          if (playBtn) playBtn.style.display = 'none';
          if (pauseBtn) pauseBtn.style.display = 'block';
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
];