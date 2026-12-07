import { CONFIG } from './config.js';

/** @typedef {keyof typeof CONFIG.AUDIO.TRACKS} TrackName */

/**
 * @typedef {{
 *   audio: HTMLAudioElement,
 *   candidates: readonly string[],
 *   candidateIndex: number,
 *   resolved: boolean,
 *   exhausted: boolean,
 *   unlocked: boolean,
 *   unlocking: boolean,
 * }} TrackEntry
 */

/** @type {AudioContext | null} */
let audioCtx = null;
/** @type {GainNode | null} */
let masterGain = null;
let muted = false;
let userUnlocked = false;
let sfxSilentPrimed = false;

/** @type {Map<TrackName, TrackEntry>} */
const trackEntries = new Map();
/** @type {TrackName | null} */
let activeTrackName = null;
let unlockListenersBound = false;
let tracksPreloaded = false;

/**
 * Creates or resumes the Web Audio API context cleanly on user interaction (iOS/Android safe).
 * @returns {AudioContext | null}
 */
export function initAudio() {
  if (typeof window === 'undefined') return null;

  const AudioCtx =
    window.AudioContext ||
    /** @type {typeof AudioContext | undefined} */ (
      /** @type {Record<string, unknown>} */ (window).webkitAudioContext
    );
  if (!AudioCtx) return null;

  userUnlocked = true;

  if (!audioCtx) {
    audioCtx = new AudioCtx();
    masterGain = audioCtx.createGain();
    masterGain.gain.setValueAtTime(
      muted ? 0 : CONFIG.AUDIO.MASTER_VOLUME,
      audioCtx.currentTime
    );
    masterGain.connect(audioCtx.destination);
  }

  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }

  // Prime hardware audio output with a 1-sample silent buffer for iOS Safari
  if (!sfxSilentPrimed && audioCtx && masterGain) {
    sfxSilentPrimed = true;
    try {
      const buffer = audioCtx.createBuffer(1, 1, 22050);
      const source = audioCtx.createBufferSource();
      source.buffer = buffer;
      source.connect(masterGain);
      source.start(0);
    } catch {
      // Ignore if AudioContext cannot start yet
    }
  }

  return audioCtx;
}

/**
 * Resolves the first existing .mp3 URL for a track (checks ./assets/audio/* then fallbacks).
 * @param {TrackName} trackName
 * @param {TrackEntry} entry
 */
async function resolveTrackSource(trackName, entry) {
  if (
    entry.resolved ||
    typeof fetch !== 'function' ||
    typeof window === 'undefined' ||
    window.location.protocol === 'file:'
  ) {
    entry.resolved = true;
    return;
  }

  for (let i = 0; i < entry.candidates.length; i++) {
    const url = entry.candidates[i];
    try {
      const res = await fetch(url, { method: 'HEAD' });
      const contentType = (
        res.headers.get('content-type') || ''
      ).toLowerCase();
      if (res.ok && !contentType.includes('text/html')) {
        entry.resolved = true;
        entry.candidateIndex = i;
        entry.exhausted = false;
        if (entry.audio.getAttribute('src') !== url) {
          const shouldResume = activeTrackName === trackName && !muted;
          entry.audio.src = url;
          entry.audio.preload = 'auto';
          entry.audio.load();
          if (shouldResume) {
            attemptTrackPlay(trackName, entry);
          }
        }
        return;
      }
    } catch {
      // Try next candidate URL
    }
  }

  entry.resolved = true;
}

/**
 * @param {TrackName} trackName
 * @returns {TrackEntry}
 */
