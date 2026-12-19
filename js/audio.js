/**
 * AudioManager — Web Audio API beat analyzer + playlist controller
 * Includes a smooth organic pulse fallback if opened via file:// (CORS zero-data guard).
 */
(function () {
  class AudioManager {
    constructor(playlist) {
      this.playlist = (playlist && playlist.length)
        ? playlist
        : [{ title: 'Christmas Magic', src: './audio.mp3' }];
      this.trackIndex = 0;

      this.audio = new Audio();
      this.audio.crossOrigin = 'anonymous';
      this.audio.loop = true;
      this.audio.volume = 0.9;
      this.audio.src = this.playlist[0].src;

      this.ctx = null;
      this.analyser = null;
      this.source = null;
      this.dataArray = null;

      this.zeroFrames = 0;
      this.useSyntheticPulse = false;
      this.smoothBass = 0;
      this.smoothEnergy = 0;
      this.smoothBeat = 0;
      this.prevBass = 0;
      this.playing = false;
    }

    initAnalyser() {
      if (this.ctx) return;
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) {
          this.useSyntheticPulse = true;
          return;
        }
        this.ctx = new AudioCtx();
        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 256;
        this.analyser.smoothingTimeConstant = 0.8;

        this.source = this.ctx.createMediaElementSource(this.audio);
        this.source.connect(this.analyser);
        this.analyser.connect(this.ctx.destination);
        this.dataArray = new Uint8Array(this.analyser.frequencyBinCount);
      } catch (err) {
        console.warn('AudioContext init fallback:', err);
        this.useSyntheticPulse = true;
      }
    }

    async start() {
      this.initAnalyser();
      if (this.ctx && this.ctx.state === 'suspended') {
        try {
          await this.ctx.resume();
        } catch (_) {
          // ignore autoplay restrictions
        }
      }
      try {
        await this.audio.play();
        this.playing = true;
      } catch (err) {
        console.warn('Audio play blocked:', err);
        this.playing = false;
      }
      return this.playing;
    }

    async togglePlay() {
      if (!this.ctx) {
        return this.start();
      }
      if (this.ctx.state === 'suspended') {
        try { await this.ctx.resume(); } catch (_) {}
      }
      if (this.audio.paused) {
        try {
          await this.audio.play();
          this.playing = true;
        } catch (_) {
          this.playing = false;
        }
      } else {
        this.audio.pause();
        this.playing = false;
      }
      return this.playing;
    }

    async nextTrack() {
      if (this.playlist.length <= 1) return this.getCurrentTrack();
      this.trackIndex = (this.trackIndex + 1) % this.playlist.length;
      const wasPlaying = !this.audio.paused;
      this.audio.src = this.playlist[this.trackIndex].src;
      this.audio.load();
      if (wasPlaying) {
        try {
          await this.audio.play();
          this.playing = true;
        } catch (_) {
          this.playing = false;
        }
      }
      return this.getCurrentTrack();
    }

    isPlaying() {
      return !this.audio.paused;
    }

    getCurrentTrack() {
      return this.playlist[this.trackIndex];
    }

    update(time) {
      const active = !this.audio.paused && this.audio.currentTime > 0;
      if (!active) {
        this.smoothBass *= 0.9;
        this.smoothEnergy *= 0.9;
        this.smoothBeat *= 0.88;
        return {
          bass: this.smoothBass,
          energy: this.smoothEnergy,
          beat: this.smoothBeat
        };
      }

      let rawBass = 0;
      let rawEnergy = 0;

      if (this.analyser && this.dataArray && !this.useSyntheticPulse) {
        this.analyser.getByteFrequencyData(this.dataArray);
        let sumAll = 0;
        let sumBass = 0;
        const bassBins = 10;
        for (let i = 0; i < this.dataArray.length; i++) {
          const val = this.dataArray[i];
          sumAll += val;
          if (i < bassBins) sumBass += val;
        }
        if (sumAll === 0) {
          this.zeroFrames++;
          if (this.zeroFrames > 60) {
            this.useSyntheticPulse = true;
          }
        } else {
          this.zeroFrames = 0;
          rawBass = (sumBass / (bassBins * 255));
          rawEnergy = (sumAll / (this.dataArray.length * 255));
        }
      }

      if (this.useSyntheticPulse) {
        const wave1 = Math.pow(Math.abs(Math.sin(time * 2.85)), 4);
        const wave2 = 0.5 + 0.5 * Math.sin(time * 1.42 + 0.8);
        rawBass = 0.22 + 0.42 * wave1;
        rawEnergy = 0.28 + 0.28 * wave2;
      }

      const delta = Math.max(0, rawBass - this.prevBass);
      this.prevBass = rawBass;

      this.smoothBass += (rawBass - this.smoothBass) * 0.22;
      this.smoothEnergy += (rawEnergy - this.smoothEnergy) * 0.16;
      const targetBeat = Math.min(1, delta * 4.5 + this.smoothBass * 0.65);
      this.smoothBeat += (targetBeat - this.smoothBeat) * 0.28;

      return {
        bass: this.smoothBass,
        energy: this.smoothEnergy,
        beat: this.smoothBeat
      };
    }
  }

  window.AudioManager = AudioManager;
})();
