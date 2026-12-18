import { useEffect, useState } from 'react'
import { formatarReais } from '../../../core/dinheiro'
import type { ProdutoLinha } from '../../../shared/ipc'
import { mensagemDe } from '../util'
import cone from '../assets/balcao/cone.webp'
import coneFrente from '../assets/balcao/cone-frente.webp'
import baunilha from '../assets/balcao/baunilha.webp'
import chocolate from '../assets/balcao/chocolate.webp'
import morango from '../assets/balcao/morango.webp'
import limao from '../assets/balcao/limao.webp'
import belga from '../assets/balcao/chocolate-belga.webp'

const SABORES = [['Baunilha', baunilha], ['Chocolate', chocolate], ['Morango', morango], ['Limão', limao], ['Chocolate belga', belga]] as const
const BOLAS = ['Bola de sorvete - 1 bola', 'Bola de sorvete - 2 bolas', 'Bola de sorvete - 3 bolas']
const ACAI = ['Açaí pequeno', 'Açaí médio', 'Açaí grande']
const NIVEL = [0.7, 0.9, 1.1]

/** Posição de cada bola no desenho: dentro da casquinha (cone) ou lado a lado na cestinha. */
function posicao(tipo: 'cone' | 'cesta', n: number, i: number): { x: number; b: number; w: number } {
  if (tipo === 'cone') return { x: 0, b: 214 + i * 60, w: 100 }
  const X = ([[0], [-46, 46], [-54, 54, 0]] as number[][])[n - 1][i]
  return { x: X, b: n === 3 && i === 2 ? 138 : 82, w: n === 1 ? 112 : 92 }
}

