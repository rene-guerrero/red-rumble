// Procedural music + sound effects for Red Rumble (Web Audio only, no assets).
//
//   initAudio()                 create/resume the AudioContext (call from a user gesture)
//   playMusic('title'|'battle'|'boss'|'forest'|'desert'|'snow'|'forest-boss'|'desert-boss'|'snow-boss')
//                               crossfade to a looping track; unknown names fall back to
//                               'battle' (or 'boss' when the name ends in '-boss')
//   stopMusic()
//   playJingle('victory'|'gameover'|'levelup')   one-shot stinger, ducks the loop
//   playSfx(name, { dur })      short effect (see SFX below); stopSfx('charge')
//   setMuted(bool) / toggleMute() / isMuted()    persisted in localStorage
//   setMusicVolume(0..1) / setSfxVolume(0..1)   player volume (settings.js persists it)
//
// Music runs on a look-ahead scheduler (setInterval + AudioContext time).

const STORE_KEY = 'rr-muted';
const MASTER_VOL = 0.8;
const MUSIC_VOL = 0.5;
const SFX_VOL = 1.0;
const JINGLE_VOL = 0.8;
const FADE = 0.6; // crossfade seconds
const TICK_MS = 40;
const AHEAD = 0.18; // seconds scheduled in advance

// ---------------------------------------------------------------------------
// Note helpers
// ---------------------------------------------------------------------------
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function midi(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error('bad note ' + name);
  return 12 * (+m[3] + 1) + SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
const mhz = (m) => 440 * 2 ** ((m - 69) / 12);
const hz = (name) => mhz(midi(name));

// "C5 - . E5 ..." : 16 tokens per bar (16th notes). '-' sustains, '.' rests.
function parseBar(str) {
  const tok = str.trim().split(/\s+/);
  if (tok.length !== 16) throw new Error(`bar needs 16 steps, got ${tok.length}: ${str}`);
  const out = [];
  let cur = null;
  tok.forEach((k, i) => {
    if (k === '-') { if (cur) cur.len++; }
    else if (k === '.') cur = null;
    else out.push((cur = { step: i, len: 1, m: midi(k) }));
  });
  return out;
}

// chord symbol -> bass root (E2..D#3) + four arp tones around octave 4
function chord(sym) {
  const m = /^([A-G][#b]?)(maj7|m7|m|7)?$/.exec(sym);
  if (!m) throw new Error('bad chord ' + sym);
  const pc = midi(m[1] + '0') % 12;
  const q = m[2] || '';
  const third = q === 'm' || q === 'm7' ? 3 : 4;
  const top = q === 'maj7' ? 11 : q === '7' || q === 'm7' ? 10 : 12;
  const base = 60 + pc;
  return { root: 40 + ((pc + 8) % 12), tones: [base, base + third, base + 7, base + top] };
}

// bass patterns: [step, lengthInSteps, semitoneOffset]
const BASS = {
  easy: [[0, 4, 0], [6, 2, 0], [8, 4, 7], [14, 2, 0]],
  bounce: [[0, 2, 0], [3, 1, 0], [4, 2, 12], [8, 2, 0], [11, 1, 7], [12, 2, 12], [14, 2, 7]],
  root5: [[0, 3, 0], [4, 2, 7], [6, 2, 7], [8, 3, 0], [12, 2, 7], [14, 2, 12]],
  sparse: [[0, 6, 0], [8, 2, 0], [10, 4, 7]],
  drive: [[0, 1.5, 0], [2, 1.5, 0], [4, 1.5, 12], [6, 1.5, 0], [8, 1.5, 0], [10, 1.5, 0], [12, 1.5, 12], [14, 1.5, 7]],
  stomp: [[0, 2.5, 0], [3, 2.5, 0], [6, 2, 12], [8, 2.5, 0], [11, 2.5, 0], [14, 2, 7]],
  pulse: [[0, 4, 0], [6, 2, 7], [8, 4, 0], [12, 2, 7], [14, 2, 12]],
  oud: [[0, 3, 0], [3, 1, 0], [4, 2, 12], [6, 2, 7], [8, 3, 0], [12, 2, 7], [14, 2, 12]],
  oud2: [[0, 2, 0], [2, 2, 0], [6, 2, 7], [8, 2, 0], [10, 2, 12], [12, 2, 7], [14, 2, 0]],
  trot: [[0, 2, 0], [2, 2, 7], [4, 2, 12], [6, 2, 7], [8, 2, 0], [10, 2, 7], [12, 2, 12], [14, 2, 7]],
};
// arp patterns: [step, chordToneIndex]
const ARP = {
  gentle: [[2, 1], [4, 2], [6, 1], [10, 1], [12, 2], [14, 3]],
  off: [[2, 1], [6, 2], [10, 1], [14, 3]],
  run: [[0, 0], [2, 1], [4, 2], [6, 1], [8, 3], [10, 2], [12, 1], [14, 2]],
  stab: [[0, 0], [3, 2], [6, 1], [8, 0], [11, 2], [14, 3]],
  harp: [[0, 0], [2, 1], [4, 2], [6, 3], [8, 2], [10, 1], [12, 2], [14, 1]],
  box: [[0, 0], [2, 2], [3, 3], [4, 1], [6, 2], [8, 0], [10, 2], [11, 3], [12, 1], [14, 2]],
  ice: [[0, 3], [2, 2], [3, 3], [6, 2], [8, 3], [10, 2], [11, 3], [14, 1]],
};

// ---------------------------------------------------------------------------
// Tunes (all original). Drums: x = hit, o = soft hit, . = rest
// ---------------------------------------------------------------------------
const TRACKS = {
  // F major, 92 BPM, light swing: relaxed and friendly
  title: {
    bpm: 92, swing: 0.1, lead: 'triangle', leadGain: 0.2, cutoff: 3200, arp: 'sine', arpGain: 0.07,
    order: ['A', 'B'],
    sections: {
      A: {
        chords: ['F', 'Dm7', 'Bb', 'C7', 'F', 'Am', 'Bbmaj7', 'C7'],
        bass: 'easy', arp: 'gentle',
        kick: 'x.......x.......', snare: '....o.......o...', hat: '..o...o...o...o.',
        lead: [
          'A4 - C5 - F5 - - - E5 - C5 - A4 - - -',
          'F4 - A4 - D5 - - - C5 - A4 - F4 - - -',
          'D5 - - F5 - - D5 - Bb4 - - - D5 - - -',
          'E5 - - G5 - - E5 - C5 - - - . . . .',
          'A4 - C5 - F5 - - - G5 - A5 - G5 - F5 -',
          'E5 - - - C5 - A4 - C5 - - - E5 - - -',
          'D5 - - F5 - - Bb5 - A5 - G5 - F5 - D5 -',
          'G5 - - E5 - - C5 - D5 - E5 - - - . .',
        ],
      },
      B: {
        chords: ['Bb', 'C', 'Am', 'Dm', 'Bb', 'C', 'F', 'C7'],
        bass: 'easy', arp: 'gentle',
        kick: 'x.......x.....o.', snare: '....o.......o...', hat: 'o.o.o.o.o.o.o.o.',
        lead: [
          'D5 - - - F5 - D5 - Bb4 - - - . . D5 -',
          'E5 - - - G5 - E5 - C5 - - - . . E5 -',
          'C5 - E5 - A5 - - - G5 - E5 - C5 - - -',
          'D5 - F5 - A5 - - - F5 - - - D5 - - -',
          'Bb4 - D5 - F5 - - D5 - - Bb4 - D5 - - -',
          'C5 - E5 - G5 - - E5 - - C5 - E5 - - -',
          'F5 - - - A5 - - - C6 - - A5 - - F5 -',
          'G5 - - - E5 - - - C5 - D5 - E5 - G5 -',
        ],
      },
    },
  },

  // G major, 132 BPM, shuffled: bouncy main hook, an answer section and a breakdown
  battle: {
    bpm: 132, swing: 0.12, lead: 'square', leadGain: 0.085, cutoff: 2600, arp: 'triangle', arpGain: 0.07,
    order: ['A', 'A2', 'B', 'A', 'C', 'B'],
    sections: {
      A: {
        chords: ['G', 'G', 'C', 'D', 'G', 'Em', 'Am', 'D'],
        bass: 'bounce', arp: 'off',
        kick: 'x.......x.....x.', snare: '....x.......x...', hat: '..x...x...x...x.',
        fill: { snare: '....x.......x.xx' },
        lead: [
          'G4 . B4 . D5 . B4 D5 - . G5 . D5 . . .',
          'E5 . D5 . B4 . G4 B4 - . D5 - - - . .',
          'E5 . G5 . E5 . C5 E5 - . G5 . E5 . . .',
          'F#5 . A5 . F#5 . D5 A5 - - - - . . D5 .',
          'G5 - . D5 - . B4 . G5 - . D5 - . B4 .',
          'E5 - . B4 - . G4 . E5 - . G5 - . B5 .',
          'A5 . G5 . E5 . C5 . A4 . C5 . E5 - - .',
          'D5 . F#5 . A5 . . . D6 - - - . . . .',
        ],
      },
      B: {
        chords: ['C', 'G', 'Am', 'D', 'C', 'G', 'A7', 'D7'],
        bass: 'root5', arp: 'run',
        kick: 'x.....x.x.......', snare: '....x.......x...', hat: 'x.o.x.o.x.o.x.o.',
        fill: { snare: '....x.....x.x.xx', kick: 'x.....x.x...x...' },
        lead: [
          'E5 - - - G5 - E5 - C5 - - . E5 . G5 .',
          'D5 - - - G5 - D5 - B4 - - . D5 . G5 .',
          'C5 - - - E5 - A5 - - . G5 . E5 . C5 .',
          'D5 - F#5 - A5 - - - . . A5 . F#5 . D5 .',
          'E5 . E5 . G5 - - . C6 - - . G5 - - .',
          'D5 . D5 . G5 - - . B5 - - . G5 - - .',
          'C#5 . E5 . G5 . A5 . G5 . E5 . C#5 - - .',
          'D5 . F#5 . A5 . C6 . A5 - F#5 - D5 - . .',
        ],
      },
      C: {
        chords: ['Em', 'Em', 'C', 'C', 'Am', 'Am', 'D', 'D'],
        bass: 'sparse', arp: 'run',
        kick: 'x.....x...x.....', snare: '....o.......o...', hat: '..x...x...x...x.',
        fill: { snare: 'o...o...o.o.xxxx', kick: 'x...x...x...x...' },
        lead: [
          'B4 . . . . . E5 . B4 . . . . . . .',
          '. . . . G5 . E5 . B4 . . . . . . .',
          'C5 . . . . . E5 . C5 . . . . . . .',
          '. . . . G5 . E5 . C5 . . . E5 . G5 .',
          'A4 . . . . . C5 . E5 . . . . . . .',
          '. . . . A5 . E5 . C5 . . . . . . .',
          'D5 . F#5 . A5 . . . D5 . F#5 . A5 . . .',
          'D5 . F#5 . A5 . D6 . F#5 . A5 . D6 - - -',
        ],
      },
    },
  },

  // D minor, 160 BPM, straight: tense and driving but still cartoony
  boss: {
    bpm: 160, swing: 0, lead: 'sawtooth', leadGain: 0.085, cutoff: 2200, arp: 'square', arpGain: 0.03,
    order: ['A', 'A2', 'B', 'A', 'B'],
    sections: {
      A: {
        chords: ['Dm', 'Dm', 'Bb', 'A7', 'Dm', 'Dm', 'Gm', 'A7'],
        bass: 'drive', arp: 'stab',
        kick: 'x..x..x.x..x..x.', snare: '....x.......x...', hat: 'x.o.x.o.x.o.x.o.',
        fill: { snare: '....x.......xxxx' },
        lead: [
          'D5 . D5 . F5 . D5 . A5 - . G#5 . A5 . .',
          'F5 . E5 . D5 . C#5 . D5 - - - . . A4 .',
          'Bb4 . Bb4 . D5 . Bb4 . F5 - . E5 . F5 . .',
          'E5 . C#5 . A4 . C#5 . E5 . G5 . E5 - - .',
          'D5 . D5 . F5 . D5 . A5 - . G#5 . A5 . .',
          'D6 . C6 . A5 . F5 . A5 - - - . . D5 .',
          'G5 . Bb5 . G5 . D5 . G5 . Bb5 . D6 - - .',
          'C#6 . A5 . G5 . E5 . C#5 . E5 . A5 - - -',
        ],
      },
      B: {
        chords: ['Gm', 'Dm', 'Eb', 'A7', 'Gm', 'Dm', 'Bb', 'A7'],
        bass: 'stomp', arp: 'run',
        kick: 'x.....x.x.....x.', snare: '....x.......x..o', hat: 'xoxoxoxoxoxoxoxo',
        fill: { snare: 'x...x...x.x.xxxx' },
        lead: [
          'G5 - - - Bb5 - - - A5 - G5 - D5 - - -',
          'F5 - - - A5 - - - G5 - F5 - D5 - - -',
          'Eb5 - G5 - Bb5 - G5 - Eb5 - G5 - Bb5 - Eb6 -',
          'C#6 - - - A5 - - - E5 . E5 . E5 . E5 .',
          'G5 . G5 Bb5 - . G5 . D6 - - - Bb5 - G5 -',
          'F5 . F5 A5 - . F5 . D6 - - - A5 - F5 -',
          'Bb5 . A5 . Bb5 . D6 . F6 - - - D6 - Bb5 -',
          'A5 . G#5 . A5 . C#6 . E6 - - - . . . .',
        ],
      },
    },
  },
};
// second pass of the main sections: same tune, busier backing
TRACKS.battle.sections.A2 = { ...TRACKS.battle.sections.A, arp: 'run', hat: 'x.o.x.o.x.o.x.o.', kick: 'x.....x.x.....x.' };
TRACKS.boss.sections.A2 = { ...TRACKS.boss.sections.A, arp: 'run', hat: 'xoxoxoxoxoxoxoxo' };

// --- zone battle themes ----------------------------------------------------
// Optional per-track voice options (see scheduleStep):
//   leadStyle 'flute'|'reed', leadQ, leadOct (quiet octave-down double), vib (cents),
//   bassStyle 'pluck', bassGain, arpLen, kit 'wood'|'darbuka', snF, pad { oct, g }, tr (transpose)
//   leadStyle 'bell' (FM celesta), kit 'sleigh', arpOct / bassOct (semitones), wind (noise bed gain),
//   ost { pat (ARP name), oct, g } (high ostinato on the chord tones)

// Whisper Forest: D dorian, 104 BPM, light swing. Breathy flute lead, harp arpeggios,
// plucked bass, hand drum + woodblock + shaker, soft drone pad. Calm but uneasy.
TRACKS.forest = {
  bpm: 104, swing: 0.08, lead: 'triangle', leadStyle: 'flute', leadGain: 0.17, cutoff: 2400, vib: 9,
  arp: 'triangle', arpGain: 0.075, arpLen: 3, bassStyle: 'pluck', bassGain: 0.3,
  kit: 'wood', pad: { oct: 0, g: 0.016 },
  order: ['A', 'A2', 'B', 'A2', 'B'],
  sections: {
    A: {
      chords: ['Dm', 'G', 'Dm', 'Am', 'Dm', 'G', 'C', 'Am'],
      bass: 'sparse', arp: 'gentle',
      kick: 'x.....o.x...o...', snare: '....x..o....x.o.', hat: '..o...o...o...o.',
      lead: [
        'D5 - - - F5 - A5 - - - G5 - F5 - E5 -',
        'D5 - - - B4 - - - . . G4 - B4 - D5 -',
        'F5 - - - A5 - C6 - - - A5 - F5 - - -',
        'E5 - - - - - C5 - A4 - - - . . . .',
        'D5 - - - F5 - A5 - - - G5 - F5 - E5 -',
        'D5 - - - G5 - B5 - - - A5 - G5 - - -',
        'E5 - - G5 - - E5 - C5 - - - E5 - G5 -',
        'A5 - - - - - E5 - C5 - - - . . . .',
      ],
    },
    B: {
      chords: ['F', 'C', 'G', 'Dm', 'F', 'C', 'Em', 'Am'],
      bass: 'pulse', arp: 'harp',
      kick: 'x..o..x.x.....o.', snare: '..x...x..x..x...', hat: 'o.x.o.x.o.x.o.x.',
      fill: { snare: '..x...x..x..x.xx' },
      lead: [
        'A5 - - - C6 - A5 - F5 - - - . . A5 -',
        'G5 - - - C6 - G5 - E5 - - - . . G5 -',
        'B5 - - A5 - - G5 - D5 - - - G5 - B5 -',
        'A5 - - - - - F5 - D5 - - - - - . .',
        'F5 - A5 - C6 - - - A5 - F5 - C5 - - -',
        'E5 - G5 - C6 - - - G5 - E5 - C5 - - -',
        'B4 - E5 - G5 - - - B5 - - - G5 - E5 -',
        'E5 - - - C5 - - - A4 - - - - - . .',
      ],
    },
  },
};
TRACKS.forest.sections.A2 = { ...TRACKS.forest.sections.A, bass: 'pulse', arp: 'harp', hat: 'o.x.o.x.o.x.o.x.' };

// Sunscorch Desert: D Phrygian dominant (D Eb F# G A Bb C), 118 BPM, straight.
// Nasal reed lead with grace-note bends, plucked oud bass, darbuka (maqsum in A, saidi in B),
// high shimmer pad.
TRACKS.desert = {
  bpm: 118, swing: 0, lead: 'sawtooth', leadStyle: 'reed', leadGain: 0.06, cutoff: 1500, leadQ: 3, vib: 14,
  arp: 'triangle', arpGain: 0.055, arpLen: 2, bassStyle: 'pluck', bassGain: 0.34,
  kit: 'darbuka', snF: 3000, pad: { oct: 12, g: 0.014 },
  order: ['A', 'A2', 'B', 'A2', 'B'],
  sections: {
    A: {
      chords: ['D', 'D', 'Eb', 'D', 'Gm', 'Cm', 'Eb', 'D'],
      bass: 'oud', arp: 'off',
      kick: 'x.......x.......', snare: '..x...x.....x...', hat: '....o.....o...o.',
      fill: { snare: '..x...x.....x.xx' },
      lead: [
        'D5 - Eb5 D5 F#5 - Eb5 - D5 - - - A4 - D5 -',
        'F#5 - G5 F#5 Eb5 - D5 - Eb5 - - - . . . .',
        'G5 - Bb5 - A5 G5 F#5 - G5 - - - Eb5 - G5 -',
        'F#5 - Eb5 - D5 - - - - - . . A4 C5 D5 Eb5',
        'G5 - - A5 Bb5 - A5 - G5 - - - D5 - G5 -',
        'Eb5 - - F#5 G5 - Eb5 - C5 - - - Eb5 - G5 -',
        'Bb5 - A5 G5 F#5 - Eb5 - G5 - F#5 Eb5 D5 - Eb5 -',
        'D5 - - - - - . . A4 - C5 - D5 - . .',
      ],
    },
    B: {
      chords: ['Gm', 'D', 'Cm', 'D', 'Gm', 'Eb', 'Cm', 'D'],
      bass: 'oud2', arp: 'stab',
      kick: 'x.x.....x.......', snare: '......x.....x...', hat: '....o.....o...oo',
      fill: { snare: '......x...x.xxxx', kick: 'x.x.....x...x...' },
      lead: [
        'D6 - - - C6 Bb5 A5 - Bb5 - - - G5 - - -',
        'A5 - - - G5 F#5 Eb5 - F#5 - - - D5 - - -',
        'C6 - Bb5 - A5 - G5 - Eb5 - G5 - C6 - - -',
        'A5 - - - - - F#5 - A5 - . . D5 Eb5 F#5 A5',
        'Bb5 - A5 Bb5 D6 - Bb5 - G5 - - - Bb5 - D6 -',
        'Eb6 - - - D6 C6 Bb5 - G5 - - - Bb5 - - -',
        'C6 - Bb5 A5 G5 - F#5 - Eb5 - F#5 G5 A5 - Bb5 -',
        'A5 - G5 F#5 Eb5 - D5 - - - - - . . . .',
      ],
    },
  },
};
TRACKS.desert.sections.A2 = { ...TRACKS.desert.sections.A, arp: 'run', hat: 'o...o.o.o.o...o.' };

// Boss variants: same tunes a tone higher and faster, driving bass, busy percussion,
// lead doubled an octave down, B section first.
TRACKS['forest-boss'] = {
  ...TRACKS.forest, bpm: 132, swing: 0.04, tr: 2, leadOct: 0.4, leadGain: 0.15, cutoff: 2800, arpLen: 1.5, pad: null,
  order: ['B', 'A', 'B', 'A2'],
  sections: {
    A: { ...TRACKS.forest.sections.A, bass: 'drive', arp: 'run',
      kick: 'x..x..x.x..x..x.', snare: '....x..x....x.x.', hat: 'x.o.x.o.x.o.x.o.', fill: { snare: '....x..x..x.xxxx' } },
    A2: { ...TRACKS.forest.sections.A, bass: 'drive', arp: 'run',
      kick: 'x..x..x.x..x..x.', snare: '..x.x..x..x.x.x.', hat: 'xoxoxoxoxoxoxoxo', fill: { snare: 'x...x...x.x.xxxx' } },
    B: { ...TRACKS.forest.sections.B, bass: 'stomp', arp: 'run',
      kick: 'x.....x.x..x..x.', snare: '..x.x.x..x..x...', hat: 'xoxoxoxoxoxoxoxo', fill: { snare: '..x.x.x..x.xxxxx' } },
  },
};
TRACKS['desert-boss'] = {
  ...TRACKS.desert, bpm: 140, tr: 2, leadOct: 0.45, cutoff: 1700, arpGain: 0.045, arpLen: 1.5,
  order: ['B', 'A', 'B', 'A2'],
  sections: {
    A: { ...TRACKS.desert.sections.A, bass: 'drive', arp: 'stab',
      kick: 'x.x.....x.x.....', snare: '....x.x.....x.x.', hat: '..o...oo..o...o.', fill: { snare: '....x.x...x.xxxx' } },
    A2: { ...TRACKS.desert.sections.A, bass: 'drive', arp: 'run',
      kick: 'x.x...x.x.x...x.', snare: '....x.x.....x.x.', hat: 'o.oo..o.o.oo..o.', fill: { snare: 'x...x...x.x.xxxx' } },
    B: { ...TRACKS.desert.sections.B, bass: 'stomp', arp: 'run',
      kick: 'x.x...x.x.....x.', snare: '....x.....x.x...', hat: 'o.o.o.oooo.o.ooo', fill: { snare: '....x.x.x.x.xxxx' } },
  },
};

// Snowpeak: D natural minor (E natural over Bb = Lydian colour), 124 BPM, straight.
// FM celesta lead, music-box arpeggios an octave up, deep pad + wind bed, pizzicato bass,
// soft kick, woody snare, sleigh bells.
TRACKS.snow = {
  bpm: 124, swing: 0, lead: 'sine', leadStyle: 'bell', leadGain: 0.19, cutoff: 5200,
  arp: 'triangle', arpGain: 0.042, arpLen: 2.5, arpOct: 12, bassStyle: 'pluck', bassGain: 0.32,
  kit: 'sleigh', snF: 1400, pad: { oct: -12, g: 0.034 }, wind: 0.04,
  order: ['A', 'A2', 'B', 'A2', 'B'],
  sections: {
    A: {
      chords: ['Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'Gm', 'Am'],
      bass: 'root5', arp: 'gentle',
      kick: 'x.......x.....o.', snare: '....x.......x...', hat: 'x.o.x.o.x.o.x.o.',
      lead: [
        'D5 - A5 - - - F5 - E5 - F5 - A5 - - -',
        'D6 - - - Bb5 - E6 - D6 - - - Bb5 - A5 -',
        'C6 - A5 - F5 - A5 - C6 - - - A5 - F5 -',
        'G5 - - - E5 - G5 - C6 - - - . . E5 G5',
        'D5 - A5 - - - F5 - E5 - F5 - A5 - D6 -',
        'F6 - - - E6 - D6 - Bb5 - - - D6 - E6 -',
        'D6 - Bb5 - G5 - Bb5 - D6 - - - C6 - Bb5 -',
        'A5 - - - E5 - G5 - A5 - - - . . . .',
      ],
    },
    B: {
      chords: ['Bb', 'C', 'F', 'Dm', 'Bb', 'C', 'Am', 'Am'],
      bass: 'trot', arp: 'harp',
      kick: 'x.....x.x.......', snare: '....x.......x..o', hat: 'x.oox.oox.oox.oo',
      fill: { snare: '....x.....x.x.xx' },
      lead: [
        'F5 - Bb5 - D6 - - - E6 - D6 - Bb5 - - -',
        'E6 - - - C6 - G5 - C6 - - - E6 - G6 -',
        'F6 - - - C6 - A5 - C6 - F6 - - - A5 -',
        'D6 - - - A5 - F5 - D5 - - - . . A5 -',
        'Bb5 - D6 - F6 - - - E6 - D6 - Bb5 - D6 -',
        'C6 - E6 - G6 - - - E6 - C6 - G5 - C6 -',
        'A5 - C6 - E6 - - - C6 - A5 - E5 - A5 -',
        'E5 - G5 - A5 - C6 - E6 - - - - - . .',
      ],
    },
  },
};
TRACKS.snow.sections.A2 = { ...TRACKS.snow.sections.A, bass: 'trot', arp: 'box', hat: 'x.oox.oox.oox.oo', kick: 'x.....x.x.....o.' };

// Snowpeak boss: same tune in E minor at 140 BPM, driving bass an octave down, busy kit,
// lead doubled an octave below, icy two-octave-up ostinato, B section first.
TRACKS['snow-boss'] = {
  ...TRACKS.snow, bpm: 140, tr: 2, leadOct: 0.5, leadGain: 0.17, bassOct: -12, bassGain: 0.36,
  arpGain: 0.036, arpLen: 1.5, wind: 0.05, ost: { pat: 'ice', oct: 24, g: 0.026 },
  order: ['B', 'A', 'B', 'A2'],
  sections: {
    A: { ...TRACKS.snow.sections.A, bass: 'drive', arp: 'run',
      kick: 'x..x..x.x..x..x.', snare: '....x.......x..o', hat: 'x.oox.oox.oox.oo', fill: { snare: '....x.....x.xxxx' } },
    A2: { ...TRACKS.snow.sections.A, bass: 'drive', arp: 'box',
      kick: 'x..x..x.x..x..x.', snare: '....x..o....x.o.', hat: 'xoxoxoxoxoxoxoxo', fill: { snare: 'x...x...x.x.xxxx' } },
    B: { ...TRACKS.snow.sections.B, bass: 'stomp', arp: 'run',
      kick: 'x.....x.x..x..x.', snare: '....x.......x.o.', hat: 'xoxoxoxoxoxoxoxo', fill: { snare: '....x.x.x.x.xxxx' } },
  },
};

function compileSection(sec, def) {
  const bars = sec.chords.length;
  const steps = Array.from({ length: bars * 16 }, () => []);
  sec.lead.forEach((bar, b) => {
    for (const ev of parseBar(bar)) steps[b * 16 + ev.step].push({ v: 'lead', m: ev.m, len: ev.len });
  });
  sec.chords.forEach((sym, b) => {
    const c = chord(sym);
    if (def.pad) steps[b * 16].push({ v: 'pad', m: c.tones[0], m5: c.tones[2] });
    for (const [s, len, off] of BASS[sec.bass]) steps[b * 16 + s].push({ v: 'bass', m: c.root + off, len });
    for (const [s, idx] of ARP[sec.arp]) steps[b * 16 + s].push({ v: 'arp', m: c.tones[idx], len: def.arpLen || 1.5 });
    if (def.ost) for (const [s, idx] of ARP[def.ost.pat]) steps[b * 16 + s].push({ v: 'ost', m: c.tones[idx] + def.ost.oct });
    for (const k of ['kick', 'snare', 'hat']) {
      const pat = (b === bars - 1 && sec.fill && sec.fill[k]) || sec[k];
      if (pat.length !== 16) throw new Error('drum pattern needs 16 steps: ' + pat);
      for (let i = 0; i < 16; i++) if (pat[i] !== '.') steps[b * 16 + i].push({ v: k, g: pat[i] === 'x' ? 1 : 0.45 });
    }
  });
  return steps;
}
for (const def of Object.values(TRACKS)) {
  def.compiled = {};
  for (const [k, sec] of Object.entries(def.sections)) def.compiled[k] = compileSection(sec, def);
}
export const __tracks = TRACKS; // for offline sanity checks

// ---------------------------------------------------------------------------
// Context / graph
// ---------------------------------------------------------------------------
let ctx = null;
let master, musicBus, sfxBus, jingleBus, noiseBuf;
let timer = null;
let player = null;
let muted = false;
try { muted = localStorage.getItem(STORE_KEY) === '1'; } catch { /* storage unavailable */ }
// player volume (settings screen), 0..1; music also carries the jingles
let musicVol = 1, sfxVol = 1;
let musicUser, sfxUser;

const quiet = (p) => { if (p && p.catch) p.catch(() => {}); };

function sync() {
  if (!ctx) return;
  const silent = muted || (musicVol <= 0 && sfxVol <= 0);
  const run = !silent && !document.hidden;
  master.gain.value = silent ? 0 : MASTER_VOL;
  musicUser.gain.value = musicVol * musicVol; // squared: the slider feels linear to the ear
  sfxUser.gain.value = sfxVol * sfxVol;
  if (run) {
    if (ctx.state !== 'running') quiet(ctx.resume());
    if (!timer) timer = setInterval(tick, TICK_MS);
  } else {
    if (ctx.state === 'running') quiet(ctx.suspend());
    clearInterval(timer);
    timer = null;
  }
}

export function initAudio() {
  if (ctx) { sync(); return true; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC({ latencyHint: 'interactive' });
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -12;
  comp.ratio.value = 6;
  comp.connect(ctx.destination);
  master = ctx.createGain();
  master.connect(comp);
  const bus = (v, to = master) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  musicUser = bus(1);
  sfxUser = bus(1);
  musicBus = bus(MUSIC_VOL, musicUser);
  sfxBus = bus(SFX_VOL, sfxUser);
  jingleBus = bus(JINGLE_VOL, musicUser);

  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  // iOS unlock: play one silent sample inside the gesture
  const s = ctx.createBufferSource();
  s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
  s.connect(ctx.destination);
  s.start(0);

  document.addEventListener('visibilitychange', sync);
  // any later gesture re-resumes a context the browser suspended/interrupted
  const poke = () => { if (ctx.state !== 'running' && !muted && !document.hidden) sync(); };
  for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) {
    window.addEventListener(ev, poke, { capture: true, passive: true });
  }
  sync();
  return true;
}

export const isMuted = () => muted;
export function setMuted(m) {
  muted = !!m;
  try { localStorage.setItem(STORE_KEY, muted ? '1' : '0'); } catch { /* ignore */ }
  sync();
  return muted;
}
export const toggleMute = () => setMuted(!muted);
const vol01 = (v) => Math.max(0, Math.min(1, +v || 0));
/** music + jingle volume, 0..1 (not persisted here; settings.js owns that) */
export function setMusicVolume(v) { musicVol = vol01(v); sync(); }
/** sound effects volume, 0..1 */
export function setSfxVolume(v) { sfxVol = vol01(v); sync(); }
export const getMusicVolume = () => musicVol;
export const getSfxVolume = () => sfxVol;

// ---------------------------------------------------------------------------
// Voices: every note is osc/noise -> gain, stopped and disconnected when done
// ---------------------------------------------------------------------------
let pj = 1; // pitch factor: set only while a sound effect is being built (random wobble for 'vary' effects)
function tone(dest, t, f, dur, type, g, opt) {
  const o = ctx.createOscillator();
  const a = ctx.createGain();
  o.type = type;
  f *= pj;
  o.frequency.setValueAtTime(f, t);
  if (opt && opt.to) o.frequency.exponentialRampToValueAtTime(opt.to * pj, t + (opt.glide || dur));
  const at = Math.min((opt && opt.attack) || 0.004, dur * 0.5);
  let end = t + dur;
  a.gain.setValueAtTime(0, t);
  a.gain.linearRampToValueAtTime(g, t + at);
  if (opt && opt.hold) {
    // organ-like: hold, then a short release
    a.gain.setValueAtTime(g, end);
    end += 0.05;
    a.gain.linearRampToValueAtTime(0, end);
  } else {
    a.gain.exponentialRampToValueAtTime(0.001, end);
  }
  const vib = opt && opt.vib; // shared LFO (cents) -> this note's detune
  if (vib) vib.connect(o.detune);
  o.connect(a);
  a.connect(dest);
  o.start(t);
  o.stop(end + 0.02);
  o.onended = () => {
    o.disconnect(); a.disconnect();
    if (vib) { try { vib.disconnect(o.detune); } catch { /* player already torn down */ } }
  };
  return { o, a };
}

// filt: { type, f, to, q } or null (feed a shared filter instead)
function noise(dest, t, dur, g, filt) {
  const s = ctx.createBufferSource();
  const a = ctx.createGain();
  s.buffer = noiseBuf;
  a.gain.setValueAtTime(g, t);
  a.gain.exponentialRampToValueAtTime(0.001, t + dur);
  let f = null;
  if (filt) {
    f = ctx.createBiquadFilter();
    f.type = filt.type;
    f.frequency.setValueAtTime(filt.f * pj, t);
    if (filt.to) f.frequency.exponentialRampToValueAtTime(filt.to * pj, t + dur);
    f.Q.value = filt.q || 0.8;
    s.connect(f);
    f.connect(a);
  } else s.connect(a);
  a.connect(dest);
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur + 0.02);
  s.onended = () => { s.disconnect(); a.disconnect(); if (f) f.disconnect(); };
}

const kick = (dest, t, g) => tone(dest, t, 150, 0.16, 'sine', 0.7 * g, { to: 45, glide: 0.09, attack: 0.002 });

// ---------------------------------------------------------------------------
// Music player + look-ahead scheduler
// ---------------------------------------------------------------------------
function startPlayer(name) {
  const def = TRACKS[name];
  const t = ctx.currentTime;
  const stepDur = 60 / def.bpm / 4;
  const mk = (type, f, q) => {
    const n = ctx.createBiquadFilter();
    n.type = type; n.frequency.value = f; n.Q.value = q;
    return n;
  };
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.linearRampToValueAtTime(1, t + FADE);
  out.connect(musicBus);
  // lead: lowpass + a quiet dotted-eighth echo
  const leadF = mk('lowpass', def.cutoff, def.leadQ || 0.7);
  const send = ctx.createGain(); send.gain.value = 0.2;
  const delay = ctx.createDelay(1); delay.delayTime.value = stepDur * 3;
  const fb = ctx.createGain(); fb.gain.value = 0.25;
  leadF.connect(out);
  leadF.connect(send); send.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(out);
  const hatF = mk('highpass', 7000, 0.7); hatF.connect(out);
  const snF = mk('bandpass', def.snF || 1900, 0.6); snF.connect(out);
  const nodes = [out, leadF, send, delay, fb, hatF, snF];
  // one shared vibrato LFO per track (flute / reed leads)
  let lfo = null, vib = null;
  if (def.vib) {
    lfo = ctx.createOscillator(); lfo.frequency.value = 5.4;
    vib = ctx.createGain(); vib.gain.value = def.vib;
    lfo.connect(vib); lfo.start(t);
    nodes.push(lfo, vib);
  }
  // wind bed: looped noise through a slowly sweeping, slowly swelling bandpass
  let wind = null;
  if (def.wind) {
    const ws = ctx.createBufferSource(); ws.buffer = noiseBuf; ws.loop = true;
    const wf = mk('bandpass', 520, 1.4);
    const wg = ctx.createGain(); wg.gain.value = def.wind;
    const wl = ctx.createOscillator(); wl.frequency.value = 0.11;
    const wd = ctx.createGain(); wd.gain.value = 240;
    const wa = ctx.createGain(); wa.gain.value = def.wind * 0.5;
    wl.connect(wd); wd.connect(wf.frequency); wl.connect(wa); wa.connect(wg.gain);
    ws.connect(wf); wf.connect(wg); wg.connect(out);
    ws.start(t); wl.start(t);
    wind = [ws, wl];
    nodes.push(ws, wf, wg, wl, wd, wa);
  }
  return { name, def, stepDur, out, leadF, hatF, snF, lfo, vib, wind, nodes, oi: 0, step: 0, next: t + 0.08 };
}

function fadeOut(p) {
  const t = ctx.currentTime;
  p.out.gain.cancelScheduledValues(t);
  p.out.gain.setValueAtTime(p.out.gain.value, t);
  p.out.gain.linearRampToValueAtTime(0, t + FADE);
  if (p.lfo) { try { p.lfo.stop(t + FADE + 0.5); } catch { /* already stopped */ } }
  for (const s of p.wind || []) { try { s.stop(t + FADE + 0.5); } catch { /* already stopped */ } }
  setTimeout(() => { for (const n of p.nodes) n.disconnect(); }, (FADE + 0.6) * 1000);
}

// --- zone-theme voices (flute / reed leads, plucked bass, hand percussion, pad) ---
function leadVoice(p, t, f, len) {
  const { def, stepDur } = p;
  const dur = Math.max(0.05, len * stepDur * 0.88);
  const g = def.leadGain;
  if (def.leadStyle === 'flute') {
    // soft attack + vibrato + a tiny breath chiff
    tone(p.leadF, t, f, dur, def.lead, g, { hold: true, attack: 0.035, vib: p.vib });
    noise(p.leadF, t, 0.045, 0.03, null);
  } else if (def.leadStyle === 'reed') {
    // nasal saw through the resonant lowpass; longer notes scoop up from a semitone below
    const o = { hold: true, attack: 0.012, vib: p.vib };
    if (len >= 2) tone(p.leadF, t, f * 0.9439, dur, def.lead, g, { ...o, to: f, glide: 0.045 });
    else tone(p.leadF, t, f, dur, def.lead, g, o);
  } else if (def.leadStyle === 'bell') {
    // celesta: sine carrier with a fast-decaying FM shimmer (ratio 4), ringing past the note
    const ring = Math.min(1.1, Math.max(0.3, len * stepDur * 1.7));
    const c = tone(p.leadF, t, f, ring, def.lead, g, { attack: 0.003 });
    const mo = ctx.createOscillator(), mg = ctx.createGain();
    mo.frequency.value = f * 4;
    mg.gain.setValueAtTime(f * 1.4, t);
    mg.gain.exponentialRampToValueAtTime(f * 0.05, t + 0.22);
    mo.connect(mg); mg.connect(c.o.frequency);
    mo.start(t); mo.stop(t + ring + 0.02);
    mo.onended = () => { mo.disconnect(); mg.disconnect(); };
    if (def.leadOct) tone(p.leadF, t, f / 2, ring, 'triangle', g * def.leadOct, { attack: 0.003 });
    return;
  } else {
    tone(p.leadF, t, f, dur, def.lead, g, { hold: true, attack: 0.008 });
  }
  if (def.leadOct) tone(p.leadF, t, f / 2, dur, 'square', g * def.leadOct, { hold: true, attack: 0.008 });
}

function bassVoice(p, t, f, len) {
  const { def, stepDur } = p;
  const g = def.bassGain || 0.3;
  if (def.bassStyle === 'pluck') {
    tone(p.out, t, f, Math.max(0.18, len * stepDur * 1.5), 'triangle', g * 1.15);
    tone(p.out, t, f * 2, 0.07, 'square', 0.022); // string twang
  } else {
    tone(p.out, t, f, len * stepDur * 0.9, 'triangle', g, { hold: true, attack: 0.006 });
  }
}

// kick / snare / hat slots re-voiced per kit
function percVoice(p, t, v, g) {
  const kit = p.def.kit;
  if (kit === 'wood') {
    if (v === 'kick') tone(p.out, t, 118, 0.2, 'sine', 0.55 * g, { to: 62, glide: 0.12, attack: 0.002 }); // hand drum
    else if (v === 'snare') { // woodblock: accents high, ghost notes low
      const f = g >= 1 ? 920 : 690;
      tone(p.out, t, f, 0.055, 'triangle', 0.2 * g, { attack: 0.001 });
      tone(p.out, t, f * 2.4, 0.03, 'sine', 0.07 * g, { attack: 0.001 });
    } else noise(p.hatF, t, 0.05, 0.12 * g, null); // shaker
  } else if (kit === 'darbuka') {
    if (v === 'kick') tone(p.out, t, 175, 0.22, 'sine', 0.65 * g, { to: 68, glide: 0.08, attack: 0.002 }); // doum
    else if (v === 'snare') { // tek: bright rim crack
      noise(p.snF, t, 0.05, 0.5 * g, null);
      tone(p.out, t, 540, 0.05, 'triangle', 0.13 * g, { to: 380, attack: 0.001 });
    } else { // ka + a touch of riq jingle
      noise(p.snF, t, 0.028, 0.2 * g, null);
      noise(p.hatF, t, 0.06, 0.09 * g, null);
    }
  } else if (kit === 'sleigh') {
    if (v === 'kick') tone(p.out, t, 105, 0.2, 'sine', 0.5 * g, { to: 48, glide: 0.11, attack: 0.003 }); // soft kick
    else if (v === 'snare') { // woody snare: block knock + a short band of noise
      tone(p.out, t, 330, 0.07, 'triangle', 0.22 * g, { to: 210, attack: 0.001 });
      noise(p.snF, t, 0.07, 0.3 * g, null);
    } else { // sleigh bells: bright noise tick, accents add a metallic ping
      noise(p.hatF, t, g >= 1 ? 0.07 : 0.035, 0.13 * g, null);
      if (g >= 1) tone(p.hatF, t, 7900, 0.07, 'square', 0.02, { attack: 0.001 });
    }
  } else if (v === 'kick') kick(p.out, t, g);
  else if (v === 'snare') noise(p.snF, t, 0.11, 0.55 * g, null);
  else noise(p.hatF, t, 0.035, 0.22 * g, null);
}

// one bar of quiet sines: root + fifth, plus a slightly detuned octave for a slow shimmer
function padVoice(p, t, m, m5) {
  const { oct, g } = p.def.pad;
  const dur = p.stepDur * 16 - 0.06;
  const o = { hold: true, attack: 0.35 };
  const f = mhz(m + oct);
  tone(p.out, t, f, dur, 'sine', g, o);
  tone(p.out, t, mhz(m5 + oct), dur, 'sine', g * 0.8, o);
  tone(p.out, t, f * 2 * 1.004, dur, 'sine', g * 0.6, o);
}

function scheduleStep(p, t0) {
  const { def, stepDur } = p;
  const steps = def.compiled[def.order[p.oi]];
  const t = t0 + (p.step % 2 ? def.swing * stepDur : 0);
  const tr = def.tr || 0;
  for (const ev of steps[p.step]) {
    switch (ev.v) {
      case 'lead': leadVoice(p, t, mhz(ev.m + tr), ev.len); break;
      case 'bass': bassVoice(p, t, mhz(ev.m + tr + (def.bassOct || 0)), ev.len); break;
      case 'arp': tone(p.out, t, mhz(ev.m + tr + (def.arpOct || 0)), ev.len * stepDur, def.arp, def.arpGain); break;
      case 'ost': tone(p.out, t, mhz(ev.m + tr), stepDur * 1.3, 'sine', def.ost.g, { attack: 0.002 }); break;
      case 'pad': padVoice(p, t, ev.m + tr, ev.m5 + tr); break;
      default: percVoice(p, t, ev.v, ev.g);
    }
  }
  if (++p.step >= steps.length) { p.step = 0; p.oi = (p.oi + 1) % def.order.length; }
  p.next = t0 + stepDur;
}

function tick() {
  const p = player;
  if (!p || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  if (p.next < now - 0.1) p.next = now + 0.03; // timer was starved: don't burst-play the backlog
  while (p.next < now + AHEAD) scheduleStep(p, p.next);
}

export function playMusic(name) {
  // unknown zone tracks fall back to the generic themes
  if (!Object.hasOwn(TRACKS, name)) name = /-boss$/.test(String(name)) ? 'boss' : 'battle';
  if (!ctx && !initAudio()) return;
  if (player && player.name === name) return;
  if (player) fadeOut(player);
  player = startPlayer(name);
}

export function stopMusic() {
  if (!ctx || !player) return;
  fadeOut(player);
  player = null;
}

// ---------------------------------------------------------------------------
// Jingles: scheduled in one go on the audio clock; the loop is ducked meanwhile
// ---------------------------------------------------------------------------
const JINGLES = {
  // gentle G major chime, 126 BPM, ~2.9 s: soft mallet notes (triangle, slow attack, ringing out)
  // over a quiet sine bass; no drums
  victory: {
    dur: 2.9, duck: 0,
    play(t, d) {
      const b = 60 / 126;
      const L = (n, at, len, g = 0.07) => tone(d, t + at * b, hz(n), len * b * 1.6, 'triangle', g, { attack: 0.02 });
      const B = (n, at, len) => tone(d, t + at * b, hz(n), len * b * 0.95, 'sine', 0.1, { hold: true, attack: 0.04 });
      L('D5', 0, 0.5); L('G5', 0.5, 0.5); L('B5', 1, 1);
      L('G5', 2, 1); L('A5', 3, 1);
      L('D5', 4, 1.3, 0.04); L('G5', 4, 1.3, 0.04); L('B5', 4, 1.3, 0.05);
      B('G3', 0, 2); B('C4', 2, 1); B('D4', 3, 1); B('G3', 4, 2);
    },
  },
  // tumbling A-minor fall with a droopy slide and a thud, ~2.4 s
  gameover: {
    dur: 2.6, duck: 0,
    play(t, d) {
      const b = 0.5;
      const L = (n, at, len, opt) => tone(d, t + at * b, hz(n), len * b, 'square', 0.1, { hold: true, ...opt });
      L('G5', 0, 0.22); L('E5', 0.25, 0.22); L('C5', 0.5, 0.22); L('A4', 0.75, 0.22);
      L('F4', 1, 0.75);
      L('E4', 2, 1.5, { to: hz('E3') });
      tone(d, t + 2 * b, hz('E3'), 1.5 * b, 'triangle', 0.2, { hold: true, to: hz('E2') });
      kick(d, t + 3.75 * b, 1.2);
      tone(d, t + 3.75 * b, hz('E2'), 0.5, 'triangle', 0.4);
      noise(d, t + 3.75 * b, 0.15, 0.2, { type: 'lowpass', f: 500 });
    },
  },
  // D major sparkle, ~1 s
  levelup: {
    dur: 1.0, duck: 0.2,
    play(t, d) {
      ['D5', 'F#5', 'A5', 'D6', 'F#6'].forEach((n, i) => {
        tone(d, t + i * 0.065, hz(n), 0.16, 'square', 0.07);
        tone(d, t + i * 0.065, hz(n), 0.2, 'sine', 0.15);
      });
      tone(d, t + 0.33, hz('A6'), 0.6, 'sine', 0.16);
      tone(d, t + 0.33, hz('D6'), 0.6, 'triangle', 0.14);
    },
  },
};

export function playJingle(name) {
  const j = JINGLES[name];
  if (!j || !ctx || muted) return;
  const t = ctx.currentTime;
  const g = musicBus.gain;
  g.cancelScheduledValues(t);
  g.setTargetAtTime(MUSIC_VOL * j.duck, t, 0.02);
  g.setTargetAtTime(MUSIC_VOL, t + 0.06 + j.dur, 0.15);
  j.play(t + 0.06, jingleBus);
}

// ---------------------------------------------------------------------------
// Sound effects. { dur, max (simultaneous), gap (min seconds between starts) }
// ---------------------------------------------------------------------------
const N = (d, t, dur, g, type, f, to) => noise(d, t, dur, g, { type, f, to });
const SFX = {
  punch: { dur: 0.1, vary: true, play(t, d) {
    tone(d, t, 190, 0.1, 'sine', 0.6, { to: 60 });
    N(d, t, 0.05, 0.45, 'bandpass', 1100);
  } },
  crit: { dur: 0.2, play(t, d) {
    tone(d, t, 230, 0.2, 'sine', 0.8, { to: 40 });
    tone(d, t, 900, 0.08, 'square', 0.12, { to: 300 });
    N(d, t, 0.13, 0.5, 'highpass', 1500);
  } },
  // parry: a bright metal ring on top of the reflect whoosh
  clang: { dur: 0.35, play(t, d) {
    tone(d, t, 1320, 0.3, 'triangle', 0.18, { to: 1250 });
    tone(d, t, 1985, 0.22, 'sine', 0.1, { to: 1900 });
    N(d, t, 0.04, 0.35, 'highpass', 3000);
  } },
  bounce: { dur: 0.22, play(t, d) {
    tone(d, t, 210, 0.13, 'triangle', 0.45, { to: 620 });
    tone(d, t + 0.1, 620, 0.12, 'triangle', 0.25, { to: 420 });
  } },
  jump: { dur: 0.15, play(t, d) {
    tone(d, t, 300, 0.11, 'sine', 0.18, { to: 640 });
    N(d, t, 0.14, 0.16, 'bandpass', 600, 2600);
  } },
  // o.step: semitones up (the perfect streak climbs the scale, so a long streak sounds like it's building)
  perfect: { dur: 0.45, play(t, d, _dur, o) {
    const k = 2 ** ((o.step || 0) / 12);
    tone(d, t, hz('G6') * k, 0.1, 'sine', 0.2);
    tone(d, t + 0.06, hz('C7') * k, 0.25, 'sine', 0.2);
    tone(d, t + 0.12, hz('G7') * k, 0.3, 'sine', 0.1);
    if ((o.step || 0) >= 8) tone(d, t + 0.18, hz('C7') * k * 2, 0.22, 'square', 0.05); // the top of the streak gets an extra sparkle note
  } },
  // a picked-up coin: a bright two-note blip (o.step lifts it a little per coin, so a pile rings up)
  coin: { dur: 0.12, gap: 0.03, max: 4, play(t, d, _dur, o) {
    const k = 2 ** ((o.step || 0) / 12);
    tone(d, t, hz('B5') * k, 0.05, 'square', 0.07);
    tone(d, t + 0.045, hz('E6') * k, 0.08, 'square', 0.07);
  } },
  good: { dur: 0.16, play(t, d) {
    tone(d, t, hz('A5'), 0.07, 'triangle', 0.25);
    tone(d, t + 0.07, hz('D6'), 0.09, 'triangle', 0.25);
  } },
  miss: { dur: 0.2, play(t, d) {
    tone(d, t, 125, 0.18, 'square', 0.13, { to: 80, hold: true });
    N(d, t, 0.1, 0.3, 'lowpass', 400);
  } },
  hurt: { dur: 0.2, vary: true, play(t, d) {
    tone(d, t, 950, 0.14, 'sine', 0.3, { to: 330 });
    tone(d, t + 0.02, 150, 0.14, 'sine', 0.6, { to: 50 });
  } },
  enemyHit: { dur: 0.1, vary: true, play(t, d) {
    tone(d, t, 340, 0.09, 'sine', 0.3, { to: 140 });
    N(d, t, 0.09, 0.45, 'lowpass', 800, 200);
  } },
  enemyDie: { dur: 0.3, play(t, d) {
    tone(d, t, 480, 0.07, 'sine', 0.4, { to: 1400 });
    tone(d, t + 0.07, 1300, 0.2, 'sine', 0.2, { to: 200 });
    N(d, t + 0.05, 0.22, 0.25, 'highpass', 2000);
  } },
  slimeHop: { dur: 0.1, gap: 0.08, vary: true, play(t, d) {
    tone(d, t, 140, 0.09, 'sine', 0.25, { to: 310 });
    N(d, t, 0.05, 0.14, 'bandpass', 500);
  } },
  // rising tone; pass { dur } and/or call stopSfx('charge')
  charge: { dur: 1.1, max: 1, stoppable: true, play(t, d, dur) {
    return [
      tone(d, t, 200, dur, 'triangle', 0.14, { to: 800, hold: true, attack: 0.05 }),
      tone(d, t, 403, dur, 'square', 0.025, { to: 1612, hold: true, attack: 0.05 }),
    ];
  } },
  shoot: { dur: 0.18, vary: true, play(t, d) {
    tone(d, t, 900, 0.16, 'square', 0.13, { to: 200 });
    N(d, t, 0.05, 0.2, 'highpass', 3000);
  } },
  reflect: { dur: 0.2, play(t, d) {
    tone(d, t, 500, 0.1, 'triangle', 0.3, { to: 1500 });
    tone(d, t + 0.05, 2000, 0.15, 'sine', 0.14);
  } },
  slam: { dur: 0.45, max: 1, play(t, d) {
    tone(d, t, 110, 0.42, 'sine', 0.9, { to: 30, glide: 0.25 });
    N(d, t, 0.32, 0.6, 'lowpass', 350, 80);
  } },
  menu: { dur: 0.05, play(t, d) {
    tone(d, t, 660, 0.045, 'sine', 0.16, { to: 880 });
  } },
  // the ground growls far away (the house on the title screen): overlapping swells of low noise, a sub
  // tone that sags, a couple of dull knocks and a faint rattle of jars. o.gain 0..1 = how strong it is
  rumble: { dur: 1.4, max: 1, play(t, d, _dur, o) {
    const g = Math.max(0.05, Math.min(1, o.gain ?? 1));
    [[0, 0.5], [0.22, 0.85], [0.5, 0.7], [0.78, 0.45], [1.0, 0.25]].forEach(([at, k]) => N(d, t + at, 0.5, 0.8 * g * k, 'lowpass', 190, 70));
    tone(d, t, 52, 1.35, 'sine', 0.6 * g, { to: 36, glide: 1.2, attack: 0.3 });
    tone(d, t, 79, 1.2, 'triangle', 0.16 * g, { to: 55, glide: 1.0, attack: 0.35 });
    N(d, t + 0.18, 0.2, 0.3 * g, 'lowpass', 320, 110);
    N(d, t + 0.52, 0.16, 0.22 * g, 'lowpass', 280, 100);
    if (g > 0.4) [0.24, 0.33, 0.47, 0.6, 0.71].forEach((at, i) => N(d, t + at, 0.03, 0.035 * g, 'bandpass', 2600 + i * 240));
  } },
  heal: { dur: 0.45, max: 1, play(t, d) {
    ['C5', 'E5', 'G5'].forEach((n, i) => tone(d, t + i * 0.06, hz(n), 0.3, 'sine', 0.16));
  } },

  // ---- variety pack: monster voices, signature moves, passives ----
  // a monster winds up (the default telegraph, so monsters never use Miro's charge beep): a low rising growl
  windup: { dur: 0.7, max: 1, play(t, d) {
    trem(d, t, 85, 150, 0.65, 'sawtooth', 0.09, 14, 700);
    N(d, t + 0.1, 0.55, 0.12, 'bandpass', 300, 900);
  } },
  // wolves and hounds
  growl: { dur: 0.6, max: 1, play(t, d) {
    trem(d, t, 120, 85, 0.55, 'sawtooth', 0.1, 22, 600);
    N(d, t, 0.5, 0.14, 'bandpass', 420, 260);
  } },
  bite: { dur: 0.12, vary: true, play(t, d) {
    N(d, t, 0.05, 0.5, 'bandpass', 2200);
    tone(d, t, 620, 0.08, 'square', 0.08, { to: 180 });
    N(d, t + 0.06, 0.04, 0.35, 'bandpass', 1500);
  } },
  // bee wings: a nasal buzz
  buzz: { dur: 0.5, max: 1, play(t, d) {
    trem(d, t, 190, 260, 0.48, 'sawtooth', 0.07, 32, 1600);
    trem(d, t, 193, 262, 0.48, 'square', 0.025, 31, 2400);
  } },
  sting: { dur: 0.12, vary: true, play(t, d) {
    tone(d, t, 2600, 0.09, 'square', 0.07, { to: 900 });
    N(d, t, 0.06, 0.22, 'highpass', 4000);
  } },
  // the windmill king: a gust that swells, with a whistle on top
  gust: { dur: 1.0, max: 1, play(t, d) {
    N(d, t, 0.95, 0.35, 'bandpass', 250, 1800);
    N(d, t + 0.25, 0.7, 0.22, 'bandpass', 900, 400);
    tone(d, t + 0.1, 650, 0.8, 'sine', 0.05, { to: 1150, attack: 0.3 });
  } },
  whoosh: { dur: 0.25, vary: true, play(t, d) {
    N(d, t, 0.24, 0.4, 'bandpass', 400, 2200);
  } },
  // wood under strain (scarecrow, stumps, the mill's frame)
  creak: { dur: 0.6, max: 1, play(t, d) {
    trem(d, t, 95, 70, 0.3, 'sawtooth', 0.08, 9, 900);
    trem(d, t + 0.3, 120, 88, 0.28, 'sawtooth', 0.07, 13, 900);
    N(d, t, 0.06, 0.2, 'bandpass', 1300);
  } },
  // a lighter landing than slam (small and mid monsters)
  thud: { dur: 0.22, vary: true, play(t, d) {
    tone(d, t, 140, 0.2, 'sine', 0.6, { to: 50 });
    N(d, t, 0.12, 0.35, 'lowpass', 500, 120);
  } },
  rock: { dur: 0.4, max: 1, vary: true, play(t, d) {
    tone(d, t, 90, 0.3, 'sine', 0.55, { to: 40 });
    [0, 0.05, 0.11, 0.19, 0.26].forEach((at, i) => N(d, t + at, 0.06, 0.3 - i * 0.04, 'bandpass', 700 + i * 260));
  } },
  roar: { dur: 0.8, max: 1, play(t, d) {
    trem(d, t, 150, 95, 0.75, 'sawtooth', 0.12, 17, 1100);
    trem(d, t, 75, 50, 0.75, 'square', 0.05, 17, 500);
    N(d, t, 0.7, 0.2, 'bandpass', 700, 350);
  } },
  flap: { dur: 0.36, max: 1, play(t, d) {
    [0, 0.12, 0.24].forEach((at) => N(d, t + at, 0.09, 0.32, 'bandpass', 520, 260));
  } },
  hiss: { dur: 0.55, max: 1, play(t, d) {
    N(d, t, 0.5, 0.28, 'highpass', 3500, 5500);
  } },
  crackle: { dur: 0.45, max: 1, play(t, d) {
    N(d, t, 0.4, 0.14, 'lowpass', 900, 300);
    for (let i = 0; i < 7; i++) N(d, t + Math.random() * 0.38, 0.02, 0.25, 'bandpass', 1800 + Math.random() * 2500);
  } },
  chill: { dur: 0.5, max: 1, vary: true, play(t, d) {
    tone(d, t, 2640, 0.45, 'sine', 0.08);
    tone(d, t + 0.03, 3960, 0.35, 'sine', 0.05);
    N(d, t, 0.3, 0.12, 'highpass', 6000);
  } },
  magic: { dur: 0.6, max: 1, play(t, d) {
    trem(d, t, 520, 880, 0.55, 'sine', 0.12, 7, 4000);
    tone(d, t + 0.1, 1320, 0.4, 'triangle', 0.04, { to: 1760 });
  } },
  poof: { dur: 0.3, vary: true, play(t, d) {
    N(d, t, 0.28, 0.35, 'bandpass', 2400, 500);
    tone(d, t, 500, 0.15, 'sine', 0.12, { to: 1200 });
  } },
  squish: { dur: 0.3, vary: true, play(t, d) {
    tone(d, t, 380, 0.14, 'sine', 0.35, { to: 110 });
    N(d, t, 0.12, 0.25, 'bandpass', 900, 300);
    tone(d, t + 0.13, 260, 0.1, 'sine', 0.22, { to: 520 });
    tone(d, t + 0.19, 300, 0.1, 'sine', 0.18, { to: 600 });
  } },
  // a monster steps up to guard an ally: a short two-note horn
  alert: { dur: 0.35, max: 1, play(t, d) {
    tone(d, t, hz('D4'), 0.13, 'square', 0.08, { hold: true });
    tone(d, t + 0.14, hz('A4'), 0.18, 'square', 0.08, { hold: true });
    tone(d, t + 0.14, hz('A3'), 0.18, 'triangle', 0.12, { hold: true });
  } },
  // a passive kicks in (grows, gets angry): three quick steps up
  grow: { dur: 0.3, play(t, d) {
    ['C5', 'E5', 'A5'].forEach((n, i) => tone(d, t + i * 0.07, hz(n), 0.09, 'square', 0.06));
  } },
  // Miro: war cry, signature ready / wind-up / impact
  warcry: { dur: 0.5, max: 1, play(t, d) {
    trem(d, t, 220, 330, 0.45, 'sawtooth', 0.09, 11, 1800);
    tone(d, t, 110, 0.45, 'square', 0.05, { to: 165 });
  } },
  sigReady: { dur: 0.7, max: 1, play(t, d) {
    ['C6', 'E6', 'G6', 'C7'].forEach((n, i) => tone(d, t + i * 0.07, hz(n), 0.4, 'triangle', 0.13));
    N(d, t + 0.2, 0.4, 0.08, 'highpass', 7000);
  } },
  powerUp: { dur: 0.6, max: 1, play(t, d, dur) {
    tone(d, t, 300, dur, 'sine', 0.14, { to: 1200, hold: true, attack: 0.05 });
    tone(d, t, 304, dur, 'sine', 0.1, { to: 1215, hold: true, attack: 0.05 });
    for (let i = 0; i < 5; i++) tone(d, t + i * dur / 5, 1500 + i * 300, 0.06, 'triangle', 0.05);
  } },
  boom: { dur: 0.8, max: 1, play(t, d) {
    tone(d, t, 90, 0.75, 'sine', 1, { to: 24, glide: 0.5 });
    tone(d, t, 900, 0.1, 'square', 0.12, { to: 200 });
    N(d, t, 0.06, 0.6, 'highpass', 2500);
    N(d, t, 0.7, 0.55, 'lowpass', 600, 60);
  } },
  unlock: { dur: 0.8, max: 1, play(t, d) {
    ['E6', 'B6', 'E7'].forEach((n, i) => tone(d, t + i * 0.09, hz(n), 0.6, 'sine', 0.12));
  } },
};

// a note with a wobbling volume (buzz, growl, roar) through a lowpass
function trem(d, t, f, to, dur, type, g, rate, cut) {
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = cut * pj;
  const amp = ctx.createGain(); amp.gain.value = 0.6;
  const lfo = ctx.createOscillator(), lg = ctx.createGain();
  lfo.frequency.value = rate; lg.gain.value = 0.4;
  lfo.connect(lg); lg.connect(amp.gain);
  amp.connect(lp); lp.connect(d);
  const v = tone(amp, t, f, dur, type, g, { to, attack: 0.03 });
  lfo.start(t); lfo.stop(t + dur + 0.05);
  v.o.addEventListener('ended', () => { lfo.disconnect(); lg.disconnect(); amp.disconnect(); lp.disconnect(); });
  return v;
}

const live = {}; // name -> [{ start, end, voices }]
export function playSfx(name, opt) {
  const s = SFX[name];
  if (!s || !ctx || muted || ctx.state !== 'running') return;
  const t = ctx.currentTime;
  const dur = (opt && opt.dur) || s.dur;
  const l = live[name] || (live[name] = []);
  while (l.length && l[0].end <= t) l.shift();
  if (l.length >= (s.max || 2)) return;
  if (l.length && t - l[l.length - 1].start < (s.gap || 0.04)) return;
  pj = s.vary ? 0.9 + Math.random() * 0.2 : 1; // repeated hits never sound exactly alike
  let voices;
  try { voices = s.play(t, sfxBus, dur, opt || {}); } finally { pj = 1; }
  l.push({ start: t, end: t + dur, voices: s.stoppable ? voices : null });
}

export function stopSfx(name) {
  const l = live[name];
  if (!l || !ctx) return;
  const t = ctx.currentTime;
  for (const e of l) {
    for (const v of e.voices || []) {
      v.a.gain.cancelScheduledValues(t);
      v.a.gain.setTargetAtTime(0, t, 0.015);
      try { v.o.stop(t + 0.1); } catch { /* already stopped */ }
    }
  }
  l.length = 0;
}