function getOrCreateTrackEntry(trackName) {
  const existing = trackEntries.get(trackName);
  if (existing) return existing;

  const candidates = CONFIG.AUDIO.TRACKS[trackName];
  const settings = CONFIG.AUDIO.TRACK_SETTINGS[trackName];
  const audio = new Audio();
  audio.loop = settings.loop;
  audio.preload = 'auto';
  audio.muted = muted;
  audio.volume = muted ? 0 : settings.volume;
  if ('playsInline' in audio) {
    audio.playsInline = true;
  }
  audio.src = candidates[0];
  audio.load();

  /** @type {TrackEntry} */
  const entry = {
    audio,
    candidates,
    candidateIndex: 0,
    resolved: false,
    exhausted: false,
    unlocked: false,
    unlocking: false,
  };

  audio.addEventListener('error', () => {
    if (entry.candidateIndex + 1 < entry.candidates.length) {
      entry.candidateIndex += 1;
      audio.src = entry.candidates[entry.candidateIndex];
      audio.preload = 'auto';
      audio.load();
      if (activeTrackName === trackName && !muted) {
        attemptTrackPlay(trackName, entry);
      }
    } else {
      entry.exhausted = true;
      if (trackName === 'intro') {
        console.warn(
          'Erro ao tocar intro.mp3:',
          audio.error || 'Arquivo intro.mp3 não pôde ser carregado.'
        );
      }
    }
  });

  trackEntries.set(trackName, entry);
  void resolveTrackSource(trackName, entry);
  return entry;
}

/**
 * Stops and rewinds all tracks except an optional active track.
 * @param {TrackName | null} [exceptName]
 */
function stopOtherTracks(exceptName = null) {
  for (const [name, entry] of trackEntries.entries()) {
    if (name === exceptName) continue;
    const el = entry.audio;
    if (!el.paused || el.currentTime !== 0) {
      el.pause();
      try {
        el.currentTime = 0;
      } catch {
        // Ignore if media is not seekable yet
      }
    }
  }
}

function areAllTracksUnlocked() {
  for (const entry of trackEntries.values()) {
    if (!entry.unlocked && !entry.exhausted) return false;
  }
  return trackEntries.size > 0;
}

function detachUnlockListeners() {
  if (!unlockListenersBound || typeof window === 'undefined') return;
  unlockListenersBound = false;
  window.removeEventListener('pointerdown', handleFirstInteraction, true);
  window.removeEventListener('touchstart', handleFirstInteraction, true);
  window.removeEventListener('click', handleFirstInteraction, true);
  window.removeEventListener('keydown', handleFirstInteraction, true);
}

/**
 * Unlocks a single inactive Audio element inside a user gesture via muted play() + immediate pause().
 * @param {TrackName} trackName
 * @param {TrackEntry} entry
 */
function primeTrackInGesture(trackName, entry) {
  if (entry.unlocked || entry.unlocking || entry.exhausted) return;
  const el = entry.audio;
  const settings = CONFIG.AUDIO.TRACK_SETTINGS[trackName];

  entry.unlocking = true;
  el.muted = true;

  try {
    const playPromise = el.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          entry.unlocked = true;
          entry.unlocking = false;
          if (activeTrackName === trackName && !muted) {
            el.loop = settings.loop;
            el.muted = false;
            el.volume = settings.volume;
          } else {
            el.pause();
            try {
              el.currentTime = 0;
            } catch {
              // Ignore seek errors
            }
            el.muted = muted;
            el.volume = muted ? 0 : settings.volume;
          }
          if (areAllTracksUnlocked()) {
            detachUnlockListeners();
          }
        })
        .catch(() => {
          entry.unlocking = false;
          el.muted = muted;
        });
    } else {
      entry.unlocked = true;
      entry.unlocking = false;
      if (activeTrackName !== trackName || muted) {
        el.pause();
        try {
          el.currentTime = 0;
        } catch {
          // Ignore seek errors
        }
      }
      el.muted = muted;
    }
  } catch {
    entry.unlocking = false;
    el.muted = muted;
  }
}

function handleFirstInteraction() {
  initAudio();

  for (const [name, entry] of trackEntries.entries()) {
    if (name === activeTrackName && !muted) {
      if (entry.audio.paused) {
        attemptTrackPlay(name, entry);
      }
    } else if (!entry.unlocked) {
      primeTrackInGesture(name, entry);
    }
  }
}

