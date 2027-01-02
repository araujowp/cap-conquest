import areaCaptureUrl from '../assets/audio/area-capture.wav'
import countdownTickUrl from '../assets/audio/countdown-tick.wav'
import defeatUrl from '../assets/audio/defeat.wav'
import invalidMoveUrl from '../assets/audio/invalid-move.wav'
import matchStartUrl from '../assets/audio/match-start.wav'
import timerWarningUrl from '../assets/audio/timer-warning.wav'
import turnClockUrl from '../assets/audio/turn-clock.wav'
import validMoveUrl from '../assets/audio/valid-move.wav'
import victoryUrl from '../assets/audio/victory.wav'

export type SoundName = 'areaCapture' | 'countdownTick' | 'defeat' | 'invalidMove' | 'matchStart' |
  'timerWarning' | 'turnClock' | 'validMove' | 'victory'
export interface SoundSettings { enabled: boolean; volume: number }

const SETTINGS_KEY = 'cap-conquest-sound-settings'
const ONCE_KEY = 'cap-conquest-sound-events'
const urls: Record<SoundName, string> = {
  areaCapture: areaCaptureUrl, countdownTick: countdownTickUrl, defeat: defeatUrl, invalidMove: invalidMoveUrl,
  matchStart: matchStartUrl, timerWarning: timerWarningUrl, turnClock: turnClockUrl,
  validMove: validMoveUrl, victory: victoryUrl,
}
let unlocked = false
let settings = readSettings()
let turnClock: HTMLAudioElement | null = null
let timerWarning: HTMLAudioElement | null = null
let timerWarningPlayedFor = ''
const matchStartPlayback = new Map<string, Promise<void>>()

function readSettings(): SoundSettings {
  if (typeof localStorage === 'undefined') return { enabled: true, volume: .28 }
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') as Partial<SoundSettings>
    return { enabled: saved.enabled !== false, volume: Math.min(1, Math.max(.2, Number.isFinite(saved.volume) ? saved.volume! : .28)) }
  } catch { return { enabled: true, volume: .28 } }
}
function persist() { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)) }
function canPlay() { return unlocked && settings.enabled }
function create(name: SoundName) {
  const audio = new Audio(urls[name])
  audio.preload = 'auto'
  audio.volume = settings.volume * (name === 'timerWarning' ? .28 : name === 'turnClock' ? .35 : 1)
  return audio
}
function play(name: SoundName) {
  if (!canPlay()) return
  void create(name).play().catch(() => undefined)
}
function playUntilEnded(name: SoundName): Promise<void> {
  if (!canPlay()) return Promise.resolve()
  const audio = create(name)
  return new Promise(resolve => {
    let finished = false
    const finish = () => {
      if (finished) return
      finished = true
      resolve()
    }
    audio.addEventListener('ended', finish, { once: true })
    audio.addEventListener('error', finish, { once: true })
    void audio.play().catch(finish)
  })
}
function onceKey(event: string) {
  if (typeof localStorage === 'undefined') return true
  try {
    const events = JSON.parse(localStorage.getItem(ONCE_KEY) ?? '{}') as Record<string, boolean>
    if (events[event]) return false
    events[event] = true
    localStorage.setItem(ONCE_KEY, JSON.stringify(events))
    return true
  } catch { return true }
}

export function getSoundSettings() { return { ...settings } }
export function enableAudio() { unlocked = true }
export function setSoundEnabled(enabled: boolean) {
  settings = { ...settings, enabled }; persist(); if (!enabled) stopTurnClock()
}
export function setSoundVolume(volume: number) {
  settings = { ...settings, volume: Math.min(1, Math.max(.2, volume)) }; persist()
  if (turnClock) turnClock.volume = settings.volume * .35
}
export function playValidMove() { play('validMove') }
export function playAreaCapture() { play('areaCapture') }
export function playInvalidMove() { play('invalidMove') }
export function playTutorialResult(success: boolean) { play(success ? 'victory' : 'defeat') }
export function playCountdownTick(roomId: string, count: number) {
  // O valor 0 corresponde ao texto "Já!" exibido no instante em que a
  // contagem termina; ele também deve emitir o aviso sonoro uma única vez.
  if (count < 0 || count > 3 || !canPlay()) return
  if (onceKey(`countdown:${roomId}:${count}`)) play('countdownTick')
}
export function playMatchStart(roomId: string) {
  if (canPlay() && onceKey(`start:${roomId}`)) {
    matchStartPlayback.set(roomId, playUntilEnded('matchStart'))
  }
}
export function playGameResult(roomId: string, result: boolean | null) {
  if (!canPlay() || result === null) return
  if (onceKey(`result:${roomId}:${result ? 'victory' : 'defeat'}`)) play(result ? 'victory' : 'defeat')
}
export function syncTurnClock(roomId: string, turnKey: string, isMyTurn: boolean, connected: boolean, remainingMs: number) {
  const start = matchStartPlayback.get(roomId)
  if (start) {
    void start.then(() => {
      if (matchStartPlayback.get(roomId) !== start) return
      matchStartPlayback.delete(roomId)
      syncTurnClock(roomId, turnKey, isMyTurn, connected, remainingMs)
    })
    return
  }
  const key = `${roomId}:${turnKey}`
  if (timerWarningPlayedFor && timerWarningPlayedFor !== key) {
    stopTurnClock()
    timerWarningPlayedFor = ''
  }
  const active = canPlay() && isMyTurn && connected && remainingMs > 0
  if (!active) { stopTurnClock(); return }
  if (remainingMs <= 30_000) {
    stopTurnLoop()
    if (timerWarningPlayedFor !== key) {
      timerWarningPlayedFor = key
      timerWarning = create('timerWarning')
      timerWarning.loop = true
      void timerWarning.play().catch(() => undefined)
    }
    return
  }
  timerWarningPlayedFor = ''
  if (!turnClock) {
    turnClock = create('turnClock'); turnClock.loop = true
    void turnClock.play().catch(() => undefined)
  }
}
export function stopTurnClock() {
  stopTurnLoop()
  if (timerWarning) {
    timerWarning.pause(); timerWarning.currentTime = 0; timerWarning = null
  }
}

function stopTurnLoop() {
  if (turnClock) {
    turnClock.pause(); turnClock.currentTime = 0; turnClock = null
  }
}
