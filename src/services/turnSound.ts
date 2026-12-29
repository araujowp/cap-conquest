let context: AudioContext | null = null

export function playTurnSound() {
  try {
    context ??= new AudioContext()
    const start = context.currentTime
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = 'sine'
    oscillator.frequency.setValueAtTime(660, start)
    oscillator.frequency.exponentialRampToValueAtTime(880, start + .08)
    gain.gain.setValueAtTime(.0001, start)
    gain.gain.exponentialRampToValueAtTime(.12, start + .01)
    gain.gain.exponentialRampToValueAtTime(.0001, start + .14)
    oscillator.connect(gain).connect(context.destination)
    oscillator.start(start)
    oscillator.stop(start + .15)
  } catch {
    // Navegadores que bloqueiam áudio automático simplesmente não reproduzem o beep.
  }
}