/** Balcão: monta bola de sorvete (cone ou cestinha) e açaí com animação; devolve os itens para a venda. */
export function Balcao({ token, aoFechar, aoAdicionar }: { token: string; aoFechar: () => void; aoAdicionar: (itens: { produto: ProdutoLinha; qtd: number }[]) => void }) {
  const [prods, setProds] = useState<Record<string, ProdutoLinha>>({})
  const [erro, setErro] = useState('')
  const [modo, setModo] = useState<'bola' | 'acai'>('bola')
  const [tipo, setTipo] = useState<'cone' | 'cesta'>('cone')
  const [n, setN] = useState(1)
  const [ad, setAd] = useState(0)
  const [sab, setSab] = useState([0, 1, 2])
  const [cur, setCur] = useState(0)
  const [tam, setTam] = useState(1)
  const [banana, setBanana] = useState(false)

  useEffect(() => {
    void (async () => {
      try {
        const ids = await window.api.invoke('balcao:garantir', token)
        const todos = await window.api.invoke('produtos:listar', token, {})
        const m: Record<string, ProdutoLinha> = {}
        for (const [nome, id] of Object.entries(ids)) { const p = todos.find((x) => x.id === id); if (p) m[nome] = p }
        setProds(m)
      } catch (e) { setErro(mensagemDe(e)) }
    })()
  }, [token])
  useEffect(() => {
    const f = (e: KeyboardEvent) => e.key === 'Escape' && aoFechar()
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [aoFechar])

  const preco = (nome: string): number => prods[nome]?.precoCentavos ?? 0
  const total = modo === 'bola' ? preco(BOLAS[n - 1]) + ad * preco('Adicional na bola') : preco(ACAI[tam])
  const pronto = Object.keys(prods).length === 7

  const confirmar = () => {
    const itens = modo === 'bola'
      ? [{ produto: prods[BOLAS[n - 1]], qtd: 1 }, ...(ad > 0 ? [{ produto: prods['Adicional na bola'], qtd: ad }] : [])]
      : [{ produto: prods[ACAI[tam]], qtd: 1 }]
    aoAdicionar(itens)
  }

  let topo = 0
  for (let i = 0; i < n; i++) { const p = posicao(tipo, n, i); topo = Math.max(topo, p.b + p.w * 0.9) }
  const op = (ativo: boolean): string => `rounded-xl border-2 px-4 py-2.5 text-left font-semibold ${ativo ? 'border-marinho bg-marinho text-white' : 'border-linha bg-papel hover:border-[#c9cedd]'}`

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-marinho-esc/50 p-4" role="dialog" aria-modal="true" aria-label="Balcão: bola de sorvete e açaí" onClick={aoFechar}>
      <div className="cartao grid max-h-full w-full max-w-3xl grid-cols-[16rem_1fr] gap-5 overflow-auto p-5 max-[700px]:grid-cols-1" onClick={(e) => e.stopPropagation()}>
        <div className="relative h-[460px] overflow-hidden rounded-xl bg-[#EAF6FC]">
          {modo === 'bola' && (
            <>
              {tipo === 'cone' ? (
                <>
                  <img src={cone} alt="" className="absolute bottom-[14px] left-1/2 -ml-[56px] w-[112px]" style={{ zIndex: 5 }} />
                  <img src={coneFrente} alt="" className="absolute bottom-[14px] left-1/2 -ml-[56px] w-[112px]" style={{ zIndex: 20 }} />
                </>
              ) : <Cestinha />}
              {[0, 1, 2].map((i) => {
                const p = posicao(tipo, n, i)
                const vis = i < n
                return <img key={i} src={SABORES[sab[i]][1]} alt={`Bola ${i + 1}: ${SABORES[sab[i]][0]}`} onClick={() => vis && setCur(i)} className="absolute left-1/2"
                  style={{ width: p.w, marginLeft: p.x - p.w / 2, bottom: p.b, zIndex: 10 + i, opacity: vis ? 1 : 0, transform: vis ? 'translateY(0) scale(1)' : 'translateY(-220px) scale(.4)', transition: 'transform .55s cubic-bezier(.34,1.56,.64,1), opacity .3s, bottom .4s, margin-left .4s', transformOrigin: '50% 100%' }} />
              })}
              {Array.from({ length: 8 }, (_, j) => (
                <span key={j} className="absolute left-1/2 block h-[9px] w-[9px] rounded-full bg-vermelho" style={{ zIndex: 30, marginLeft: (j % 4 - 1.5) * 18 - 4, bottom: topo - 14 - (j < 4 ? 0 : 16) + (j % 2 ? 8 : 0), transform: j < ad ? 'scale(1)' : 'scale(0)', transition: 'transform .3s cubic-bezier(.34,1.56,.64,1)' }} />
              ))}
            </>
          )}
          {modo === 'acai' && <Tigela nivel={NIVEL[tam]} banana={banana} />}
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex gap-2">
            <button type="button" onClick={() => setModo('bola')} className={op(modo === 'bola')}>Bola de sorvete</button>
            <button type="button" onClick={() => setModo('acai')} className={op(modo === 'acai')}>Açaí</button>
          </div>
          {erro && <p role="alert" className="text-sm font-medium text-vermelho">{erro}</p>}
          {modo === 'bola' ? (
            <>
              <div><p className="mb-1 text-sm text-suave">Casquinha</p><div className="flex gap-2"><button type="button" onClick={() => setTipo('cone')} className={op(tipo === 'cone')}>Cone</button><button type="button" onClick={() => setTipo('cesta')} className={op(tipo === 'cesta')}>Cestinha</button></div></div>
              <div><p className="mb-1 text-sm text-suave">Quantas bolas?</p><div className="flex gap-2">{BOLAS.map((nome, i) => <button key={nome} type="button" onClick={() => { setN(i + 1); setCur(Math.min(cur, i)) }} className={op(n === i + 1)}>{i + 1} {i ? 'bolas' : 'bola'}<small className="block text-xs font-normal opacity-80">{formatarReais(preco(nome))}</small></button>)}</div></div>
              <div><p className="mb-1 text-sm text-suave">{n > 1 ? `Sabor da bola ${cur + 1} (toque na bola para trocar)` : 'Sabor'}</p>
                <div className="flex gap-2">{SABORES.map(([nome, img], k) => <button key={nome} type="button" aria-label={nome} title={nome} onClick={() => setSab((s) => s.map((v, i) => (i === cur ? k : v)))} className={`h-14 w-14 rounded-full border-2 p-0.5 ${sab[cur] === k ? 'border-vermelho' : 'border-transparent'}`}><img src={img} alt={nome} className="h-full w-full object-contain" /></button>)}</div></div>
              <div className="flex items-center gap-3 text-sm"><span>Adicional na bola ({formatarReais(preco('Adicional na bola'))})</span>
                <button type="button" aria-label="Menos adicional" onClick={() => setAd((v) => Math.max(0, v - 1))} className="h-10 w-10 rounded-lg ring-1 ring-linha text-xl">−</button><b className="w-5 text-center">{ad}</b>
                <button type="button" aria-label="Mais adicional" onClick={() => setAd((v) => Math.min(8, v + 1))} className="h-10 w-10 rounded-lg ring-1 ring-linha text-xl">+</button></div>
            </>
          ) : (
            <>
              <div><p className="mb-1 text-sm text-suave">Tamanho</p><div className="flex gap-2">{ACAI.map((nome, i) => <button key={nome} type="button" onClick={() => setTam(i)} className={op(tam === i)}>{['Pequeno', 'Médio', 'Grande'][i]}<small className="block text-xs font-normal opacity-80">{formatarReais(preco(nome))}</small></button>)}</div></div>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={banana} onChange={(e) => setBanana(e.target.checked)} className="h-4 w-4" />com banana (só no desenho)</label>
            </>
          )}
          <div className="mt-auto flex items-center justify-between border-t border-linha pt-3">
            <b className="text-3xl tabular-nums text-marinho">{formatarReais(total)}</b>
            <div className="flex gap-2"><button type="button" onClick={aoFechar} className="h-12 rounded-lg px-4 font-semibold ring-1 ring-linha">Cancelar</button><button type="button" onClick={confirmar} disabled={!pronto} className="h-12 rounded-lg bg-vermelho px-5 font-semibold text-white hover:bg-vermelho-esc disabled:opacity-40">Adicionar à venda</button></div>
          </div>
        </div>
      </div>
    </div>
  )
}

