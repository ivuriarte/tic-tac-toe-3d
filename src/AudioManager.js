/**
 * Procedural audio engine for 3D Tic-Tac-Toe.
 * Zero external assets — all music and SFX are synthesised via Web Audio API.
 *
 * Best-practice design:
 *  - Separate gain buses for music, SFX, and ambience
 *  - Shared convolver reverb send for spatial depth
 *  - All oscillators/sources cleaned up to prevent memory leaks
 *  - Context resumed inside a user-gesture handler
 */
export class AudioManager {
  constructor() {
    this._ctx         = null;
    this._master      = null;
    this._musicBus    = null;
    this._sfxBus      = null;
    this._ambienceBus = null;
    this._reverb      = null;
    this._muted       = false;
    this._loopTimer   = null;
    // Ambience
    this._ambiPlaying = false;
    this._ambiNodes   = [];
    this._driftTimer  = null;
  }

  // ── Lifecycle ──────────────────────────────────────────────────────────────

  /** Unlock / create the AudioContext (must be called inside a user gesture). */
  resume() {
    if (!this._ctx) this._init();
    return this._ctx.state === 'suspended'
      ? this._ctx.resume()
      : Promise.resolve();
  }

  _init() {
    this._ctx = new (window.AudioContext || window.webkitAudioContext)();

    this._master = this._ctx.createGain();
    this._master.gain.value = 1;
    this._master.connect(this._ctx.destination);

    // Music bus — gentle background
    this._musicBus = this._ctx.createGain();
    this._musicBus.gain.value = 0.12;
    this._musicBus.connect(this._master);

    // SFX bus
    this._sfxBus = this._ctx.createGain();
    this._sfxBus.gain.value = 0.55;
    this._sfxBus.connect(this._master);

    // Ambience bus — space atmospherics
    this._ambienceBus = this._ctx.createGain();
    this._ambienceBus.gain.value = 0;
    this._ambienceBus.connect(this._master);

    // Shared reverb
    this._reverb = this._buildReverb(1.8);
    const reverbSend = this._ctx.createGain();
    reverbSend.gain.value = 0.20;
    this._sfxBus.connect(reverbSend);
    reverbSend.connect(this._reverb);
    this._reverb.connect(this._master);
  }

