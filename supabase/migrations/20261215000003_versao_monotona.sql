-- Controle de conflito mais flexível: a versão enviada só precisa ser MAIOR que a da nuvem.
-- Antes exigia "versão + 1" exata, o que falhava quando o computador, sem internet, alterou o mesmo registro várias vezes
-- e só enviou o resultado final (versão pulou de 1 para 4, por exemplo). Versão igual ou menor continua sendo recusada.
CREATE OR REPLACE FUNCTION app.checar_versao() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.versao <= OLD.versao THEN
    RAISE EXCEPTION 'conflito_versao: a nuvem já está na versao % e veio %', OLD.versao, NEW.versao
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;
