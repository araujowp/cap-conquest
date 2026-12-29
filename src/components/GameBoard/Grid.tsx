import { HEIGHT, WIDTH, points } from '../../game/rules'

export function Grid({ dots = false }: { dots?: boolean }) {
  return (
    <g className="grid">
      {Array.from({ length: WIDTH }, (_, i) => <path key={i} d={`M${i} 0V6`} />)}
      {Array.from({ length: HEIGHT }, (_, i) => <path key={i} d={`M0 ${i}H6`} />)}
      {dots && points.map(([x, y], i) => <circle key={i} cx={x} cy={y} r=".098" />)}
    </g>
  )
}