function ensureUnlockListeners() {
  if (unlockListenersBound || typeof window === 'undefined') return;
  unlockListenersBound = true;
  window.addEventListener('pointerdown', handleFirstInteraction, {
    capture: true,
    passive: true,
  });
  window.addEventListener('touchstart', handleFirstInteraction, {
    capture: true,
    passive: true,
  });
  window.addEventListener('click', handleFirstInteraction, {
    capture: true,
    passive: true,
  });
  window.addEventListener('keydown', handleFirstInteraction, {
    capture: true,
    passive: true,
  });
}

/**
 * @param {TrackName} trackName
 * @param {TrackEntry} entry
 */
function attemptTrackPlay(trackName, entry) {
  if (entry.exhausted || muted || activeTrackName !== trackName) return;

  const el = entry.audio;
  const settings = CONFIG.AUDIO.TRACK_SETTINGS[trackName];
  el.loop = settings.loop;
  el.muted = muted;
  el.volume = muted ? 0 : settings.volume;

  try {
    const playPromise = el.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          entry.unlocked = true;
          if (activeTrackName !== trackName || muted) {
            el.pause();
            try {
              el.currentTime = 0;
            } catch {
              // Ignore seek errors
            }
            return;
          }
          if (areAllTracksUnlocked()) {
            detachUnlockListeners();
          }
        })
        .catch((err) => {
          if (trackName === 'intro') {
            console.warn('Erro ao tocar intro.mp3:', err);
          }
          if (activeTrackName === trackName && !muted && el.paused) {
            ensureUnlockListeners();
          }
        });
    } else {
      entry.unlocked = true;
      if (areAllTracksUnlocked()) {
        detachUnlockListeners();
      }
    }
  } catch (err) {
    if (trackName === 'intro') {
      console.warn('Erro ao tocar intro.mp3:', err);
    }
    ensureUnlockListeners();
  }
}

/**
 * Preloads and resolves all 6 music track sources without playing them.
 */
export function preloadMusicTracks() {
  if (tracksPreloaded || typeof window === 'undefined') return;
  tracksPreloaded = true;
  const names = /** @type {TrackName[]} */ (Object.keys(CONFIG.AUDIO.TRACKS));
  for (const name of names) {
    getOrCreateTrackEntry(name);
  }
  ensureUnlockListeners();
}

/**
 * Plays a single looping track exclusively. Never restarts if already playing.
 * @param {TrackName} trackName
 */
export function playTrack(trackName) {
  if (typeof window === 'undefined' || !CONFIG.AUDIO.TRACKS[trackName]) return;

  const previousTrack = activeTrackName;
  activeTrackName = trackName;

  stopOtherTracks(trackName);

  const entry = getOrCreateTrackEntry(trackName);
  const settings = CONFIG.AUDIO.TRACK_SETTINGS[trackName];

  if (entry.exhausted) {
    entry.exhausted = false;
    entry.candidateIndex = 0;
    entry.audio.src = entry.candidates[0];
    entry.audio.preload = 'auto';
    entry.audio.load();
  }

  entry.audio.loop = settings.loop;
  entry.audio.volume = muted ? 0 : settings.volume;

  if (previousTrack !== trackName) {
    try {
      entry.audio.currentTime = 0;
    } catch {
      // Ignore if media is not seekable yet
    }
  }

  if (muted) {
    entry.audio.muted = true;
    entry.audio.pause();
    return;
  }

  // Keep playing seamlessly if this track is already active and not paused
  if (previousTrack === trackName) {
    if (!entry.audio.paused) return;
    if (!settings.loop && entry.audio.ended) return;
  }

  attemptTrackPlay(trackName, entry);
}

/**
 * Immediately stops all active music tracks.
 */
export function stopAllMusic() {
  activeTrackName = null;
  stopOtherTracks(null);
}

export const stopAllTracks = stopAllMusic;

/**
 * Returns whether audio is currently muted.
 * @returns {boolean}
 */
export function isMuted() {
  return muted;
}

/**
 * Toggles mute state and updates both SFX gain and looping .mp3 music tracks.
 * @returns {boolean} New mute state
 */
