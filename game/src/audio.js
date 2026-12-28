// All sound is synthesized with WebAudio — no audio files, no network.
// A low aurora pad loop, granite rumble that tracks stone speed, collision clacks,
// brush swish while sweeping, and a soft chime when an end is scored.
export function createAudio() {
  let ctx = null, master = null, rumbleGain = null, swishGain = null, muted = false;

  function noiseBuffer() {
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) { // brownish noise for rumble/swish
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    return buf;
  }

  function startPad() {
    // Slow chord drift: Am9 – Fmaj9 – Cmaj9 – G6, two detuned triangles per note.
    const chords = [[110, 164.8, 261.6, 493.9], [87.3, 174.6, 261.6, 440],
      [130.8, 196, 329.6, 493.9], [98, 196, 293.7, 440]];
    let step = 0;
    const playChord = () => {
      if (!ctx) return;
      const t = ctx.currentTime;
      for (const freq of chords[step % chords.length]) {
        for (const detune of [-4, 4]) {
          const osc = ctx.createOscillator(), g = ctx.createGain();
          osc.type = 'triangle'; osc.frequency.value = freq; osc.detune.value = detune;
          g.gain.setValueAtTime(0, t);
          g.gain.linearRampToValueAtTime(0.016, t + 2.4);
          g.gain.linearRampToValueAtTime(0, t + 7.5);
          osc.connect(g).connect(master);
          osc.start(t); osc.stop(t + 7.6);
        }
      }
      step++;
      setTimeout(playChord, 6000);
    };
    playChord();
  }

  return {
    get muted() { return muted; },
    unlock() {
      if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch { return; }
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.9;
      master.connect(ctx.destination);
      const noise = noiseBuffer();
      const mkLoop = (type, freq, q) => {
        const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true;
        const filter = ctx.createBiquadFilter(); filter.type = type; filter.frequency.value = freq; filter.Q.value = q;
        const g = ctx.createGain(); g.gain.value = 0;
        src.connect(filter).connect(g).connect(master); src.start();
        return g;
      };
      rumbleGain = mkLoop('lowpass', 220, 0.6);
      swishGain = mkLoop('bandpass', 2400, 0.8);
      startPad();
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.9;
      return muted;
    },
    /** speed 0..450 of the fastest stone; sweep 0..1 brush intensity. */
    setMotion(speed, sweep) {
      if (!ctx) return;
      const t = ctx.currentTime;
      rumbleGain.gain.setTargetAtTime(Math.min(0.32, speed / 450 * 0.32), t, 0.08);
      swishGain.gain.setTargetAtTime(sweep * 0.14, t, 0.05);
    },
    clack(impact) {
      if (!ctx) return;
      const t = ctx.currentTime, vol = Math.min(0.5, impact / 260);
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = 'sine'; osc.frequency.setValueAtTime(1900 + impact * 2, t);
      osc.frequency.exponentialRampToValueAtTime(700, t + 0.07);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(g).connect(master); osc.start(t); osc.stop(t + 0.13);
    },
    release() {
      if (!ctx) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = 'sine'; osc.frequency.setValueAtTime(320, t);
      osc.frequency.exponentialRampToValueAtTime(140, t + 0.25);
      g.gain.setValueAtTime(0.08, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc.connect(g).connect(master); osc.start(t); osc.stop(t + 0.32);
    },
    chime(good) {
      if (!ctx) return;
      const notes = good ? [523.3, 659.3, 784, 1046.5] : [392, 329.6, 261.6];
      notes.forEach((freq, i) => {
        const t = ctx.currentTime + i * 0.13;
        const osc = ctx.createOscillator(), g = ctx.createGain();
        osc.type = 'sine'; osc.frequency.value = freq;
        g.gain.setValueAtTime(0.12, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
        osc.connect(g).connect(master); osc.start(t); osc.stop(t + 0.95);
      });
    },
  };
}
