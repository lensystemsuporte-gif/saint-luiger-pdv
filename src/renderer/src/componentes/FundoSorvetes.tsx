/**
 * Fundo animado do painel de entrada: fotos dos produtos Saint Luiger (recortadas, sem fundo) subindo devagar.
 * Para trocar/adicionar produtos, coloque o PNG transparente em ../assets/sorvetes e inclua na lista abaixo.
 * Respeita "reduzir movimento" do Windows (fica parado).
 */
import s01 from '../assets/sorvetes/s01.png'
import s02 from '../assets/sorvetes/s02.png'
import s03 from '../assets/sorvetes/s03.png'
import s04 from '../assets/sorvetes/s04.png'
import s05 from '../assets/sorvetes/s05.png'
import s06 from '../assets/sorvetes/s06.png'
import s07 from '../assets/sorvetes/s07.png'
import s08 from '../assets/sorvetes/s08.png'
import s09 from '../assets/sorvetes/s09.png'
import s10 from '../assets/sorvetes/s10.png'
import s11 from '../assets/sorvetes/s11.png'
import s12 from '../assets/sorvetes/s12.png'
import s13 from '../assets/sorvetes/s13.png'
import s14 from '../assets/sorvetes/s14.png'
import s15 from '../assets/sorvetes/s15.png'
import s16 from '../assets/sorvetes/s16.png'

interface Item { img: string; x: number; tam: number; dur: number; atraso: number; giro: number }
// x em % da largura; tam em px (largura); dur em s; atraso negativo faz já começar espalhado
const ITENS: Item[] = [
  { img: s01, x: 4, tam: 54, dur: 34, atraso: -4, giro: -12 },
  { img: s02, x: 14, tam: 60, dur: 42, atraso: -22, giro: 10 },
  { img: s03, x: 25, tam: 70, dur: 48, atraso: -12, giro: -8 },
  { img: s04, x: 35, tam: 52, dur: 30, atraso: -27, giro: 14 },
  { img: s05, x: 44, tam: 56, dur: 38, atraso: -9, giro: -10 },
  { img: s06, x: 52, tam: 64, dur: 36, atraso: -31, giro: 12 },
  { img: s07, x: 61, tam: 46, dur: 32, atraso: -16, giro: -14 },
  { img: s08, x: 69, tam: 34, dur: 28, atraso: -20, giro: 10 },
  { img: s09, x: 76, tam: 92, dur: 46, atraso: -38, giro: 8 },
  { img: s10, x: 86, tam: 96, dur: 44, atraso: -6, giro: -6 },
  { img: s11, x: 8, tam: 96, dur: 50, atraso: -30, giro: 9 },
  { img: s12, x: 40, tam: 100, dur: 52, atraso: -44, giro: -8 },
  { img: s13, x: 92, tam: 70, dur: 40, atraso: -14, giro: 12 },
  { img: s14, x: 56, tam: 66, dur: 35, atraso: -3, giro: -12 },
  { img: s15, x: 20, tam: 92, dur: 47, atraso: -35, giro: 7 },
  { img: s16, x: 66, tam: 92, dur: 49, atraso: -24, giro: -9 },
]

export function FundoSorvetes() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <div className="absolute -right-32 -top-32 h-96 w-96 rounded-full bg-turquesa/25 blur-3xl" />
      <div className="absolute -bottom-40 -left-24 h-96 w-96 rounded-full bg-vermelho/20 blur-3xl" />
      {ITENS.map((it, i) => (
        <img
          key={i}
          src={it.img}
          alt=""
          draggable={false}
          className="sorvete-flutua absolute"
          style={{ left: `${it.x}%`, bottom: 0, width: it.tam, animationDuration: `${it.dur}s`, animationDelay: `${it.atraso}s`, ['--giro' as string]: `${it.giro}deg` }}
        />
      ))}
    </div>
  )
}
