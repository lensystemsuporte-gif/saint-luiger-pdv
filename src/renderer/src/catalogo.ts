/**
 * Fotos dos produtos Saint Luiger (recortadas, sem fundo) que acompanham o programa.
 * O PDV procura pelo NOME do produto cadastrado (sem acento/maiúscula). Se o nome tiver a foto no nome
 * (ex.: "Gigaton Clássico 60g"), também acha. Produto sem foto aparece só com o nome e o preço.
 */
const arquivos = import.meta.glob('./assets/catalogo/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>

const slug = (t: string): string => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

const porNome = new Map<string, string>()
for (const [caminho, url] of Object.entries(arquivos)) porNome.set(caminho.replace(/^.*\//, '').replace('.webp', ''), url)
// do nome mais longo para o mais curto, para "gigaton-classico" ganhar de um nome mais curto parecido
const chaves = [...porNome.keys()].sort((a, b) => b.length - a.length)
const cache = new Map<string, string | null>()

export function fotoDoProduto(nome: string): string | null {
  const s = slug(nome)
  if (cache.has(s)) return cache.get(s) ?? null
  let url = porNome.get(s) ?? null
  if (!url) { const k = chaves.find((c) => c.length >= 8 && s.includes(c)); if (k) url = porNome.get(k) ?? null }
  cache.set(s, url)
  return url
}
