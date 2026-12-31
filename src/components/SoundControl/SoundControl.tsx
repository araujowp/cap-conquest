import { useState } from 'react'
import { getSoundSettings, setSoundEnabled, setSoundVolume } from '../../services/turnSound'

export function SoundControl() {
  const [settings, setSettings] = useState(getSoundSettings)
  function toggle() {
    const enabled = !settings.enabled
    setSoundEnabled(enabled)
    setSettings(current => ({ ...current, enabled }))
  }
  function volume(value: number) {
    setSoundVolume(value)
    setSettings(current => ({ ...current, volume: value }))
  }
  return (
    <div className="sound-control" aria-label="Controles de som">
      <button type="button" className="sound-toggle" aria-pressed={settings.enabled} onClick={toggle}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 9v6h4l5 4V5L8 9H4Z" />
          {settings.enabled
            ? <path d="M16.2 10.1a4 4 0 0 1 0 3.8m2.1-6a7 7 0 0 1 0 8.2" />
            : <path d="m17 9 5 6m0-6-5 6" />}
        </svg>
        <span className="sr-only">{settings.enabled ? 'Som ligado' : 'Som desligado'}</span>
      </button>
      <label>
        Volume
        <input type="range" min="0.2" max="1" step="0.05" value={settings.volume}
          disabled={!settings.enabled} onChange={event => volume(Number(event.target.value))} />
      </label>
    </div>
  )
}
