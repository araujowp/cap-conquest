import { useState } from 'react'
import { useGame } from './hooks/useGame'
import { Tutorial } from './components/Tutorial/Tutorial'
import { enableAudio } from './services/turnSound'
import { GameOver } from './components/GameOver/GameOver'
import { Matchmaking } from './components/Matchmaking/Matchmaking'
import { Match } from './pages/Match'
import { AiDifficulty } from './components/AiDifficulty/AiDifficulty'
import { SoundControl } from './components/SoundControl/SoundControl'
import { aiNames } from './types/game'

export default function App() {
  const [tutorial, setTutorial] = useState(false)
  const { screen, player, room, now, offset, waitingSince, connection, message, busy, aiDifficulty, mode, dispatch } = useGame()
  const connected = connection === 'Conectado'
  const opponentName = mode === 'ai' ? aiNames[aiDifficulty] : undefined
  const lobby = screen === 'search' || screen === 'idle'
  return (
    <main className={'shell ' + (tutorial ? 'tutorial' : screen)}>
      <section className="panel" aria-label="Cap-Conquest">
        <SoundControl />
        {screen === 'loading' && <>
          <h1>Cap-Conquest</h1>
          <i className="spinner" />
          <p>{message || 'Recuperando sua sessão...'}</p>
          {message && <button disabled={busy} onClick={() => dispatch('retry')}>Tentar novamente</button>}
        </>}
        {tutorial ? <Tutorial onExit={() => setTutorial(false)} /> : lobby && <Matchmaking searching={screen === 'search'} elapsed={now - offset - waitingSince}
          connection={connection} busy={busy} onClick={() => dispatch(screen === 'search' ? 'cancel' : 'search')}
          onPlayAi={() => dispatch('open-ai')} onTutorial={() => { enableAudio(); setTutorial(true) }} />}
        {!tutorial && screen === 'ai' && <AiDifficulty selected={aiDifficulty} busy={busy}
          onSelect={difficulty => dispatch(`ai-${difficulty}`)}
          onBack={() => dispatch('home')} />}
        {!tutorial && screen === 'match' && room && <Match room={room} player={player} now={now} connected={connected}
          busy={busy} onMove={dispatch} onResign={() => dispatch('resign')} opponentName={opponentName} />}
        {!tutorial && screen === 'result' && room && <GameOver room={room} player={player} busy={busy}
          again={() => dispatch('search')} onExit={() => dispatch('home')} opponentName={opponentName} />}
        {!tutorial && !lobby && <div className={'connection' + (connected ? '' : ' lost')} role="status">
          {connection}{!connected && screen === 'match' && ' • O relógio continua no servidor.'}
        </div>}
        {!tutorial && message && screen !== 'loading' && <p className="notice" role="alert">{message}</p>}
      </section>
    </main>
  )
}
