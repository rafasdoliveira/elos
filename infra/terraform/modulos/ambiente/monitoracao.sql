-- Usuário só de estatísticas para o Alloy (ADR-024, #175). Roda a cada troca da senha, também
-- num banco que já existia: o databases.sh.tftpl só roda com o volume vazio. O papel pg_monitor
-- lê as visões de estatística e o tamanho dos databases; os databases dos serviços têm o CONNECT
-- revogado de PUBLIC, então ele não entra neles nem lê tabela alguma
\set ON_ERROR_STOP on
-- Um erro no ALTER ROLE levaria a instrução, com a senha, ao log do banco, que vai ao Loki
SET log_min_error_statement = panic;
\getenv senha SENHA_DE_MONITORACAO
SELECT NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'monitoracao') AS criar \gset
\if :criar
CREATE ROLE monitoracao;
\endif
ALTER ROLE monitoracao WITH LOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION
  CONNECTION LIMIT 3 PASSWORD :'senha';
GRANT pg_monitor TO monitoracao;
\echo monitoracao pronta
