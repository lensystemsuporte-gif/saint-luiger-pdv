/** Tema claro/escuro: guardado neste computador e aplicado antes da tela aparecer. */
export type Tema = 'claro' | 'escuro'
const CHAVE = 'saint-luiger-tema'

export function temaAtual(): Tema {
  try { return localStorage.getItem(CHAVE) === 'escuro' ? 'escuro' : 'claro' } catch { return 'claro' }
}
export function aplicarTema(t: Tema): void {
  document.documentElement.dataset.tema = t
  try { localStorage.setItem(CHAVE, t) } catch { /* sem armazenamento: vale só nesta sessão */ }
}
