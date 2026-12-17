import { useState } from 'react'
import { formatarCep, formatarCnpj } from '../../../core/documentos'
import type { DadosConfiguracaoInicial } from '../../../shared/ipc'
import { Logo } from '../componentes/Logo'

/** Dados já conhecidos pelo cupom que a equipe usa hoje. Tudo editável. */
const INICIAL: DadosConfiguracaoInicial & { adminPin2: string } = {
  empresa: {
    razao: 'OLIMPIO E PONTE DISTRIBUIDORA LTDA',
    fantasia: 'Sorvetes Saint Luiger',
    cnpj: '57.833.869/0001-34',
    ie: '',
    endereco: 'Rua Ernesto José Guerra, 3440',
    cidade: 'Praia Grande',
    uf: 'SP',
    cep: '11722-010',
    telefone: '',
  },
  lojaCodigo: '01',
  lojaNome: 'Praia Grande · Centro',
  adminNome: '',
  adminPin: '',
  adminPin2: '',
}

function Campo({ rotulo, erro, children, dica }: { rotulo: string; erro?: string; dica?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-tinta">{rotulo}</span>
      {children}
      {dica && !erro && <span className="mt-1 block text-xs text-suave">{dica}</span>}
      {erro && <span role="alert" className="mt-1 block text-xs font-medium text-vermelho">{erro}</span>}
    </label>
  )
}

const entrada = 'h-11 w-full rounded-lg border border-linha bg-papel px-3 text-base outline-none focus:border-marinho'

export function Configuracao({ aoConcluir }: { aoConcluir: () => void }) {
  const [d, setD] = useState(INICIAL)
  const [erros, setErros] = useState<Record<string, string>>({})
  const [enviando, setEnviando] = useState(false)
  const emp = (campo: keyof typeof d.empresa, valor: string) => setD({ ...d, empresa: { ...d.empresa, [campo]: valor } })

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    if (d.adminPin !== d.adminPin2) return setErros({ adminPin2: 'Os dois PINs precisam ser iguais.' })
    setEnviando(true)
    try {
      const { adminPin2: _ignorado, ...dados } = d
      const r = await window.api.invoke('setup:concluir', dados)
      if (r.ok) return aoConcluir()
      setErros(r.erros)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="h-full overflow-auto bg-fundo">
      <form onSubmit={enviar} className="mx-auto max-w-3xl space-y-6 px-6 py-10" noValidate>
        <header className="flex items-center gap-5">
          <Logo className="h-20 w-20" />
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Vamos configurar o Saint Luiger</h1>
            <p className="text-suave">Só na primeira vez. Os dados da empresa vieram do cupom e dá para corrigir.</p>
          </div>
        </header>

        <section className="space-y-4 rounded-2xl bg-papel p-6 ring-1 ring-linha">
          <h2 className="text-lg font-bold">Empresa</h2>
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2"><Campo rotulo="Razão social" erro={erros.razao}><input className={entrada} value={d.empresa.razao} onChange={(e) => emp('razao', e.target.value)} /></Campo></div>
            <Campo rotulo="Nome fantasia" erro={erros.fantasia}><input className={entrada} value={d.empresa.fantasia} onChange={(e) => emp('fantasia', e.target.value)} /></Campo>
            <Campo rotulo="CNPJ" erro={erros.cnpj}><input className={entrada} inputMode="numeric" value={d.empresa.cnpj} onChange={(e) => emp('cnpj', formatarCnpj(e.target.value))} /></Campo>
            <div className="col-span-2"><Campo rotulo="Endereço" erro={erros.endereco}><input className={entrada} value={d.empresa.endereco} onChange={(e) => emp('endereco', e.target.value)} /></Campo></div>
            <Campo rotulo="Cidade"><input className={entrada} value={d.empresa.cidade} onChange={(e) => emp('cidade', e.target.value)} /></Campo>
            <div className="grid grid-cols-2 gap-4">
              <Campo rotulo="UF" erro={erros.uf}><input className={entrada} maxLength={2} value={d.empresa.uf} onChange={(e) => emp('uf', e.target.value.toUpperCase())} /></Campo>
              <Campo rotulo="CEP" erro={erros.cep}><input className={entrada} inputMode="numeric" value={d.empresa.cep} onChange={(e) => emp('cep', formatarCep(e.target.value))} /></Campo>
            </div>
            <Campo rotulo="Inscrição estadual (opcional)"><input className={entrada} value={d.empresa.ie} onChange={(e) => emp('ie', e.target.value)} /></Campo>
            <Campo rotulo="Telefone (opcional)"><input className={entrada} value={d.empresa.telefone} onChange={(e) => emp('telefone', e.target.value)} /></Campo>
          </div>
        </section>

        <section className="space-y-4 rounded-2xl bg-papel p-6 ring-1 ring-linha">
          <h2 className="text-lg font-bold">Primeira loja</h2>
          <Campo rotulo="Número da loja" erro={erros.lojaCodigo} dica="01 para a primeira loja, 02 para a segunda… Cada loja precisa de um número diferente.">
            <input className={entrada} value={d.lojaCodigo} inputMode="numeric" maxLength={2} onChange={(e) => setD({ ...d, lojaCodigo: e.target.value.replace(/\D/g, '') })} />
          </Campo>
          <Campo rotulo="Nome da loja" erro={erros.lojaNome} dica="Este computador será o Caixa 1 desta loja.">
            <input className={entrada} value={d.lojaNome} onChange={(e) => setD({ ...d, lojaNome: e.target.value })} />
          </Campo>
        </section>

        <section className="space-y-4 rounded-2xl bg-papel p-6 ring-1 ring-linha">
          <h2 className="text-lg font-bold">Administrador</h2>
          <p className="text-sm text-suave">Quem tem acesso a tudo. Guarde o PIN em local seguro: ele não pode ser recuperado, só trocado.</p>
          <div className="grid grid-cols-3 gap-4">
            <Campo rotulo="Nome" erro={erros.adminNome}><input className={entrada} value={d.adminNome} onChange={(e) => setD({ ...d, adminNome: e.target.value })} /></Campo>
            <Campo rotulo="PIN (6 a 8 números)" erro={erros.adminPin}><input className={entrada} type="password" inputMode="numeric" autoComplete="new-password" maxLength={8} value={d.adminPin} onChange={(e) => setD({ ...d, adminPin: e.target.value.replace(/\D/g, '') })} /></Campo>
            <Campo rotulo="Repita o PIN" erro={erros.adminPin2}><input className={entrada} type="password" inputMode="numeric" autoComplete="new-password" maxLength={8} value={d.adminPin2} onChange={(e) => setD({ ...d, adminPin2: e.target.value.replace(/\D/g, '') })} /></Campo>
          </div>
        </section>

        {erros.geral && <p role="alert" className="text-sm font-medium text-vermelho">{erros.geral}</p>}
        <div className="flex justify-end">
          <button type="submit" disabled={enviando} className="h-12 rounded-xl bg-vermelho px-8 text-base font-bold text-white shadow-sm hover:brightness-110">
            {enviando ? 'Salvando…' : 'Concluir configuração'}
          </button>
        </div>
      </form>
    </div>
  )
}