  _buildReverb(durSeconds) {
    const ctx  = this._ctx;
    const rate = ctx.sampleRate;
    const len  = Math.ceil(rate * durSeconds);
    const buf  = ctx.createBuffer(2, len, rate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.0);
      }
    }
    const conv  = ctx.createConvolver();
    conv.buffer = buf;
    return conv;
  }

  get _ready() { return this._ctx?.state === 'running'; }

  // ── Background Music ───────────────────────────────────────────────────────

  /**
   * Looping ethereal ambient music — fits the cosmic/space theme.
   * - Slow sine pad chords in D-minor / A-minor
   * - Soft detuned triangle arpeggio
   * - Gentle pulse bass
   */
  startMusic() {
    if (!this._ready || this._loopTimer !== null) return;
    this._musicBus.gain.setValueAtTime(0, this._ctx.currentTime);
    this._musicBus.gain.linearRampToValueAtTime(0.12, this._ctx.currentTime + 3.0);
    this._scheduleLoop(this._ctx.currentTime);
  }

  stopMusic() {
    if (!this._ctx) return;
    clearTimeout(this._loopTimer);
    this._loopTimer = null;
    this._musicBus.gain.setTargetAtTime(0, this._ctx.currentTime, 0.6);
  }

  _scheduleLoop(t) {
    const ctx  = this._ctx;
    const out  = this._musicBus;
    const BPM  = 72;
    const BEAT = 60 / BPM;
    const BAR  = BEAT * 4;

    // D minor pentatonic: D4 F4 G4 A4 C5 D5 F5 A5
    const P = [293.66, 349.23, 392.00, 440.00, 523.25, 587.33, 698.46, 880.00];

    // Pad chords — long slow whole notes (Dm → Am → Bb → Gm)
    const chords = [
      [P[0], P[2], P[4]],      // Dm
      [P[3], P[5], P[7]],      // Am
      [P[1], P[3], P[5]],      // Bb
      [P[2], P[4], P[6]],      // Gm
    ];
    chords.forEach((notes, bar) => {
      notes.forEach((f) => {
        this._osc(f, t + bar * BAR, BAR * 0.92, 0.028, out, 'sine');
      });
    });

    // Arpeggio — gentle triangle notes, 8th notes
    const arp = [0, 3, 5, 3, 4, 7, 5, 4]; // indices into P
    arp.forEach((n, i) => {
      this._osc(P[n] * 2, t + i * BEAT, BEAT * 0.55, 0.015, out, 'triangle');
    });
    // Second half — shifted pattern
    const arp2 = [3, 5, 7, 5, 4, 2, 3, 0];
    arp2.forEach((n, i) => {
      this._osc(P[n] * 2, t + 2 * BAR + i * BEAT, BEAT * 0.55, 0.012, out, 'triangle');
    });

    // Sub-bass drone
    this._osc(P[0] / 2, t,           BAR * 2 * 0.9, 0.04, out, 'triangle');
    this._osc(P[3] / 2, t + BAR * 2, BAR * 2 * 0.9, 0.04, out, 'triangle');

    const loopLen = BAR * 4;
    this._loopTimer = setTimeout(() => {
      this._loopTimer = null;
      if (!this._muted && this._ready) this._scheduleLoop(t + loopLen);
    }, Math.max(0, (t + loopLen - ctx.currentTime - 0.3) * 1000));
  }

  // ── Space Ambience ─────────────────────────────────────────────────────────

  /** Cosmic ambient layer: filtered noise drift + detuned sine pads. */
  startAmbience() {
    if (!this._ready || this._ambiPlaying) return;
    this._ambiPlaying = true;

    this._ambienceBus.gain.setValueAtTime(0, this._ctx.currentTime);
    this._ambienceBus.gain.linearRampToValueAtTime(0.15, this._ctx.currentTime + 5.0);

    this._startSpaceDrift();
    this._startCosmicPad();
    this._scheduleCosmicPing();
  }

  stopAmbience() {
    if (!this._ctx || !this._ambiPlaying) return;
    this._ambiPlaying = false;
    this._ambienceBus.gain.setTargetAtTime(0, this._ctx.currentTime, 1.0);
    this._ambiNodes.forEach((n) => { try { n.stop(); } catch (_) { /* ok */ } });
    this._ambiNodes = [];
    clearTimeout(this._driftTimer);
    this._driftTimer = null;
  }

  /** Very slow filtered noise simulating solar wind. */
  _startSpaceDrift() {
    const ctx = this._ctx;
    const t   = ctx.currentTime;
    const dur = 12;
    const buf = ctx.createBuffer(2, ctx.sampleRate * dur, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const src  = ctx.createBufferSource();
    src.buffer = buf;
    src.loop   = true;

    const lo = ctx.createBiquadFilter(); lo.type = 'highpass'; lo.frequency.value = 60;
    const hi = ctx.createBiquadFilter(); hi.type = 'lowpass';  hi.frequency.value = 280;

    const lfo = ctx.createOscillator();
    const lfoG = ctx.createGain();
    lfo.frequency.value = 0.06;
    lfoG.gain.value     = 0.08;
    const driftG = ctx.createGain();
    driftG.gain.value = 0.5;
    lfo.connect(lfoG); lfoG.connect(driftG.gain);

    src.connect(lo); lo.connect(hi); hi.connect(driftG);
    driftG.connect(this._ambienceBus);
    lfo.start(t); src.start(t);
    this._ambiNodes.push(lfo, src);
  }

  /** Two detuned sub-sine oscillators creating a slow beating cosmic pad. */
  _startCosmicPad() {
    const ctx = this._ctx;
    const t   = ctx.currentTime;
    [73.42, 74.10].forEach((f) => { // ~1 Hz beat
      const osc = ctx.createOscillator();
      osc.type  = 'sine';
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = 0.08;
      osc.connect(g); g.connect(this._ambienceBus);
      osc.start(t);
      this._ambiNodes.push(osc);
    });
  }

  /** Random high-pitched cosmic "ping" at irregular intervals. */
  _scheduleCosmicPing() {
    if (!this._ambiPlaying) return;
    const delay = 4000 + Math.random() * 9000;
    this._driftTimer = setTimeout(() => {
      if (!this._ambiPlaying || !this._ready) return;
      const t    = this._ctx.currentTime;
      const freq = 1200 + Math.random() * 2400;
      this._osc(freq, t, 0.8, 0.025, this._ambienceBus, 'sine');
      // Harmonic shimmer
      this._osc(freq * 1.5, t + 0.05, 0.5, 0.012, this._ambienceBus, 'sine');
      this._scheduleCosmicPing();
    }, delay);
  }

  // ── Sound Effects ──────────────────────────────────────────────────────────

  /** Crisp click for UI buttons. */
  playClick() {
    if (!this._ready) return;
    const t = this._ctx.currentTime;
    this._osc(1200, t,        0.05, 0.20, this._sfxBus, 'sine');
    this._osc(800,  t + 0.03, 0.04, 0.10, this._sfxBus, 'sine');
  }

  /** Piece placement — bright percussive "thud" with tonal character. */
  playPlace(player) {
    if (!this._ready) return;
    const ctx = this._ctx;
    const t   = ctx.currentTime;
    const isX = player === 'X';

    // Tonal hit — different pitch for X vs O
    const baseFreq = isX ? 660 : 440;
    this._osc(baseFreq, t, 0.18, 0.25, this._sfxBus, 'sine');
    this._osc(baseFreq * 1.5, t, 0.10, 0.08, this._sfxBus, 'triangle');

    // Noise thud
    const src  = ctx.createBufferSource();
    src.buffer = this._noiseBuffer(0.08);
    const filt = ctx.createBiquadFilter();
    filt.type  = 'bandpass';
    filt.frequency.value = isX ? 3000 : 1500;
    filt.Q.value = 1.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.10);
    src.connect(filt); filt.connect(g); g.connect(this._sfxBus);
    src.start(t);
  }

  /** Cell hover — quiet high-pitched blip. */
  playHover() {
    if (!this._ready) return;
    const t = this._ctx.currentTime;
    this._osc(2200, t, 0.03, 0.06, this._sfxBus, 'sine');
  }

  /** Win fanfare — triumphant ascending chord progression + sparkle. */
  playWin(player) {
    if (!this._ready) return;
    const t   = this._ctx.currentTime;
    const isX = player === 'X';
    const base = isX ? 523.25 : 440.00; // C5 vs A4

    const chords = [
      { dt: 0.00, notes: [base, base * 1.25, base * 1.5],            dur: 0.25 },
      { dt: 0.28, notes: [base * 1.12, base * 1.40, base * 1.68],   dur: 0.25 },
      { dt: 0.56, notes: [base * 1.25, base * 1.5, base * 2.0],     dur: 0.25 },
      { dt: 0.84, notes: [base * 1.5, base * 1.88, base * 2.0, base * 2.5], dur: 1.5 },
    ];
    chords.forEach(({ dt, notes, dur }) => {
      notes.forEach((f) => {
        this._osc(f, t + dt, dur, 0.14, this._sfxBus, 'sine');
        this._osc(f * 2, t + dt + 0.01, dur * 0.4, 0.03, this._sfxBus, 'triangle');
      });
    });
    // Rising sparkle
    [1, 1.25, 1.5, 1.68, 2.0, 2.25, 2.5, 3.0].forEach((mult, i) => {
      this._osc(base * mult, t + 0.84 + i * 0.08, 0.45, 0.07, this._sfxBus, 'sine');
    });
  }

  /** Draw result — muted low chord with slight dissonance. */
  playDraw() {
    if (!this._ready) return;
    const t = this._ctx.currentTime;
    this._osc(220.00, t,       0.8, 0.14, this._sfxBus, 'sine');
    this._osc(261.63, t + 0.1, 0.7, 0.10, this._sfxBus, 'sine');
    this._osc(311.13, t + 0.2, 0.6, 0.08, this._sfxBus, 'triangle');
  }

  /** Restart / new game — quick ascending whoosh. */
  playRestart() {
    if (!this._ready) return;
    const t = this._ctx.currentTime;
    const ctx = this._ctx;
    const osc = ctx.createOscillator();
    const g   = ctx.createGain();
    osc.type  = 'sine';
    osc.frequency.setValueAtTime(200, t);
    osc.frequency.exponentialRampToValueAtTime(1600, t + 0.25);
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.30);
    osc.connect(g); g.connect(this._sfxBus);
    osc.start(t); osc.stop(t + 0.35);
  }

  /** Turn change — subtle two-note chime. */
  playTurnChange(player) {
    if (!this._ready) return;
    const t = this._ctx.currentTime;
    const isX = player === 'X';
    const f1 = isX ? 880 : 698;
    const f2 = isX ? 1047 : 880;
    this._osc(f1, t,       0.08, 0.08, this._sfxBus, 'sine');
    this._osc(f2, t + 0.08, 0.08, 0.08, this._sfxBus, 'sine');
  }

  /** Board entrance — deep "wooom" sub impact. */
  playBoardEntrance() {
    if (!this._ready) return;
    const ctx = this._ctx;
    const t   = ctx.currentTime;
    // Sub impact
    const osc = ctx.createOscillator();
    const g   = ctx.createGain();
    osc.type  = 'sine';
    osc.frequency.setValueAtTime(80, t);
    osc.frequency.exponentialRampToValueAtTime(30, t + 1.2);
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
    osc.connect(g); g.connect(this._sfxBus);
    osc.start(t); osc.stop(t + 1.8);
    // Shimmer overlay
    this._osc(440, t + 0.1, 0.8, 0.08, this._sfxBus, 'sine');
    this._osc(660, t + 0.2, 0.6, 0.05, this._sfxBus, 'sine');
  }

  // ── Mute toggle ────────────────────────────────────────────────────────────

  toggleMute() {
    this._muted = !this._muted;
    if (this._ctx) {
      this._master.gain.setTargetAtTime(this._muted ? 0 : 1, this._ctx.currentTime, 0.1);
    }
    if (this._muted) {
      clearTimeout(this._loopTimer);
      this._loopTimer = null;
    } else if (this._ready) {
      this._scheduleLoop(this._ctx.currentTime);
    }
    return this._muted;
  }

  get muted() { return this._muted; }

  // ── Private helpers ────────────────────────────────────────────────────────

  _osc(freq, startTime, duration, peakGain, dest, type = 'sine') {
    const ctx = this._ctx;
    const osc = ctx.createOscillator();
    const g   = ctx.createGain();
    osc.type  = type;
    osc.frequency.value = freq;
    const att = Math.min(0.018, duration * 0.1);
    g.gain.setValueAtTime(0, startTime);
    g.gain.linearRampToValueAtTime(peakGain, startTime + att);
    g.gain.setTargetAtTime(0, startTime + duration * 0.55, duration * 0.20);
    osc.connect(g);
    g.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.5);
    return osc;
  }

  _noiseBuffer(duration) {
    const ctx  = this._ctx;
    const len  = Math.ceil(ctx.sampleRate * duration);
    const buf  = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }
}
