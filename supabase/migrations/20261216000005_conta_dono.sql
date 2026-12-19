-- Torna a conta do DONO um administrador (lê tudo, de todas as lojas) no painel do celular.
-- Antes: Supabase > Authentication > Users > Add user > Create new user (e-mail + senha, marque "Auto Confirm User").
-- Depois: troque o e-mail abaixo pelo e-mail criado e rode no SQL Editor.
DO $$
DECLARE n integer;
BEGIN
  UPDATE auth.users
     SET raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"papel":"admin"}'::jsonb
   WHERE lower(email) = lower('TROQUE-PELO-EMAIL-DO-DONO@exemplo.com');
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n = 0 THEN RAISE EXCEPTION 'Conta não encontrada: crie o usuário em Authentication > Users primeiro e confira o e-mail.'; END IF;
END $$;
