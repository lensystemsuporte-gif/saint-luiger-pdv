export const soDigitos = (s: string): string => String(s ?? '').replace(/\D/g, '')

export function cnpjValido(valor: string): boolean {
  const c = soDigitos(valor)
  if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false
  const digito = (n: number): number => {
    let soma = 0
    let peso = n - 7
    for (let i = 0; i < n; i++) {
      soma += Number(c[i]) * peso--
      if (peso < 2) peso = 9
    }
    const resto = soma % 11
    return resto < 2 ? 0 : 11 - resto
  }
  return digito(12) === Number(c[12]) && digito(13) === Number(c[13])
}

export function cpfValido(valor: string): boolean {
  const c = soDigitos(valor)
  if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false
  for (let t = 9; t < 11; t++) {
    let soma = 0
    for (let i = 0; i < t; i++) soma += Number(c[i]) * (t + 1 - i)
    if (((soma * 10) % 11) % 10 !== Number(c[t])) return false
  }
  return true
}

export function formatarCnpj(valor: string): string {
  const d = soDigitos(valor).slice(0, 14)
  return d
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2')
}

export function formatarCep(valor: string): string {
  const d = soDigitos(valor).slice(0, 8)
  return d.replace(/^(\d{5})(\d)/, '$1-$2')
}
