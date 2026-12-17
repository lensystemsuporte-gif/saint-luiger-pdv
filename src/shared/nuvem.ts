/**
 * Conexão com o Supabase. Só valores PÚBLICOS: a URL e a chave "publishable" (anon).
 * A segurança vem das regras por loja (RLS) do banco. NUNCA colocar aqui a chave secreta/service_role
 * nem a senha do banco.
 */
export const NUVEM = {
  url: 'https://edmtrzyjveslhaqbwsor.supabase.co',
  chavePublica: 'sb_publishable_fQpXxdDzWyQXpsbuP3elnA_VAcQf9zv',
} as const
