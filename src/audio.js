// Web Audio API 합성음 — 외부 오디오 파일 없이 모든 효과음을 만든다.
class AudioKit {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.32;
    this.master.connect(this.ctx.destination);
    return this.ctx;
  }

  setMuted(m) {
    this.muted = m;
    try {
      localStorage.setItem('tazzapick:muted', m ? '1' : '0');
    } catch (e) {}
    if (this.master) this.master.gain.value = m ? 0 : 0.32;
  }

  restoreMute() {
    try {
      this.muted = localStorage.getItem('tazzapick:muted') === '1';
    } catch (e) {
      this.muted = false;
    }
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.32;
    return this.muted;
  }

  tone({ freq = 440, dur = 0.12, type = 'sine', gain = 0.3, slide = null, delay = 0 }) {
    const ctx = this.init();
    if (!ctx || this.muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise({ dur = 0.08, gain = 0.2, hp = 900, delay = 0 }) {
    const ctx = this.init();
    if (!ctx || this.muted) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = hp;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(filter).connect(g).connect(this.master);
    src.start(t0);
  }

  play(name) {
    const ctx = this.init();
    if (!ctx || this.muted) return;
    switch (name) {
      case 'deal':
        this.noise({ dur: 0.09, gain: 0.22, hp: 1400 });
        this.tone({ freq: 520, dur: 0.06, type: 'triangle', gain: 0.08 });
        break;
      case 'flip':
        this.noise({ dur: 0.07, gain: 0.18, hp: 1800 });
        this.tone({ freq: 760, dur: 0.07, type: 'triangle', gain: 0.1, slide: 500 });
        break;
      case 'peek':
        this.noise({ dur: 0.16, gain: 0.1, hp: 2600 });
        this.tone({ freq: 300, dur: 0.18, type: 'sawtooth', gain: 0.03, slide: 420 });
        break;
      case 'chip':
        this.tone({ freq: 1750, dur: 0.05, type: 'square', gain: 0.05 });
        this.tone({ freq: 2350, dur: 0.09, type: 'triangle', gain: 0.11, slide: 1800, delay: 0.02 });
        break;
      case 'knock':
        this.tone({ freq: 180, dur: 0.09, type: 'sine', gain: 0.25, slide: 120 });
        this.noise({ dur: 0.05, gain: 0.1, hp: 400 });
        break;
      case 'raise':
        this.tone({ freq: 320, dur: 0.13, type: 'sawtooth', gain: 0.09, slide: 620 });
        this.tone({ freq: 640, dur: 0.16, type: 'triangle', gain: 0.09, slide: 980, delay: 0.05 });
        break;
      case 'allin':
        [0, 0.09, 0.18, 0.27].forEach((d, i) => this.tone({ freq: 300 + i * 140, dur: 0.18, type: 'square', gain: 0.07, delay: d }));
        this.noise({ dur: 0.35, gain: 0.08, hp: 700 });
        break;
      case 'fold':
        this.tone({ freq: 300, dur: 0.18, type: 'sine', gain: 0.14, slide: 140 });
        break;
      case 'win':
        [523, 659, 784, 1046].forEach((f, i) => this.tone({ freq: f, dur: 0.24, type: 'triangle', gain: 0.16, delay: i * 0.1 }));
        this.tone({ freq: 1318, dur: 0.5, type: 'sine', gain: 0.09, delay: 0.4 });
        break;
      case 'lose':
        [392, 330, 262, 196].forEach((f, i) => this.tone({ freq: f, dur: 0.28, type: 'sine', gain: 0.13, delay: i * 0.12 }));
        break;
      case 'boost':
        this.tone({ freq: 200, dur: 0.4, type: 'sawtooth', gain: 0.08, slide: 1200 });
        this.noise({ dur: 0.3, gain: 0.1, hp: 1200 });
        break;
      case 'click':
        this.tone({ freq: 620, dur: 0.05, type: 'square', gain: 0.05 });
        break;
      case 'error':
        this.tone({ freq: 200, dur: 0.16, type: 'square', gain: 0.1, slide: 120 });
        break;
      default:
        break;
    }
  }
}

export const audio = new AudioKit();