export function toggleMute() {
  muted = !muted;
  if (audioCtx && masterGain) {
    const now = audioCtx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setTargetAtTime(
      muted ? 0 : CONFIG.AUDIO.MASTER_VOLUME,
      now,
      0.015
    );
  }

  for (const [name, entry] of trackEntries.entries()) {
    const settings = CONFIG.AUDIO.TRACK_SETTINGS[name];
    entry.audio.muted = muted;
    entry.audio.volume = muted ? 0 : settings.volume;
    if (muted && !entry.audio.paused) {
      entry.audio.pause();
    }
  }

  if (!muted && activeTrackName) {
    const activeEntry = trackEntries.get(activeTrackName);
    const activeSettings = CONFIG.AUDIO.TRACK_SETTINGS[activeTrackName];
    if (!activeEntry || activeSettings.loop || !activeEntry.audio.ended) {
      playTrack(activeTrackName);
    }
  }

  return muted;
}

/**
 * Helper to ensure a ready, unmuted AudioContext and masterGain node.
 * @returns {{ ctx: AudioContext, out: GainNode, now: number } | null}
 */
function getReadyAudio() {
  if (muted || !userUnlocked) return null;
  const ctx = initAudio();
  if (!ctx || !masterGain || ctx.state !== 'running') return null;
  return { ctx, out: masterGain, now: ctx.currentTime };
}

/**
 * Helper to play a clean shaped tone without clicks.
 * @param {AudioContext} ctx
 * @param {AudioNode} out
 * @param {Object} opts
 * @param {OscillatorType} opts.type
 * @param {number} opts.startTime
 * @param {number} opts.duration
 * @param {number} opts.freqStart
 * @param {number} [opts.freqEnd]
 * @param {number} opts.volume
 */
function playTone(
  ctx,
  out,
  { type, startTime, duration, freqStart, freqEnd, volume }
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, startTime);
  if (freqEnd !== undefined && freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, freqEnd),
      startTime + duration
    );
  }

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(
    volume,
    startTime + Math.min(0.012, duration * 0.25)
  );
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc.connect(gain);
  gain.connect(out);

  osc.start(startTime);
  osc.stop(startTime + duration + 0.02);
}

/**
 * Helper to play a short filtered noise burst (useful for bites/pops).
 * @param {AudioContext} ctx
 * @param {AudioNode} out
 * @param {number} startTime
 * @param {number} duration
 * @param {number} filterFreq
 * @param {number} volume
 */
function playNoiseBurst(ctx, out, startTime, duration, filterFreq, volume) {
  const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = Math.random() * 2 - 1;
  }

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(filterFreq, startTime);
  filter.Q.setValueAtTime(1.4, startTime);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, startTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(out);

  noise.start(startTime);
  noise.stop(startTime + duration + 0.01);
}

// 1. Clique de UI
export function playUiClick() {
  if (muted) return;
  const ctx = initAudio();
  if (!ctx || !masterGain) return;
  const out = masterGain;

  const trigger = () => {
    if (muted) return;
    playTone(ctx, out, {
      type: 'sine',
      startTime: ctx.currentTime,
      duration: 0.05,
      freqStart: 740,
      freqEnd: 380,
      volume: 0.14,
    });
  };

  if (ctx.state === 'running') {
    trigger();
  } else if (ctx.state === 'suspended') {
    ctx.resume().then(trigger).catch(() => {});
  }
}

// 2. Coletar Poder Intacta ("plim" brilhante/ascendente)
export function playCollectPower() {
  const ready = getReadyAudio();
  if (!ready) return;
  const { ctx, out, now } = ready;

  playTone(ctx, out, {
    type: 'sine',
    startTime: now,
    duration: 0.12,
    freqStart: 659.25, // E5
    freqEnd: 880, // A5
    volume: 0.15,
  });
  playTone(ctx, out, {
    type: 'triangle',
    startTime: now + 0.055,
    duration: 0.18,
    freqStart: 1046.5, // C6
    volume: 0.12,
  });
}

