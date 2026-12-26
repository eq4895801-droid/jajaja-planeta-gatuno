import type { CatGender, CatVoiceDNA, SurfaceType } from '../shared/types';
import type { UnicornVoiceDNA } from '../shared/unicornGenetics';

/**
 * 100% Procedural Web Audio Engine:
 * - Unique, pleasant, non-harsh cat meow synthesizer strictly driven by CatVoiceDNA
 * - Surface-specific footsteps (dirt, grass, rock, water, wood, trampoline)
 * - Continuous subtle ambient wind bed modulated by live cloud density
 * - Daytime birdsong & nighttime cricket choruses
 */
export class PlanetAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private enabled = true;
  private lastBirdTime = 0;
  private lastCricketTime = 0;

  public unlock(): void {
    if (!this.enabled) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.85;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx, 2.5);
      this.startAmbientWind();
      this.startAmbientRain();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setEnabled(next: boolean): void {
    this.enabled = next;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(next ? 0.85 : 0.0, this.ctx.currentTime, 0.08);
    }
    if (next) this.unlock();
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      // Soft pink-ish filtered noise for natural wind & soil crunch
      const white = Math.random() * 2 - 1;
      last = (last + 0.05 * white) / 1.05;
      data[i] = last * 2.4 + white * 0.18;
    }
    return buffer;
  }

  private startAmbientWind(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 340;
    filter.Q.value = 0.9;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.025;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start();

    this.windFilter = filter;
    this.windGain = gain;
  }

  private startAmbientRain(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1850;
    filter.Q.value = 0.55;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.0001;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start();

    this.rainFilter = filter;
    this.rainGain = gain;
  }

  /**
   * Called each frame to softly modulate breeze, winter rain, birds (day) and crickets (dusk/night).
   */
  public updateAmbience(
    elapsedSec: number,
    sunAltitude: number,
    cloudDensity: number,
    rainFactor = 0,
    windFactor = 0.16,
    isWarmPlanet = false,
    indoorFactor = 0,
  ): void {
    if (!this.enabled || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const indoor = Math.max(0, Math.min(1, indoorFactor));
    const ambVol = 1.0 - indoor * 0.78;
    const ambFreq = 1.0 - indoor * 0.54;

    // Gentle wind swells on Planeta Gatuno; warmer, drier arid desert breeze on Solis
    if (this.windGain && this.windFilter) {
      if (isWarmPlanet) {
        const dryGust = 0.5 + 0.5 * Math.sin(elapsedSec * 0.29) * Math.cos(elapsedSec * 0.14 + 0.7);
        const warmGain = (0.028 + dryGust * 0.036) * ambVol;
        const warmFreq = (520 + dryGust * 380) * ambFreq;
        this.windGain.gain.setTargetAtTime(warmGain, now, 0.35);
        this.windFilter.frequency.setTargetAtTime(warmFreq, now, 0.35);
        this.windFilter.Q.setTargetAtTime(1.55, now, 0.35);
      } else {
        const gust = 0.5 + 0.5 * Math.sin(elapsedSec * (0.37 + windFactor * 0.45)) * Math.cos(elapsedSec * 0.19);
        const targetGain = (0.016 + cloudDensity * 0.024 + windFactor * 0.055 + gust * (0.014 + windFactor * 0.032)) * ambVol;
        const targetFreq = (240 + cloudDensity * 180 + windFactor * 300 + gust * 180) * ambFreq;
        this.windGain.gain.setTargetAtTime(targetGain, now, 0.28);
        this.windFilter.frequency.setTargetAtTime(targetFreq, now, 0.28);
        this.windFilter.Q.setTargetAtTime(0.9, now, 0.28);
      }
    }

    // Soft steady filtered winter rain patter (disabled on arid Solis)
    if (this.rainGain && this.rainFilter) {
      const patter = 0.88 + 0.12 * Math.sin(elapsedSec * 1.9) * Math.cos(elapsedSec * 0.7);
      const targetRain = !isWarmPlanet && rainFactor > 0.01 ? rainFactor * 0.095 * patter * ambVol : 0.0001;
      const targetRainFreq = (1450 + windFactor * 650) * (1.0 - indoor * 0.48);
      this.rainGain.gain.setTargetAtTime(targetRain, now, 0.32);
      this.rainFilter.frequency.setTargetAtTime(targetRainFreq, now, 0.32);
    }

    if (isWarmPlanet) return; // Distinct dry desert ambience on Solis (no forest birds or rain)

    // Daytime melodic soft birdsong (quieter when indoors)
    if (sunAltitude > 0.04 && rainFactor < 0.45) {
      const birdInterval = 3.2 + cloudDensity * 2.2 + rainFactor * 4.5 + Math.random() * 2.5;
      if (elapsedSec - this.lastBirdTime > birdInterval) {
        this.lastBirdTime = elapsedSec;
        this.playBirdChirp(sunAltitude * ambVol);
      }
    }

    // Dusk & nighttime peaceful crickets (quieter when indoors)
    if (sunAltitude < 0.12 && rainFactor < 0.55) {
      const nightStrength = Math.max(0.25, Math.min(1, (0.12 - sunAltitude) / 0.35)) * (1 - rainFactor * 0.7) * ambVol;
      const cricketInterval = 1.6 + Math.random() * 1.4;
      if (elapsedSec - this.lastCricketTime > cricketInterval) {
        this.lastCricketTime = elapsedSec;
        this.playCricketChorus(nightStrength);
      }
    }
  }

  private playBirdChirp(sunAltitude: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const base = 2100 + Math.random() * 1200;
    const notes = 2 + Math.floor(Math.random() * 2);

    for (let i = 0; i < notes; i++) {
      const t0 = now + i * (0.11 + Math.random() * 0.05);
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base * (0.9 + Math.random() * 0.25), t0);
      osc.frequency.exponentialRampToValueAtTime(base * (1.28 + Math.random() * 0.18), t0 + 0.055);
      osc.frequency.exponentialRampToValueAtTime(base * 0.96, t0 + 0.11);

      const vol = 0.016 * Math.min(1, sunAltitude * 3.0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(vol, t0 + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.12);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.13);
    }
  }

  private playCricketChorus(strength: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const freq = 3900 + Math.random() * 650;
    const pulses = 3;
    for (let i = 0; i < pulses; i++) {
      const t0 = now + i * 0.055;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t0);

      const vol = 0.010 * strength;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.042);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.048);
    }
  }

  /**
   * Plays a cat's unique, pleasant, formant-shaped meow driven strictly by its permanent CatVoiceDNA.
   */
  public playUniqueMeow(
    voice: CatVoiceDNA,
    volumeScale = 1.0,
    gender: CatGender = 'female',
    patternSeed = 0,
  ): void {
    if (!this.enabled || volumeScale <= 0.02) return;
    this.unlock();
    if (!this.ctx || !this.masterGain) return;

    // Subtle natural gender register shift that varies slightly per unique cat
    // while keeping the exact same tone, contour, and voice identity!
    const frac = Math.abs(Math.sin(patternSeed * 12.9898 + 78.233) * 43758.5453) % 1;
    const pitchShift = gender === 'male' ? 0.85 + frac * 0.08 : 1.04 + frac * 0.08;
    const formantShift = gender === 'male' ? 0.93 + frac * 0.03 : 1.02 + frac * 0.03;

    const now = this.ctx.currentTime;
    const dur = voice.durationSec;

    // Warm dual-oscillator fundamental + gentle 2nd harmonic
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'triangle';
    osc2.type = 'sine';

    const osc2Gain = this.ctx.createGain();
    osc2Gain.gain.value = 0.28;

    // Subtle gentle vibrato
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = voice.vibratoHz;
    lfoGain.gain.value = voice.basePitchHz * pitchShift * voice.vibratoDepth;
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);
    lfoGain.connect(osc2.frequency);

    // Pitch contour shaping (always soft, melodic & natural!)
    const f0 = voice.basePitchHz * pitchShift;
    const fPeak = f0 * voice.peakRatio;
    const fEnd = f0 * voice.endRatio;

    const applyContour = (param: AudioParam, mult: number) => {
      param.setValueAtTime(f0 * 0.94 * mult, now);
      if (voice.contourShape === 'arch') {
        param.exponentialRampToValueAtTime(fPeak * mult, now + dur * 0.34);
        param.exponentialRampToValueAtTime(fEnd * mult, now + dur);
      } else if (voice.contourShape === 'rise') {
        param.exponentialRampToValueAtTime(f0 * 1.06 * mult, now + dur * 0.22);
        param.exponentialRampToValueAtTime(fPeak * mult, now + dur * 0.72);
        param.exponentialRampToValueAtTime(fPeak * 0.92 * mult, now + dur);
      } else if (voice.contourShape === 'dipRise') {
        param.exponentialRampToValueAtTime(f0 * 0.86 * mult, now + dur * 0.18);
        param.exponentialRampToValueAtTime(fPeak * mult, now + dur * 0.56);
        param.exponentialRampToValueAtTime(fEnd * 1.04 * mult, now + dur);
      } else {
        param.exponentialRampToValueAtTime(fPeak * 0.92 * mult, now + dur * 0.40);
        param.exponentialRampToValueAtTime(fEnd * 0.98 * mult, now + dur);
      }
    };

    applyContour(osc1.frequency, 1.0);
    applyContour(osc2.frequency, 2.0);

    // Vowel-like formant filter ("ee-aa-oo" meow sweep!)
    const formantFreq = voice.formantFreqHz * formantShift;
    const formant = this.ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.Q.value = voice.formantQ;
    formant.frequency.setValueAtTime(formantFreq * 0.65, now);
    formant.frequency.exponentialRampToValueAtTime(formantFreq * 1.18, now + dur * 0.32);
    formant.frequency.exponentialRampToValueAtTime(formantFreq * 0.72, now + dur);

    // Soft lowpass smoothing so tone is NEVER harsh or screechy
    const softLP = this.ctx.createBiquadFilter();
    softLP.type = 'lowpass';
    softLP.frequency.value = Math.min(3400, f0 * 5.6);

    // Mix direct + formant tone
    const env = this.ctx.createGain();
    const peakVol = 0.18 * Math.min(1, volumeScale);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peakVol, now + dur * 0.16);
    env.gain.exponentialRampToValueAtTime(peakVol * 0.72, now + dur * 0.55);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    const directGain = this.ctx.createGain();
    directGain.gain.value = 0.52;
    const formantGain = this.ctx.createGain();
    formantGain.gain.value = 0.95;

    osc1.connect(directGain);
    osc1.connect(formant);
    osc2.connect(osc2Gain);
    osc2Gain.connect(directGain);
    osc2Gain.connect(formant);

    directGain.connect(softLP);
    formant.connect(formantGain);
    formantGain.connect(softLP);

    // Subtle soft airy breathiness
    if (this.noiseBuffer && voice.breathiness > 0.01) {
      const breathSrc = this.ctx.createBufferSource();
      breathSrc.buffer = this.noiseBuffer;
      const bFilter = this.ctx.createBiquadFilter();
      bFilter.type = 'bandpass';
      bFilter.frequency.value = voice.formantFreqHz;
      bFilter.Q.value = 2.0;
      const bGain = this.ctx.createGain();
      bGain.gain.setValueAtTime(0.0001, now);
      bGain.gain.linearRampToValueAtTime(voice.breathiness * 0.25 * volumeScale, now + dur * 0.18);
      bGain.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.85);
      breathSrc.connect(bFilter);
      bFilter.connect(bGain);
      bGain.connect(softLP);
      breathSrc.start(now, Math.random() * 1.2, dur);
    }

    softLP.connect(env);
    env.connect(this.masterGain);

    lfo.start(now);
    osc1.start(now);
    osc2.start(now);
    lfo.stop(now + dur + 0.02);
    osc1.stop(now + dur + 0.02);
    osc2.stop(now + dur + 0.02);
  }

  /**
   * Plays an angry, wildcat-style yowl/growl/hiss strictly using the SAME unique CatVoiceDNA
   * (same pitch identity, contour & gender shift) with natural feline rasp & hiss.
   */
  public playAngryMeow(
    voice: CatVoiceDNA,
    volumeScale = 1.0,
    gender: CatGender = 'female',
    patternSeed = 0,
    withHiss = true,
  ): void {
    if (!this.enabled || volumeScale <= 0.02) return;
    this.unlock();
    if (!this.ctx || !this.masterGain) return;

    const frac = Math.abs(Math.sin(patternSeed * 12.9898 + 78.233) * 43758.5453) % 1;
    const pitchShift = gender === 'male' ? 0.85 + frac * 0.08 : 1.04 + frac * 0.08;
    const formantShift = gender === 'male' ? 0.93 + frac * 0.03 : 1.02 + frac * 0.03;

    const now = this.ctx.currentTime;
    const dur = Math.min(0.62, Math.max(0.32, voice.durationSec * 0.92));

    // Blended triangle + subtle sawtooth for wildcat edge without loud harshness
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'triangle';

    const osc2Gain = this.ctx.createGain();
    osc2Gain.gain.value = 0.20;

    // Gravelly feline growl AM rasp unique per cat
    const raspOsc = this.ctx.createOscillator();
    const raspDepth = this.ctx.createGain();
    raspOsc.type = 'sine';
    raspOsc.frequency.value = 34 + frac * 16;
    raspDepth.gain.value = 0.18;

    const raspCarrier = this.ctx.createGain();
    raspCarrier.gain.value = 0.96;
    raspOsc.connect(raspDepth);
    raspDepth.connect(raspCarrier.gain);

    // Aggressive pitch contour keeping unique voice identity
    const f0 = voice.basePitchHz * pitchShift * 0.94;
    const fPeak = f0 * (voice.peakRatio + 0.14);
    const fEnd = f0 * Math.max(0.62, voice.endRatio - 0.16);

    const applyAngryContour = (param: AudioParam, mult: number) => {
      param.setValueAtTime(f0 * 0.96 * mult, now);
      param.exponentialRampToValueAtTime(fPeak * mult, now + dur * 0.22);
      param.exponentialRampToValueAtTime(f0 * 1.12 * mult, now + dur * 0.56);
      param.exponentialRampToValueAtTime(fEnd * mult, now + dur);
    };
    applyAngryContour(osc1.frequency, 1.0);
    applyAngryContour(osc2.frequency, 1.98);

    // Tense wildcat formant filter paired with identical direct+formant mix as playUniqueMeow
    const formant = this.ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.Q.value = Math.min(4.8, voice.formantQ + 0.4);
    const ff = voice.formantFreqHz * formantShift * 1.05;
    formant.frequency.setValueAtTime(ff * 0.85, now);
    formant.frequency.exponentialRampToValueAtTime(ff * 1.32, now + dur * 0.26);
    formant.frequency.exponentialRampToValueAtTime(ff * 0.68, now + dur);

    // Match lowpass ceiling to playUniqueMeow so loudness feels identical across all cats
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = Math.min(3400, f0 * 5.6);

    const directGain = this.ctx.createGain();
    directGain.gain.value = 0.52;
    const formantGain = this.ctx.createGain();
    formantGain.gain.value = 0.95;

    const env = this.ctx.createGain();
    // Compensate slightly for sawtooth upper-harmonic sensitivity so perceived volume matches playUniqueMeow (0.18 triangle)
    const peakVol = 0.165 * Math.min(1, volumeScale);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peakVol, now + dur * 0.12);
    env.gain.exponentialRampToValueAtTime(peakVol * 0.74, now + dur * 0.54);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc1.connect(raspCarrier);
    osc2.connect(osc2Gain);
    osc2Gain.connect(raspCarrier);
    raspCarrier.connect(directGain);
    raspCarrier.connect(formant);
    directGain.connect(lp);
    formant.connect(formantGain);
    formantGain.connect(lp);
    lp.connect(env);
    env.connect(this.masterGain);

    raspOsc.start(now);
    osc1.start(now);
    osc2.start(now);
    raspOsc.stop(now + dur + 0.03);
    osc1.stop(now + dur + 0.03);
    osc2.stop(now + dur + 0.03);

    // Crisp feline hiss balanced underneath so total loudness equals normal meow
    if (withHiss && this.noiseBuffer) {
      const hSrc = this.ctx.createBufferSource();
      hSrc.buffer = this.noiseBuffer;
      const hFilter = this.ctx.createBiquadFilter();
      hFilter.type = 'bandpass';
      hFilter.frequency.setValueAtTime(2600 + frac * 700, now + dur * 0.12);
      hFilter.frequency.exponentialRampToValueAtTime(3800 + frac * 700, now + dur * 0.62);
      hFilter.Q.value = 1.9;
      const hGain = this.ctx.createGain();
      hGain.gain.setValueAtTime(0.0001, now + dur * 0.10);
      hGain.gain.linearRampToValueAtTime(0.048 * Math.min(1, volumeScale), now + dur * 0.22);
      hGain.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.70);
      hSrc.connect(hFilter);
      hFilter.connect(hGain);
      hGain.connect(this.masterGain);
      hSrc.start(now + dur * 0.10, Math.random() * 1.1, dur * 0.62);
    }
  }

  /**
   * Subtle physical claw-swipe / paw-thud contact sound for realistic fights.
   */
  public playScratchImpact(intensity = 1.0): void {
    if (!this.enabled || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    if (this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const vol = Math.min(1.4, Math.max(0.35, intensity));

    // Crisp claw swipe whoosh
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(1400, now);
    f.frequency.exponentialRampToValueAtTime(3400, now + 0.08);
    f.Q.value = 2.1;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.14 * vol, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    n.connect(f);
    f.connect(g);
    g.connect(this.masterGain);
    n.start(now, Math.random() * 1.6, 0.12);

    // Physical body thud
    const th = this.ctx.createOscillator();
    const tg = this.ctx.createGain();
    th.type = 'sine';
    th.frequency.setValueAtTime(138, now);
    th.frequency.exponentialRampToValueAtTime(48, now + 0.09);
    tg.gain.setValueAtTime(0.16 * vol, now);
    tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.10);
    th.connect(tg);
    tg.connect(this.masterGain);
    th.start(now);
    th.stop(now + 0.11);
  }

  /**
   * Realistic surface-specific footstep sound triggered exactly on paw contact.
   */
  public playFootstep(surface: SurfaceType, isRunning: boolean, intensity = 1.0): void {
    if (!this.enabled || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    if (this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const jitter = 0.90 + Math.random() * 0.22;
    const vol = (isRunning ? 0.11 : 0.065) * intensity;

    if (surface === 'dirt') {
      // Soft earthen crunch + gentle low thump
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 620 * jitter;
      f.Q.value = 1.4;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(vol * 1.1, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
      n.connect(f);
      f.connect(g);
      g.connect(this.masterGain);
      n.start(now, Math.random() * 1.8, 0.095);

      const thump = this.ctx.createOscillator();
      const tg = this.ctx.createGain();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(118 * jitter, now);
      thump.frequency.exponentialRampToValueAtTime(52, now + 0.055);
      tg.gain.setValueAtTime(vol * 0.45, now);
      tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
      thump.connect(tg);
      tg.connect(this.masterGain);
      thump.start(now);
      thump.stop(now + 0.065);
    } else if (surface === 'grass') {
      // Light airy leafy brush
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 1850 * jitter;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(vol * 0.72, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
      n.connect(f);
      f.connect(g);
      g.connect(this.masterGain);
      n.start(now, Math.random() * 1.8, 0.11);
    } else if (surface === 'rock') {
      // Crisp stony tap
      const osc = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(360 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(125, now + 0.04);
      og.gain.setValueAtTime(vol * 0.85, now);
      og.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
      osc.connect(og);
      og.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.05);

      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 1450 * jitter;
      f.Q.value = 2.6;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol * 0.7, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
      n.connect(f);
      f.connect(g);
      g.connect(this.masterGain);
      n.start(now, Math.random() * 1.8, 0.06);
    } else if (surface === 'water') {
      // Soft wet splash
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(920 * jitter, now);
      f.frequency.exponentialRampToValueAtTime(2200 * jitter, now + 0.11);
      f.Q.value = 1.6;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(vol * 1.15, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      n.connect(f);
      f.connect(g);
      g.connect(this.masterGain);
      n.start(now, Math.random() * 1.8, 0.16);
    } else if (surface === 'tile') {
      // Crisp indoor slate/stone floor paw tap with subtle hollow room echo
      const tap = this.ctx.createOscillator();
      const tg = this.ctx.createGain();
      tap.type = 'triangle';
      tap.frequency.setValueAtTime(520 * jitter, now);
      tap.frequency.exponentialRampToValueAtTime(165, now + 0.032);
      tg.gain.setValueAtTime(vol * 1.15, now);
      tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
      tap.connect(tg);
      tg.connect(this.masterGain);
      tap.start(now);
      tap.stop(now + 0.05);

      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 2350 * jitter;
      f.Q.value = 3.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol * 0.92, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);
      n.connect(f);
      f.connect(g);
      g.connect(this.masterGain);
      n.start(now, Math.random() * 1.8, 0.048);

      // Subtle short indoor acoustic reflection tail
      const echo = this.ctx.createOscillator();
      const eg = this.ctx.createGain();
      echo.type = 'sine';
      echo.frequency.setValueAtTime(295 * jitter, now + 0.042);
      echo.frequency.exponentialRampToValueAtTime(135, now + 0.115);
      eg.gain.setValueAtTime(0.0001, now);
      eg.gain.setValueAtTime(vol * 0.30, now + 0.042);
      eg.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
      echo.connect(eg);
      eg.connect(this.masterGain);
      echo.start(now + 0.038);
      echo.stop(now + 0.14);
    } else if (surface === 'wood') {
      // Warm hollow wooden knock on cat towers
      const osc = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(105, now + 0.06);
      og.gain.setValueAtTime(vol * 1.05, now);
      og.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
      osc.connect(og);
      og.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.07);
    } else {
      // Trampoline soft spring thud
      const osc = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(135 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(210 * jitter, now + 0.08);
      og.gain.setValueAtTime(vol * 0.9, now);
      og.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      osc.connect(og);
      og.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.1);
    }
  }

  public playJump(boost = false): void {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(boost ? 175 : 210, now);
    osc.frequency.exponentialRampToValueAtTime(boost ? 660 : 410, now + (boost ? 0.24 : 0.14));
    gain.gain.setValueAtTime(boost ? 0.16 : 0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (boost ? 0.26 : 0.16));
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public playLanding(surface: SurfaceType, speed: number): void {
    const intensity = Math.max(0.4, Math.min(1.6, speed / 9));
    this.playFootstep(surface, true, intensity);
  }

  public playClick(): void {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(380, now + 0.045);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  public playDoorToggle(opening: boolean): void {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    if (opening) {
      // Handle latch click
      const click = this.ctx.createOscillator();
      const cg = this.ctx.createGain();
      click.type = 'square';
      click.frequency.setValueAtTime(760, now);
      click.frequency.exponentialRampToValueAtTime(320, now + 0.035);
      const clp = this.ctx.createBiquadFilter();
      clp.type = 'lowpass';
      clp.frequency.value = 1900;
      cg.gain.setValueAtTime(0.08, now);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
      click.connect(clp);
      clp.connect(cg);
      cg.connect(this.masterGain);
      click.start(now);
      click.stop(now + 0.05);

      // Soft wooden hinge creak sweep
      const creak = this.ctx.createOscillator();
      const crFilter = this.ctx.createBiquadFilter();
      const crGain = this.ctx.createGain();
      creak.type = 'sawtooth';
      creak.frequency.setValueAtTime(165, now + 0.04);
      creak.frequency.exponentialRampToValueAtTime(248, now + 0.22);
      creak.frequency.exponentialRampToValueAtTime(188, now + 0.36);
      crFilter.type = 'bandpass';
      crFilter.frequency.setValueAtTime(520, now + 0.04);
      crFilter.frequency.linearRampToValueAtTime(760, now + 0.26);
      crFilter.Q.value = 4.2;
      crGain.gain.setValueAtTime(0.0001, now);
      crGain.gain.linearRampToValueAtTime(0.095, now + 0.08);
      crGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
      creak.connect(crFilter);
      crFilter.connect(crGain);
      crGain.connect(this.masterGain);
      creak.start(now + 0.035);
      creak.stop(now + 0.40);
    } else {
      // Solid wooden door close thud + crisp latch snap
      const thud = this.ctx.createOscillator();
      const tg = this.ctx.createGain();
      thud.type = 'triangle';
      thud.frequency.setValueAtTime(168, now + 0.08);
      thud.frequency.exponentialRampToValueAtTime(54, now + 0.24);
      tg.gain.setValueAtTime(0.0001, now);
      tg.gain.setValueAtTime(0.22, now + 0.08);
      tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      thud.connect(tg);
      tg.connect(this.masterGain);
      thud.start(now + 0.07);
      thud.stop(now + 0.30);

      const snap = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      snap.type = 'square';
      snap.frequency.setValueAtTime(640, now + 0.09);
      snap.frequency.exponentialRampToValueAtTime(220, now + 0.14);
      const slp = this.ctx.createBiquadFilter();
      slp.type = 'lowpass';
      slp.frequency.value = 2000;
      sg.gain.setValueAtTime(0.0001, now);
      sg.gain.setValueAtTime(0.085, now + 0.09);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
      snap.connect(slp);
      slp.connect(sg);
      sg.connect(this.masterGain);
      snap.start(now + 0.085);
      snap.stop(now + 0.16);

      if (this.noiseBuffer) {
        const whoosh = this.ctx.createBufferSource();
        whoosh.buffer = this.noiseBuffer;
        const wf = this.ctx.createBiquadFilter();
        wf.type = 'lowpass';
        wf.frequency.value = 420;
        const wg = this.ctx.createGain();
        wg.gain.setValueAtTime(0.0001, now);
        wg.gain.linearRampToValueAtTime(0.09, now + 0.06);
        wg.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
        whoosh.connect(wf);
        wf.connect(wg);
        wg.connect(this.masterGain);
        whoosh.start(now, Math.random() * 1.4, 0.20);
      }
    }
  }

  public playLatchToggle(locked: boolean): void {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    // Double metallic bolt slide + lock clack
    const tones = locked ? [380, 215] : [480, 740];
    tones.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t0 = now + idx * 0.055;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const lp = this.ctx.createBiquadFilter();
      osc.type = 'square';
      osc.frequency.setValueAtTime(f, t0);
      osc.frequency.exponentialRampToValueAtTime(f * (locked ? 0.65 : 1.18), t0 + 0.05);
      lp.type = 'lowpass';
      lp.frequency.value = 2100;
      gain.gain.setValueAtTime(0.08, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.065);
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.075);
    });
  }

  public playKeyChime(taking: boolean): void {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = taking ? [880, 1320] : [1180, 790];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t0 = now + idx * 0.065;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t0);
      gain.gain.setValueAtTime(0.055, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.24);
    });
  }

  /**
   * Plays a unique procedural unicorn voice (gentle whinny/nicker/melodic call + soft crystalline shimmer)
   * scaled by foal growth age (young foals sound higher & lighter) and attenuated by 3D distance.
   */
  public playUnicornVoice(
    voice: UnicornVoiceDNA,
    growthProgress: number,
    distance: number,
    kind: 'call' | 'court' | 'birth' = 'call',
  ): void {
    if (!this.enabled || distance > 85) return;
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const distAtt = Math.max(0.03, Math.pow(1 - distance / 85, 1.55));
    const foalShift = 1 + (1 - Math.max(0, Math.min(1, growthProgress))) * 0.56;
    const baseF = voice.basePitchHz * foalShift * (kind === 'birth' ? 1.18 : 1.0);
    const dur = voice.durationSec * (kind === 'birth' ? 1.2 : kind === 'court' ? 0.85 : 1.0);
    const vol = (kind === 'birth' ? 0.14 : kind === 'court' ? 0.085 : 0.105) * distAtt;

    // Harmonic rich equine voice (sawtooth + triangle blended through vocal formant bandpass)
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'triangle';

    // Gentle whinny/nicker pitch contour
    const peakF = baseF * voice.peakRatio;
    const endF = baseF * (voice.contour === 'nicker' ? 0.82 : voice.contour === 'melodic' ? 1.08 : 0.78);
    osc1.frequency.setValueAtTime(baseF * 0.92, now);
    osc2.frequency.setValueAtTime(baseF * 0.92 * 1.006, now);
    if (voice.contour === 'whinny') {
      osc1.frequency.exponentialRampToValueAtTime(peakF, now + dur * 0.24);
      osc1.frequency.exponentialRampToValueAtTime(peakF * 0.94, now + dur * 0.55);
      osc1.frequency.exponentialRampToValueAtTime(endF, now + dur);
      osc2.frequency.exponentialRampToValueAtTime(peakF * 1.005, now + dur * 0.24);
      osc2.frequency.exponentialRampToValueAtTime(endF * 0.996, now + dur);
    } else if (voice.contour === 'melodic') {
      osc1.frequency.exponentialRampToValueAtTime(peakF, now + dur * 0.35);
      osc1.frequency.exponentialRampToValueAtTime(endF, now + dur);
      osc2.frequency.exponentialRampToValueAtTime(peakF * 1.5, now + dur * 0.35);
      osc2.frequency.exponentialRampToValueAtTime(endF * 1.5, now + dur);
    } else if (voice.contour === 'nicker') {
      const nSteps = 5;
      for (let i = 1; i <= nSteps; i++) {
        const tf = now + (dur * i) / nSteps;
        const fStep = i % 2 === 1 ? baseF * 1.18 : baseF * 0.88;
        osc1.frequency.exponentialRampToValueAtTime(fStep, tf);
        osc2.frequency.exponentialRampToValueAtTime(fStep * 0.998, tf);
      }
    } else {
      osc1.frequency.exponentialRampToValueAtTime(peakF * 0.88, now + dur * 0.42);
      osc1.frequency.exponentialRampToValueAtTime(endF, now + dur);
      osc2.frequency.exponentialRampToValueAtTime(peakF * 0.88 * 1.004, now + dur * 0.42);
      osc2.frequency.exponentialRampToValueAtTime(endF, now + dur);
    }

    // Natural horse whinny vibrato
    const vib = this.ctx.createOscillator();
    const vibGain = this.ctx.createGain();
    vib.type = 'sine';
    vib.frequency.value = voice.vibratoHz * (kind === 'court' ? 1.15 : 1.0);
    vibGain.gain.value = baseF * voice.vibratoDepth * (voice.contour === 'nicker' ? 1.9 : 1.0);
    vib.connect(vibGain);
    vibGain.connect(osc1.frequency);
    vibGain.connect(osc2.frequency);

    const formant = this.ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(voice.formantFreqHz * (1 + (foalShift - 1) * 0.4), now);
    formant.Q.value = 3.2;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(vol, now + Math.min(0.09, dur * 0.16));
    env.gain.setValueAtTime(vol * 0.86, now + dur * 0.55);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur + 0.04);

    const g1 = this.ctx.createGain();
    const g2 = this.ctx.createGain();
    g1.gain.value = 0.65;
    g2.gain.value = voice.contour === 'melodic' ? 0.25 : 0.48;
    osc1.connect(g1).connect(formant);
    osc2.connect(g2).connect(formant);
    formant.connect(env).connect(this.masterGain);

    // Subtle breathy snort/air texture
    if (this.noiseBuffer && voice.breathiness > 0.02) {
      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      const nFlt = this.ctx.createBiquadFilter();
      nFlt.type = 'bandpass';
      nFlt.frequency.value = 1100 + foalShift * 260;
      nFlt.Q.value = 1.6;
      const nEnv = this.ctx.createGain();
      nEnv.gain.setValueAtTime(0.0001, now);
      nEnv.gain.exponentialRampToValueAtTime(vol * voice.breathiness * 2.1, now + 0.05);
      nEnv.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.85);
      nSrc.connect(nFlt).connect(nEnv).connect(this.masterGain);
      nSrc.start(now);
      nSrc.stop(now + dur + 0.05);
    }

    // Delicate crystalline unicorn shimmer overtone
    const shimmer = this.ctx.createOscillator();
    const shimGain = this.ctx.createGain();
    shimmer.type = 'sine';
    shimmer.frequency.setValueAtTime(voice.shimmerHz * (kind === 'birth' ? 1.25 : 1.0), now);
    shimmer.frequency.exponentialRampToValueAtTime(voice.shimmerHz * 1.12, now + dur);
    shimGain.gain.setValueAtTime(0.0001, now);
    shimGain.gain.exponentialRampToValueAtTime(vol * voice.shimmerMix * (kind === 'birth' ? 1.6 : 0.8), now + 0.08);
    shimGain.gain.exponentialRampToValueAtTime(0.0001, now + dur + 0.25);
    shimmer.connect(shimGain).connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    vib.start(now);
    shimmer.start(now);
    const stopT = now + dur + 0.28;
    osc1.stop(stopT);
    osc2.stop(stopT);
    vib.stop(stopT);
    shimmer.stop(stopT);
  }

  public playUnicornHoofStep(distance: number, intensity = 0.6): void {
    if (!this.enabled || distance > 42) return;
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const att = Math.max(0.02, Math.pow(1 - distance / 42, 1.8));
    const thud = this.ctx.createOscillator();
    const tGain = this.ctx.createGain();
    thud.type = 'triangle';
    const pitch = 95 + Math.random() * 28;
    thud.frequency.setValueAtTime(pitch, now);
    thud.frequency.exponentialRampToValueAtTime(42, now + 0.055);
    tGain.gain.setValueAtTime(0.065 * intensity * att, now);
    tGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    thud.connect(tGain).connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.075);
  }

  public dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