const WF = (
  <defs><pattern id="wf" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="14" height="14" fill="#E9B560" /><path d="M0 0H14M0 0V14" stroke="#C48A35" strokeWidth="2.4" /></pattern></defs>
)

function Cestinha() {
  return (
    <>
      <svg viewBox="0 0 230 124" width="230" className="absolute bottom-[34px] left-1/2 -ml-[115px]" style={{ zIndex: 5 }} aria-hidden="true">{WF}
        <path d="M4 34 C4 16 50 6 115 6 C180 6 226 16 226 34 C226 70 180 118 115 118 C50 118 4 70 4 34 Z" fill="url(#wf)" stroke="#B57A2B" strokeWidth="3" />
        <ellipse cx="115" cy="34" rx="104" ry="22" fill="#D9A04A" stroke="#B57A2B" strokeWidth="3" /></svg>
      <svg viewBox="0 0 230 124" width="230" className="absolute bottom-[34px] left-1/2 -ml-[115px]" style={{ zIndex: 20 }} aria-hidden="true">
        <path d="M4 34 C4 52 50 58 78 54 C92 52 100 60 115 60 C130 60 138 52 152 54 C180 58 226 52 226 34 C226 70 180 118 115 118 C50 118 4 70 4 34 Z" fill="url(#wf)" stroke="#B57A2B" strokeWidth="3" strokeLinejoin="round" />
        <path d="M4 34 C4 52 50 58 78 54 C92 52 100 60 115 60 C130 60 138 52 152 54 C180 58 226 52 226 34" fill="none" stroke="#C48A35" strokeWidth="7" strokeLinecap="round" /></svg>
    </>
  )
}

function Tigela({ nivel, banana }: { nivel: number; banana: boolean }) {
  return (
    <svg viewBox="0 0 260 460" width="100%" height="100%" className="absolute left-0 top-0" role="img" aria-label="Tigela branca de açaí">
      <g transform="translate(0,40)">
        <ellipse cx="130" cy="368" rx="88" ry="10" fill="#cfd8e6" />
        <path d="M36 244 L224 244 C224 316 184 360 130 360 C76 360 36 316 36 244 Z" fill="#fff" stroke="#c9d1e0" strokeWidth="3" />
        <ellipse cx="130" cy="244" rx="94" ry="14" fill="#e6eaf3" stroke="#c9d1e0" strokeWidth="3" />
        <g style={{ transform: `scale(${nivel})`, transformOrigin: '130px 246px', transition: 'transform .5s cubic-bezier(.34,1.56,.64,1)' }}>
          <path d="M42 246 C48 194 94 172 130 172 C166 172 212 194 218 246 A88 13 0 0 1 42 246 Z" fill="#4B1E5C" />
          <path d="M78 224 C90 198 114 188 134 188" stroke="#7B3C8F" strokeWidth="6" fill="none" strokeLinecap="round" />
          <circle cx="108" cy="208" r="5" fill="#7B3C8F" /><circle cx="156" cy="206" r="4" fill="#7B3C8F" />
          <g style={{ opacity: banana ? 1 : 0, transition: 'opacity .4s' }}><ellipse cx="96" cy="196" rx="15" ry="8" fill="#F3D55B" /><ellipse cx="130" cy="186" rx="15" ry="8" fill="#F3D55B" /><ellipse cx="164" cy="196" rx="15" ry="8" fill="#F3D55B" /></g>
        </g>
        <path d="M36 244 A94 14 0 0 0 224 244" fill="none" stroke="#c9d1e0" strokeWidth="3" />
        <path d="M40 246 A90 12 0 0 0 220 246 L224 244 A94 14 0 0 1 36 244 Z" fill="#fff" />
        <path d="M60 270 C62 300 82 328 104 340" stroke="#eef1f8" strokeWidth="8" fill="none" strokeLinecap="round" />
      </g>
    </svg>
  )
}
