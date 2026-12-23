// The sound of the trip, made on the spot from noise: wind through one filter, water through
// another. No recordings. Off until someone asks for it.
export class Sound {
  private audio = new AudioContext();
  private wind = this.voice('bandpass', 420, 0.9);
  private water = this.voice('lowpass', 900, 0.4);
  private hiss = this.voice('highpass', 2600, 0.3);

  private voice(type: BiquadFilterType, at: number, q: number) {
    const { audio } = this, length = audio.sampleRate * 4, buffer = audio.createBuffer(1, length, audio.sampleRate), data = buffer.getChannelData(0);
    let low = 0;
    for (let i = 0; i < length; i++) { const white = Math.random() * 2 - 1; low = (low + 0.03 * white) / 1.03; data[i] = type === 'highpass' ? white * 0.5 : low * 4; }
    for (let i = 0; i < 4000; i++) { const k = i / 4000; data[i] = data[i] * k + data[length - 4000 + i] * (1 - k); } // no click where it repeats
    const source = new AudioBufferSourceNode(audio, { buffer, loop: true, loopEnd: 4 - 4000 / audio.sampleRate }), filter = new BiquadFilterNode(audio, { type, frequency: at, Q: q }), gain = new GainNode(audio, { gain: 0 });
    source.connect(filter).connect(gain).connect(audio.destination); source.start();
    return { filter, gain };
  }
  /** Wind and boat in metres a second, and how hard the bow hits the water from 0 to 1. */
  set(wind: number, boat: number, splash: number) {
    const t = this.audio.currentTime, to = (p: AudioParam, v: number, soft = 0.25) => p.setTargetAtTime(v, t, soft);
    to(this.wind.gain.gain, Math.min(0.03 + wind * 0.016, 0.22)); to(this.wind.filter.frequency, 260 + wind * 55);
    to(this.water.gain.gain, 0.05 + Math.min(boat * 0.035, 0.25)); to(this.water.filter.frequency, 380 + boat * 190);
    to(this.hiss.gain.gain, Math.min(boat * 0.0022, 0.016) + splash * 0.05, 0.08);
  }
  stop() { void this.audio.close(); }
}
