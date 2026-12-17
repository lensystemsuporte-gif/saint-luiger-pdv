export function Avatar({ nome, cor, grande }: { nome: string; cor: string; grande?: boolean }) {
  const iniciais = nome.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white ring-2 ring-white ${grande ? 'h-12 w-12 text-base' : 'h-10 w-10 text-sm'}`}
      style={{ background: cor }}
    >
      {iniciais}
    </span>
  )
}
