/** O Electron coloca um prefixo técnico na mensagem de erro; a pessoa só precisa do texto. */
export function mensagemDe(e: unknown): string {
  const t = e instanceof Error ? e.message : String(e)
  return t.replace(/^Error invoking remote method '[^']*':\s*/, '').replace(/^Error:\s*/, '')
}

/** UUID v4 que funciona mesmo sem contexto seguro. */
export function uuid(): string {
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0'))
  return `${h.slice(0, 4).join('')}-${h.slice(4, 6).join('')}-${h.slice(6, 8).join('')}-${h.slice(8, 10).join('')}-${h.slice(10).join('')}`
}
