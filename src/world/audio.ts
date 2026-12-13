import type { AudioMix, WeatherPreset } from './types';

/**
 * 100% Procedural Web Audio API Himalayan Nature Soundscape.
 * Generates organic alpine wind gusts, Pushpawati glacial stream murmur,
 * melodic Himalayan birdsong (Whistling Thrush / Monal-inspired), and monsoon rainfall.
 */
export class HimalayanAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private streamGain: GainNode | null = null;
  private streamFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private birdGain: GainNode | null = null;
  private harpGain: GainNode | null = null;

  private isInitialized = false;
  private birdTimer: number | null = null;
  private currentWeather: WeatherPreset = 'sunny';
  private distanceToStream = 12;
  private mix: AudioMix = {
    enabled: false,
    master: 0.72,
    wind: 0.65,
    stream: 0.7,
    birds: 0.75,
    rain: 0.85,
  };

  private createNoiseBuffer(ctx: AudioContext, type: 'pink' | 'brown' | 'white', seconds = 4): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * seconds;
    const buffer = ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      if (type === 'white') {
        for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
      } else if (type === 'pink') {
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.05;
          b6 = white * 0.115926;
        }
      } else {
        // Brown noise
        let lastOut = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          data[i] = (lastOut + 0.02 * white) / 1.02;
          lastOut = data[i];
          data[i] *= 2.6;
        }
      }
    }
    return buffer;
  }

  private ensureInit(): void {
    if (this.isInitialized) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0;
    masterGain.connect(ctx.destination);
    this.masterGain = masterGain;

    const pinkBuf = this.createNoiseBuffer(ctx, 'pink', 5);
    const brownBuf = this.createNoiseBuffer(ctx, 'brown', 5);
    const whiteBuf = this.createNoiseBuffer(ctx, 'white', 4);

    // 1. Alpine Wind Layer (Pink noise through LFO-modulated bandpass filter)
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = pinkBuf;
    windSrc.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 340;
    windFilter.Q.value = 1.6;
    this.windFilter = windFilter;

    const windLfo = ctx.createOscillator();
    windLfo.type = 'sine';
    windLfo.frequency.value = 0.11;
    const windLfoGain = ctx.createGain();
    windLfoGain.gain.value = 160;
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windFilter.frequency);
    windLfo.start();

    const windGain = ctx.createGain();
    windGain.gain.value = 0.22;
    this.windGain = windGain;

    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(masterGain);
    windSrc.start();

    // 2. Pushpawati Glacial Stream Layer (Brown + filtered Pink water rush)
    const streamSrc = ctx.createBufferSource();
    streamSrc.buffer = brownBuf;
    streamSrc.loop = true;

    const streamFilter = ctx.createBiquadFilter();
    streamFilter.type = 'bandpass';
    streamFilter.frequency.value = 680;
    streamFilter.Q.value = 0.65;
    this.streamFilter = streamFilter;

    const streamBubbleSrc = ctx.createBufferSource();
    streamBubbleSrc.buffer = pinkBuf;
    streamBubbleSrc.loop = true;
    const bubbleFilter = ctx.createBiquadFilter();
    bubbleFilter.type = 'highpass';
    bubbleFilter.frequency.value = 1250;
    const bubbleGain = ctx.createGain();
    bubbleGain.gain.value = 0.28;

    const streamGain = ctx.createGain();
    streamGain.gain.value = 0.25;
    this.streamGain = streamGain;

    streamSrc.connect(streamFilter);
    streamFilter.connect(streamGain);
    streamBubbleSrc.connect(bubbleFilter);
    bubbleFilter.connect(bubbleGain);
    bubbleGain.connect(streamGain);
    streamGain.connect(masterGain);
    streamSrc.start();
    streamBubbleSrc.start();

    // 3. Alpine Monsoon Rain Layer (Filtered crisp white + pink wash)
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = whiteBuf;
    rainSrc.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 2200;
    rainFilter.Q.value = 0.55;

    const rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    this.rainGain = rainGain;

    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(masterGain);
    rainSrc.start();

    // 4. Birdsong Bus with subtle alpine canyon echo delay
    const birdGain = ctx.createGain();
    birdGain.gain.value = 0.26;
    const echoDelay = ctx.createDelay(1.0);
    echoDelay.delayTime.value = 0.27;
    const echoFeedback = ctx.createGain();
    echoFeedback.gain.value = 0.24;
    const echoFilter = ctx.createBiquadFilter();
    echoFilter.type = 'lowpass';
    echoFilter.frequency.value = 2600;

    birdGain.connect(masterGain);
    birdGain.connect(echoDelay);
    echoDelay.connect(echoFilter);
    echoFilter.connect(echoFeedback);
    echoFeedback.connect(echoDelay);
    echoFilter.connect(masterGain);
    this.birdGain = birdGain;

    // 5. Dedicated Himalayan Harp Bus (always crystalline even during Monsoon Rain)
    const harpGain = ctx.createGain();
    harpGain.gain.value = 0.42;
    const harpEcho = ctx.createDelay(1.0);
    harpEcho.delayTime.value = 0.32;
    const harpFeedback = ctx.createGain();
    harpFeedback.gain.value = 0.3;
    const harpFilter = ctx.createBiquadFilter();
    harpFilter.type = 'lowpass';
    harpFilter.frequency.value = 3200;

    harpGain.connect(masterGain);
    harpGain.connect(harpEcho);
    harpEcho.connect(harpFilter);
    harpFilter.connect(harpFeedback);
    harpFeedback.connect(harpEcho);
    harpFilter.connect(masterGain);
    this.harpGain = harpGain;

    this.isInitialized = true;
    this.scheduleNextBirdChirp();
  }

  private scheduleNextBirdChirp(): void {
    if (this.birdTimer !== null) window.clearTimeout(this.birdTimer);
    const delayMs = 2600 + Math.random() * 5200;
    this.birdTimer = window.setTimeout(() => {
      if (this.mix.enabled && this.mix.birds > 0.02 && this.currentWeather !== 'rain') {
        if (this.currentWeather === 'twilight') {
          this.triggerNightCricket();
        } else {
          this.triggerBirdPhrase();
        }
      }
      this.scheduleNextBirdChirp();
    }, delayMs);
  }

  private triggerNightCricket(): void {
    if (!this.ctx || !this.birdGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const panner = this.ctx.createStereoPanner();
    panner.pan.value = (Math.random() - 0.5) * 1.4;
    panner.connect(this.birdGain);

    for (let p = 0; p < 3; p++) {
      const start = now + p * 0.14;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 4150 + Math.random() * 240;
      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(0.028, start + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, start + 0.09);
      osc.connect(env);
      env.connect(panner);
      osc.start(start);
      osc.stop(start + 0.1);
    }
  }

  private triggerBirdPhrase(): void {
    if (!this.ctx || !this.birdGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Choose between two Himalayan bird calls: Blue Whistling Thrush or Alpine Accentor
    const isThrush = Math.random() > 0.45;
    const notes = isThrush
      ? [2150, 2680, 2420, 3120]
      : [3400, 3950, 3620];

    const panner = this.ctx.createStereoPanner();
    panner.pan.value = (Math.random() - 0.5) * 1.5;
    panner.connect(this.birdGain);

    let offset = 0;
    for (let i = 0; i < notes.length; i++) {
      const freq = notes[i] * (0.94 + Math.random() * 0.12);
      const dur = isThrush ? 0.16 + Math.random() * 0.1 : 0.08 + Math.random() * 0.05;

      const osc = this.ctx.createOscillator();
      osc.type = isThrush ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now + offset);
      osc.frequency.exponentialRampToValueAtTime(freq * (1.08 + Math.random() * 0.14), now + offset + dur * 0.6);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.92, now + offset + dur);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, now + offset);
      env.gain.linearRampToValueAtTime(0.11, now + offset + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);

      osc.connect(env);
      env.connect(panner);
      osc.start(now + offset);
      osc.stop(now + offset + dur + 0.02);

      offset += dur + 0.06 + Math.random() * 0.06;
    }
  }

  public playFlowerNote(speciesId: string, softBrush = false): void {
    if (!this.mix.enabled) return;
    this.ensureInit();
    if (!this.ctx || !this.harpGain || this.ctx.state !== 'running') return;

    // D-major pentatonic harmonic palette so any touched flowers form a dreamy melody
    const speciesChords: Record<string, number[]> = {
      'blue-poppy': [587.33, 880.0, 1174.66], // D5 - A5 - D6
      'brahma-kamal': [440.0, 659.25, 987.77], // A4 - E5 - B5
      cinquefoil: [523.25, 739.99, 1108.73], // C5 - F#5 - C#6 (lydian warmth)
      'drumstick-primula': [493.88, 739.99, 987.77], // B4 - F#5 - B5
      'alpine-anemone': [659.25, 880.0, 1318.51], // E5 - A5 - E6
      'alpine-rhododendron': [369.99, 587.33, 880.0], // F#4 - D5 - A5
    };
    const chord = speciesChords[speciesId] ?? [587.33, 880.0];
    const now = this.ctx.currentTime;
    const notesToPlay = softBrush
      ? [chord[Math.floor(Math.random() * chord.length)]]
      : chord;

    const panner = this.ctx.createStereoPanner();
    panner.pan.value = (Math.random() - 0.5) * 0.7;
    panner.connect(this.harpGain);

    notesToPlay.forEach((freq, idx) => {
      if (!this.ctx) return;
      const start = now + idx * 0.068;
      const dur = softBrush ? 0.75 : 1.55;

      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      // Gentle crystalline overtone
      const overtone = this.ctx.createOscillator();
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(freq * 2, start);

      const env = this.ctx.createGain();
      const peak = softBrush ? 0.05 : 0.095 / (1 + idx * 0.24);
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(peak, start + 0.014);
      env.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      const overEnv = this.ctx.createGain();
      overEnv.gain.setValueAtTime(0.0001, start);
      overEnv.gain.linearRampToValueAtTime(peak * 0.24, start + 0.01);
      overEnv.gain.exponentialRampToValueAtTime(0.0001, start + dur * 0.48);

      osc.connect(env);
      overtone.connect(overEnv);
      env.connect(panner);
      overEnv.connect(panner);

      osc.start(start);
      overtone.start(start);
      osc.stop(start + dur + 0.05);
      overtone.stop(start + dur * 0.5 + 0.05);
    });
  }

  public playTeleportChime(): void {
    if (!this.mix.enabled || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(528, now);
    osc.frequency.exponentialRampToValueAtTime(792, now + 0.18);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.06, now + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  private stepSide = 1;

  public playSoftStep(): void {
    if (!this.mix.enabled) return;
    this.ensureInit();
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    this.stepSide = -this.stepSide;

    const panner = this.ctx.createStereoPanner();
    panner.pan.value = this.stepSide * 0.18;
    panner.connect(this.masterGain);

    // 1. Soft warm alpine turf / trail heel impact
    const thumpOsc = this.ctx.createOscillator();
    thumpOsc.type = 'triangle';
    const baseFreq = 115 + Math.random() * 22;
    thumpOsc.frequency.setValueAtTime(baseFreq, now);
    thumpOsc.frequency.exponentialRampToValueAtTime(48, now + 0.065);

    const thumpEnv = this.ctx.createGain();
    thumpEnv.gain.setValueAtTime(0.0001, now);
    thumpEnv.gain.linearRampToValueAtTime(0.15, now + 0.012);
    thumpEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);

    thumpOsc.connect(thumpEnv);
    thumpEnv.connect(panner);
    thumpOsc.start(now);
    thumpOsc.stop(now + 0.085);

    // 2. Crisp meadow grass & alpine trail gravel swish
    const dur = 0.115;
    const bufLen = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      const t = i / bufLen;
      const envShape = Math.pow(Math.sin(t * Math.PI), 1.3);
      data[i] = (Math.random() * 2 - 1) * envShape;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1150 + Math.random() * 520;
    filter.Q.value = 0.95;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.115, now + 0.022);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(panner);
    src.start(now);
  }

  public playWishChime(): void {
    if (!this.mix.enabled) return;
    this.ensureInit();
    if (!this.ctx || !this.harpGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [440, 587.33, 880, 1174.66].forEach((freq, i) => {
      if (!this.ctx || !this.harpGain) return;
      const start = now + i * 0.09;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(0.085, start + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, start + 1.45);
      osc.connect(env);
      env.connect(this.harpGain);
      osc.start(start);
      osc.stop(start + 1.5);
    });
  }

  public updateMix(nextMix: AudioMix): void {
    this.mix = { ...nextMix };
    if (this.mix.enabled) {
      this.ensureInit();
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    }
    this.applyGains();
  }

  public setWeather(preset: WeatherPreset): void {
    this.currentWeather = preset;
    this.applyGains();
  }

  public setDistanceToStream(distMeters: number): void {
    this.distanceToStream = Math.max(0, distMeters);
    this.applyGains();
  }

  private applyGains(): void {
    if (!this.ctx || !this.masterGain || !this.windGain || !this.streamGain || !this.rainGain || !this.birdGain || !this.harpGain || !this.windFilter || !this.streamFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    const tau = 0.25;

    const targetMaster = this.mix.enabled ? this.mix.master : 0;
    this.masterGain.gain.setTargetAtTime(targetMaster, now, tau);

    // Weather-responsive wind timbre & gain
    const windMult =
      this.currentWeather === 'rain'
        ? 1.55
        : this.currentWeather === 'mist'
          ? 1.1
          : this.currentWeather === 'twilight'
            ? 0.55
            : this.currentWeather === 'golden'
              ? 0.65
              : 0.85;
    const windFreq =
      this.currentWeather === 'rain' ? 540 : this.currentWeather === 'mist' ? 390 : 280;
    this.windGain.gain.setTargetAtTime(this.mix.wind * 0.24 * windMult, now, 0.5);
    this.windFilter.frequency.setTargetAtTime(windFreq, now, 0.8);

    // Distance-attenuated Pushpawati glacial stream (louder near bridge/banks, gentler on high ridge)
    const streamProximity = 1 / (1 + Math.pow(this.distanceToStream / 14, 1.55));
    const streamTarget = this.mix.stream * (0.08 + 0.38 * streamProximity);
    this.streamGain.gain.setTargetAtTime(streamTarget, now, 0.35);
    this.streamFilter.frequency.setTargetAtTime(520 + streamProximity * 480, now, 0.35);

    // Monsoon rain crossfade
    const rainTarget = this.currentWeather === 'rain' ? this.mix.rain * 0.28 : 0;
    this.rainGain.gain.setTargetAtTime(rainTarget, now, 0.6);

    // Birdsong softens during mist/twilight and pauses in heavy rain
    const birdWeatherMult =
      this.currentWeather === 'rain'
        ? 0
        : this.currentWeather === 'mist'
          ? 0.55
          : this.currentWeather === 'twilight'
            ? 0.65
            : this.currentWeather === 'golden'
              ? 0.85
              : 1.0;
    this.birdGain.gain.setTargetAtTime(this.mix.birds * 0.36 * birdWeatherMult, now, 0.4);

    // Harp stays luminous in every weather condition
    const harpLevel = Math.max(0.18, this.mix.birds) * 0.52;
    this.harpGain.gain.setTargetAtTime(harpLevel, now, 0.25);
  }

  public dispose(): void {
    if (this.birdTimer !== null) {
      window.clearTimeout(this.birdTimer);
      this.birdTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.isInitialized = false;
  }
}
