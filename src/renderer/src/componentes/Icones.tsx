const C: Record<string, string> = {
  inicio: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  pdv: 'M3 5h18v11H3zM8 20h8M12 16v4',
  clientes: 'M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8z',
  alertas: 'M12 3l10 18H2zM12 10v5M12 18h.01',
  auditoria: 'M12 2l8 3v6c0 5-3.500 9-8 11-4.500-2-8-6-8-11V5zM9 12l2 2 4-4',
  vendas: 'M5 3h14v18l-2.500-1.500L14 21l-2-1.500L10 21l-2.500-1.500L5 21zM9 8h6M9 12h6M9 16h3',
  produtos: 'M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8',
  estoque: 'M3 21V9l9-6 9 6v12M7 21v-7h10v7',
  equipe: 'M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8zM22 21v-2a4 4 0 00-3-3.9M16 3.1a4 4 0 010 7.8',
  backup: 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6',
  fechamentos: 'M6 2h12v20l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6M9 15h4',
  relatorios: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  financeiro: 'M12 2v20M17 6.5C16 5 14.3 4.5 12 4.5c-2.8 0-4.5 1.3-4.5 3.2 0 4.8 9.500 2.300 9.500 7.100 0 2-1.900 3.200-5 3.200-2.500 0-4.300-.8-5.300-2.500',
  lojas: 'M3 9l1.500-5h15L21 9M3 9v11h18V9M3 9h18M9 20v-6h6v6',
  nuvem: 'M7 18a4 4 0 01-.5-7.970A5.500 5.500 0 0117 9.500 4.200 4.200 0 0117 18z',
  promocoes: 'M20.6 13.4l-7.2 7.2a2 2 0 01-2.800 0L3 12.200V3h9.200l8.400 8.400a2 2 0 010 2zM7.500 7.500h.01',
  sair: 'M9 21H5V3h4M16 17l5-5-5-5M21 12H9',
  ia: 'M12 3l1.800 4.700L18.500 9.500l-4.700 1.800L12 16l-1.800-4.700L5.500 9.500l4.700-1.800zM19 15l.8 2.200L22 18l-2.200.8L19 21l-.8-2.200L16 18l2.200-.8z',
}
export function Icone({ nome }: { nome: keyof typeof C }) {
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0"><path d={C[nome]} /></svg>
}
