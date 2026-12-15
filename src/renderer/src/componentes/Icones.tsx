const C: Record<string, string> = {
  inicio: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  pdv: 'M3 5h18v11H3zM8 20h8M12 16v4',
  produtos: 'M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8',
  estoque: 'M3 21V9l9-6 9 6v12M7 21v-7h10v7',
  sair: 'M9 21H5V3h4M16 17l5-5-5-5M21 12H9',
}
export function Icone({ nome }: { nome: keyof typeof C }) {
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0"><path d={C[nome]} /></svg>
}
