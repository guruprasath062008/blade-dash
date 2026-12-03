(function () {
  window.BladeDash = window.BladeDash || {};

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    init() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }

    _playTone({ type = 'sine', freqStart = 440, freqEnd = 220, duration = 0.12, gain = 0.14, delay = 0 }) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const amp = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

      amp.gain.setValueAtTime(gain, now);
      amp.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(amp);
      amp.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.01);
    }

    _playNoise({ duration = 0.1, gain = 0.12, highpass = 800 }) {
      if (this.muted || !this.ctx) return;
      const sampleRate = this.ctx.sampleRate;
      const length = Math.floor(sampleRate * duration);
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = highpass;

      const amp = this.ctx.createGain();
      amp.gain.setValueAtTime(gain, this.ctx.currentTime);
      amp.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);

      src.connect(filter);
      filter.connect(amp);
      amp.connect(this.ctx.destination);
      src.start();
    }

    playJump() {
      this._playTone({ type: 'triangle', freqStart: 220, freqEnd: 520, duration: 0.12, gain: 0.11 });
    }

    playDash() {
      this._playNoise({ duration: 0.16, gain: 0.15, highpass: 950 });
      this._playTone({ type: 'sine', freqStart: 620, freqEnd: 240, duration: 0.15, gain: 0.1 });
    }

    playExpose() {
      this._playTone({ type: 'triangle', freqStart: 580, freqEnd: 920, duration: 0.1, gain: 0.12 });
    }

    playSlash() {
      this._playNoise({ duration: 0.09, gain: 0.12, highpass: 1600 });
      this._playTone({ type: 'sawtooth', freqStart: 420, freqEnd: 160, duration: 0.08, gain: 0.06 });
    }

    playHit() {
      this._playTone({ type: 'square', freqStart: 210, freqEnd: 85, duration: 0.11, gain: 0.12 });
    }

    playWindowCrit() {
      this._playTone({ type: 'triangle', freqStart: 660, freqEnd: 1320, duration: 0.14, gain: 0.16 });
      this._playTone({ type: 'sine', freqStart: 990, freqEnd: 440, duration: 0.16, gain: 0.12, delay: 0.02 });
    }

    playShieldBlock() {
      this._playTone({ type: 'square', freqStart: 900, freqEnd: 650, duration: 0.08, gain: 0.11 });
    }

    playHurt() {
      this._playTone({ type: 'sawtooth', freqStart: 180, freqEnd: 55, duration: 0.22, gain: 0.16 });
    }

    playDefeat() {
      this._playTone({ type: 'triangle', freqStart: 360, freqEnd: 110, duration: 0.18, gain: 0.12 });
    }

    playWaveClear() {
      this._playTone({ type: 'triangle', freqStart: 440, freqEnd: 440, duration: 0.12, gain: 0.12, delay: 0 });
      this._playTone({ type: 'triangle', freqStart: 554, freqEnd: 554, duration: 0.12, gain: 0.12, delay: 0.1 });
      this._playTone({ type: 'triangle', freqStart: 659, freqEnd: 659, duration: 0.2, gain: 0.14, delay: 0.2 });
    }

    playGameOver() {
      this._playTone({ type: 'sawtooth', freqStart: 300, freqEnd: 220, duration: 0.22, gain: 0.12, delay: 0 });
      this._playTone({ type: 'sawtooth', freqStart: 210, freqEnd: 110, duration: 0.36, gain: 0.12, delay: 0.18 });
    }
  }

  window.BladeDash.SoundEngine = SoundEngine;
})();
