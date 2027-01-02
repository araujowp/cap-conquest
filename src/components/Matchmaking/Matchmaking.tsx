import { formatTime } from '../../game/clock'
import type { Connection } from '../../types/game'
import { Grid } from '../GameBoard/Grid'
import { Radar } from './Radar'

interface Props {
  searching: boolean
  elapsed: number
  connection: Connection
  busy: boolean
  onClick: () => void
  onPlayAi: () => void
  onTutorial: () => void
}

export function Matchmaking({ searching, elapsed, connection, busy, onClick, onPlayAi, onTutorial }: Props) {
  return (
    <>
      <header className="lobby-title">
        <h1>Cap-Conquest</h1>
        <p>{searching ? 'Buscando oponente...' : 'Pronto para jogar'}</p>
      </header>
      <div className="cards">
        <div className="card blue">
          <strong>Jogador 1 (Você)</strong>
          <span role="status">{connection === 'Conectado' ? 'Pronto • ' : ''}{connection}</span>
        </div>
        <div className="card pink waiting">
          <strong>Jogador 2</strong>
          <span>{searching ? 'Procurando...' : 'Aguardando'}</span>
        </div>
      </div>
      <div className={'search-grid' + (searching ? '' : ' paused')}>
        <svg className="backdrop" viewBox="-.12 -.12 6.24 8.24" preserveAspectRatio="none" aria-hidden="true">
          <Grid dots />
        </svg>
        <Radar />
        <div className="radar-copy">
          <h2>{searching ? <>Procurando<br />adversário</> : <>Jogue<br />online</>}</h2>
          <p>{searching ? 'Buscando partida na fila...' : 'Clique em jogar para encontrar um adversário.'}</p>
          {searching && <i className="spinner" />}
        </div>
        {searching && <div className="elapsed">Tempo de espera: {formatTime(elapsed)}</div>}
      </div>
      <p className="tip">Dica: conecte pontos adjacentes para fechar áreas.<br />Vence a maior área total!</p>
      {searching ? <button disabled={busy} onClick={onClick}>Cancelar busca</button> : <div className="lobby-actions">
        <button disabled={busy} className="primary" onClick={onClick}>Jogar online</button>
        <button disabled={busy} onClick={onTutorial}>Como jogar</button>
        <button disabled={busy} onClick={onPlayAi}>Jogar contra IA</button>
      </div>}
    </>
  )
}
