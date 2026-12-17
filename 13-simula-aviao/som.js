// Gritos sintetizados localmente, com ressonâncias da vogal "á".
let audioContext, lastCry = -Infinity
const voices = new Set()
const soundButton = document.getElementById('sound')
let soundOn = true

function stopCries() {
  for (const voice of voices) voice.stop()
  voices.clear()
  lastCry = -Infinity
}

function enableAudio() {
  if (!soundOn || !window.AudioContext) return
  audioContext ??= new AudioContext()
  if (audioContext.state === 'suspended') audioContext.resume().catch(() => {})
}

soundButton.onclick = () => {
  soundOn = !soundOn
  soundButton.textContent = soundOn ? '🔊 Som' : '🔇 Som'
  soundButton.setAttribute('aria-pressed', String(soundOn))
  if (soundOn) enableAudio()
  else stopCries()
}

function cry(person) {
  const ac = audioContext
  if (!soundOn || !ac || ac.currentTime-lastCry < .24 || voices.size >= 4) return
  lastCry = ac.currentTime
  const duration = .78 + Math.random()*.17
  const buffer = ac.createBuffer(1, Math.floor(ac.sampleRate*duration), ac.sampleRate)
  const samples = buffer.getChannelData(0)
  const pitch = [460,330,270,510][person] * (.94 + Math.random()*.12)
  let phase = 0
  for (let i=0; i<samples.length; i++) {
    const t = i/ac.sampleRate, u = t/duration
    const hz = pitch*(.72 + .55*Math.min(1,u*9) - .68*u +
      .055*Math.sin(43*t) + .025*Math.sin(91*t))
    phase += hz/ac.sampleRate
    const envelope = Math.min(1,t*32)*(1-u)**1.25
    samples[i] = envelope*(2*(phase%1)-1 + .19*(Math.random()-.5))
  }
  const voice = ac.createBufferSource()
  voice.buffer = buffer
  const gain = ac.createGain()
  gain.gain.value = .105
  gain.connect(ac.destination)
  for (const frequency of [830,1280,2750]) {
    const resonance = ac.createBiquadFilter()
    resonance.type = 'bandpass'
    resonance.frequency.value = frequency*(pitch>400 ? 1.12 : 1)
    resonance.Q.value = 5
    voice.connect(resonance).connect(gain)
  }
  voices.add(voice)
  voice.onended = () => {
    voices.delete(voice)
    voice.disconnect()
    gain.disconnect()
  }
  voice.start()
}
