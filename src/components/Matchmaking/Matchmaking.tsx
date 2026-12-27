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
}

export function Matchmaking({ searching, elapsed, connection, busy, onClick }: Props) {
  return (
    <>
      <header className="lobby-title">
        <h1>Cap-Conquest</h1>
        <p>{searching ? 'Buscando oponente...' : 'Duelo de pontos'}</p>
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
          <h2>{searching ? <>Procurando<br />adversário</> : <>Busca<br />cancelada</>}</h2>
          <p>{searching ? 'Buscando partida na fila...' : 'Jogue quando quiser.'}</p>
          {searching && <i className="spinner" />}
        </div>
        {searching && <div className="elapsed">Tempo de espera: {formatTime(elapsed)}</div>}
      </div>
      <p className="tip">Dica: conecte pontos adjacentes para fechar áreas.<br />Vence a maior área única!</p>
      <button disabled={busy} onClick={onClick}>{searching ? 'Cancelar busca' : 'Buscar partida'}</button>
    </>
  )
}