// 3. Poder Completo (Anel 100%)
export function playPowerReady() {
  const ready = getReadyAudio();
  if (!ready) return;
  const { ctx, out, now } = ready;

  playTone(ctx, out, {
    type: 'sine',
    startTime: now + 0.11,
    duration: 0.16,
    freqStart: 783.99, // G5
    volume: 0.1,
  });
  playTone(ctx, out, {
    type: 'sine',
    startTime: now + 0.18,
    duration: 0.24,
    freqStart: 1046.5, // C6
    volume: 0.12,
  });
}

// 4. Posicionar Escudo ("pop/thud" firme e suave na terra)
export function playPlaceShield() {
  const ready = getReadyAudio();
  if (!ready) return;
  const { ctx, out, now } = ready;

  playTone(ctx, out, {
    type: 'sine',
    startTime: now,
    duration: 0.12,
    freqStart: 195,
    freqEnd: 68,
    volume: 0.22,
  });
  playTone(ctx, out, {
    type: 'triangle',
    startTime: now,
    duration: 0.055,
    freqStart: 360,
    freqEnd: 160,
    volume: 0.1,
  });
}

// 5. Tentativa sem Poder ("Aumente seu poder Intacta")
export function playNoEnergy() {
  const ready = getReadyAudio();
  if (!ready) return;
  const { ctx, out, now } = ready;

  playTone(ctx, out, {
    type: 'triangle',
    startTime: now,
    duration: 0.075,
    freqStart: 220,
    freqEnd: 185,
    volume: 0.11,
  });
  playTone(ctx, out, {
    type: 'triangle',
    startTime: now + 0.065,
    duration: 0.095,
    freqStart: 175,
    freqEnd: 145,
    volume: 0.1,
  });
}

// 6. Disparo do Raio (pulso leve e discreto)
export function playShoot() {
  const ready = getReadyAudio();
  if (!ready) return;
  const { ctx, out, now } = ready;

  playTone(ctx, out, {
    type: 'sine',
    startTime: now,
    duration: 0.065,
    freqStart: 560,
    freqEnd: 290,
    volume: 0.05,
  });
}

// Acerto leve do raio (não letal)
export function playHit() {
  const ready = getReadyAudio();
  if (!ready) return;
  const { ctx, out, now } = ready;

  playTone(ctx, out, {
    type: 'triangle',
    startTime: now,
    duration: 0.045,
    freqStart: 260,
    freqEnd: 140,
    volume: 0.065,
  });
}

// 7. Lagarta Eliminada (por raios)
export function playCaterpillarDefeated() {
  const ready = getReadyAudio();
  if (!ready) return;
  const { ctx, out, now } = ready;

  playTone(ctx, out, {
    type: 'triangle',
    startTime: now,
    duration: 0.13,
    freqStart: 460,
    freqEnd: 150,
    volume: 0.13,
  });
  playNoiseBurst(ctx, out, now, 0.08, 950, 0.08);
}

// 8. Colisão Lagarta + Escudo (pisca-pisca / descarga protetora)
export function playSacrifice() {
  const ready = getReadyAudio();
  if (!ready) return;
  const { ctx, out, now } = ready;

  playTone(ctx, out, {
    type: 'sawtooth',
    startTime: now,
    duration: 0.11,
    freqStart: 380,
    freqEnd: 760,
    volume: 0.07,
  });
  playTone(ctx, out, {
    type: 'sine',
    startTime: now + 0.07,
    duration: 0.16,
    freqStart: 620,
    freqEnd: 210,
    volume: 0.14,
  });
  playNoiseBurst(ctx, out, now + 0.02, 0.12, 1400, 0.07);
}

// 9. Soja Comida (alerta/mordida breve quando um tile de soja é perdido)
export function playSoyLost() {
  const ready = getReadyAudio();
  if (!ready) return;
  const { ctx, out, now } = ready;

  playNoiseBurst(ctx, out, now, 0.09, 650, 0.11);
  playTone(ctx, out, {
    type: 'triangle',
    startTime: now,
    duration: 0.11,
    freqStart: 310,
    freqEnd: 220,
    volume: 0.14,
  });
  playTone(ctx, out, {
    type: 'triangle',
    startTime: now + 0.08,
    duration: 0.14,
    freqStart: 220,
    freqEnd: 165,
    volume: 0.12,
  });
}

