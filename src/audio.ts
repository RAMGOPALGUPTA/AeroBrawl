// Original non-musical effects. No downloaded recordings or autoplay.
let ctx: AudioContext, master: GainNode, engine: GainNode, filter: BiquadFilterNode, noise: AudioBuffer
export function sound(enabled: boolean, start = false) {
  if (!ctx && !start) return
  if (!ctx) {
    ctx = new AudioContext()
    master = ctx.createGain()
    master.connect(ctx.destination)
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const a = noise.getChannelData(0)
    for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1
    engine = ctx.createGain()
    engine.gain.value = 0
    engine.connect(master)
    filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.connect(engine)
    const air = ctx.createBufferSource()
    air.buffer = noise
    air.loop = true
    air.connect(filter)
    air.start()
  }
  if (start) ctx.resume().catch(() => {})
  master.gain.value = enabled ? 0.5 : 0
}
export function throttle(p = null) {
  if (!ctx) return
  filter.frequency.setTargetAtTime(p ? 200 + p.speed * 1.7 : 200, ctx.currentTime, 0.15)
  engine.gain.setTargetAtTime(p && p.hp ? 0.22 + p.throttle * 0.48 : 0, ctx.currentTime, 0.1)
}
export function fx(event) {
  if (!ctx) return
  const gain = ctx.createGain(),
    lp = ctx.createBiquadFilter(),
    source = ctx.createBufferSource(),
    now = ctx.currentTime
  const gun = event === 'gun',
    boom = event === 'blast' || event === 'impact'
  source.buffer = noise
  source.connect(lp)
  lp.connect(gain)
  gain.connect(master)
  const len = gun ? 0.105 : boom ? 1.25 : 0.51
  lp.type = 'lowpass'
  lp.frequency.setValueAtTime(gun ? 2100 : boom ? 650 : 3500, now)
  lp.frequency.exponentialRampToValueAtTime(boom ? 62 : 240, now + len)
  gain.gain.setValueAtTime(boom ? 1.3 : gun ? 0.72 : 0.34, now)
  gain.gain.exponentialRampToValueAtTime(0.001, now + len)
  source.start(now)
  source.stop(now + len)
}