// 10. Vitória (fanfarra/arpejo alegre)
export function playVictory() {
  const ready = getReadyAudio();
  if (!ready) return;
  const { ctx, out, now } = ready;

  const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
  notes.forEach((freq, idx) => {
    const start = now + idx * 0.095;
    const isLast = idx === notes.length - 1;
    playTone(ctx, out, {
      type: 'triangle',
      startTime: start,
      duration: isLast ? 0.55 : 0.18,
      freqStart: freq,
      volume: isLast ? 0.18 : 0.14,
    });
    if (isLast) {
      playTone(ctx, out, {
        type: 'sine',
        startTime: start,
        duration: 0.6,
        freqStart: freq * 1.5, // G6 shimmer
        volume: 0.07,
      });
    }
  });
}

// 11. Derrota (acorde descendente curto e suave)
export function playGameOver() {
  const ready = getReadyAudio();
  if (!ready) return;
  const { ctx, out, now } = ready;

  const notes = [329.63, 293.66, 261.63, 220.0]; // E4 D4 C4 A3
  notes.forEach((freq, idx) => {
    const start = now + idx * 0.13;
    const isLast = idx === notes.length - 1;
    playTone(ctx, out, {
      type: 'sine',
      startTime: start,
      duration: isLast ? 0.48 : 0.18,
      freqStart: freq,
      freqEnd: isLast ? freq * 0.96 : freq,
      volume: 0.14,
    });
  });
}

// 12. Alerta de Final Round (Boss Transition)
export function playBossTransition() {
  const ready = getReadyAudio();
  if (!ready) return;
  const { ctx, out, now } = ready;

  const notes = [293.66, 349.23, 440.0, 587.33]; // D4 F4 A4 D5
  notes.forEach((freq, idx) => {
    const start = now + idx * 0.1;
    const isLast = idx === notes.length - 1;
    playTone(ctx, out, {
      type: 'triangle',
      startTime: start,
      duration: isLast ? 0.55 : 0.16,
      freqStart: freq,
      volume: isLast ? 0.17 : 0.13,
    });
  });
}

// 13. Efeito 8-bit retrô na derrota da última lagarta do Boss (~2 segundos)
export function playBossLastDefeat() {
  const ready = getReadyAudio();
  if (!ready) return;
  const { ctx, out, now } = ready;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(2600, now);
  filter.connect(out);

  const stepFreqs = [980, 880, 790, 705, 625, 555, 490, 430, 375, 330];
  const stepSpacing = 0.135;

  stepFreqs.forEach((freq, idx) => {
    const start = now + idx * stepSpacing;
    const dur = 0.115;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, start);
    osc.frequency.linearRampToValueAtTime(freq * 1.07, start + dur * 0.25);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.68, start + dur);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.11, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    osc.connect(gain);
    gain.connect(filter);
    osc.start(start);
    osc.stop(start + dur + 0.015);
  });

  // Dois blips finais descendentes fechando a janela de 2 segundos
  const tailNotes = [
    { start: now + 1.42, dur: 0.2, freqStart: 270, freqEnd: 170 },
    { start: now + 1.66, dur: 0.28, freqStart: 215, freqEnd: 105 },
  ];

  for (const tail of tailNotes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(tail.freqStart, tail.start);
    osc.frequency.exponentialRampToValueAtTime(
      tail.freqEnd,
      tail.start + tail.dur
    );

    gain.gain.setValueAtTime(0.0001, tail.start);
    gain.gain.linearRampToValueAtTime(0.11, tail.start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, tail.start + tail.dur);

    osc.connect(gain);
    gain.connect(filter);
    osc.start(tail.start);
    osc.stop(tail.start + tail.dur + 0.015);
  }
}
