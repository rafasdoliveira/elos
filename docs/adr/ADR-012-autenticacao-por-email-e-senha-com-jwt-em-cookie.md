# ADR-012 · Autenticar por e-mail e senha, com JWT em cookie httpOnly e três perfis

- **Situação:** aceita
- **Data:** 2026-12-04
- **Decisores:** dono do projeto
- **Relacionadas:** #15, ADR-008, ADR-010, ADR-015

## Contexto

Doadores e instituições precisam entrar na plataforma para cadastrar ofertas e necessidades, e alguém precisa administrar os cadastros. O dono definiu três perfis, login por e-mail e senha e o JWT guardado em cookie httpOnly, fora do alcance do JavaScript do navegador. Web e api respondem no mesmo domínio, com a api em `/api` (ADR-010).

## Decisão

**Perfis**

- `admin`: administra a plataforma (cadastros, moderação). Não se cadastra pela tela: é criado por um comando da api (seed) e convidado por outro admin.
- `instituicao`: conta de uma instituição (ONG); cadastra necessidades.
- `empresa`: conta de um estabelecimento comercial, o **doador** do vocabulário; cadastra ofertas.
- Cada conta tem um perfil. Autorização sempre na api, por guard com o perfil exigido em cada rota (`@Perfis('admin')`); o web só esconde o que o perfil não usa.

**Login e sessão**

- Senha guardada com argon2id; mínimo de 10 caracteres.
- Login devolve dois cookies `httpOnly`, `Secure`, `SameSite=Strict`:
  - `acesso`: JWT assinado (HS256, segredo por ambiente), com `sub` (id opaco da conta) e `perfil`, válido por 15 minutos, `Path=/api`;
  - `renovacao`: token opaco aleatório, válido por 7 dias, `Path=/api/auth`, guardado só como hash no banco e trocado a cada uso (rotação); reuso de um token já trocado revoga a sessão inteira.
- Logout e troca de senha revogam os tokens de renovação da conta.
- Nenhum token vai no corpo da resposta, no `localStorage` nem na URL.
- CSRF: `SameSite=Strict` e a api recusa requisição que altera dados com `Origin` diferente do domínio do ambiente.
- Limite de tentativas no login, no cadastro e na recuperação de senha (`@nestjs/throttler`).
- E-mail confirmado antes do primeiro login e recuperação de senha por link de uso único, válido por 1 hora, enviados pelo Resend (ADR-015). A resposta da recuperação é igual exista ou não o e-mail.
- No desenvolvimento, o Vite encaminha `/api` para a api local (`server.proxy`), para os cookies funcionarem como em produção; o web sempre chama `/api`.

**Bibliotecas:** `@nestjs/jwt` com guard próprio (sem Passport), `argon2`, `cookie-parser`, `@nestjs/throttler`.

## Alternativas consideradas

- **Token no `localStorage` com header `Authorization`:** mais simples entre domínios, mas qualquer XSS rouba o token.
- **Sessão no servidor (cookie com id de sessão):** revogação imediata, mas uma consulta ao banco por requisição; o JWT curto com renovação revogável dá quase o mesmo controle.
- **Login social ou provedor de identidade (Keycloak, Auth0):** tira a senha do sistema, mas é mais um serviço para operar ou pagar, e os perfis do domínio continuam sendo nossos.

## Consequências

- **Ganhamos:** token inacessível ao JavaScript; sessão revogável; mesma configuração de cookie no desenvolvimento e em produção.
- **Pagamos:** tabela de tokens de renovação; o web precisa renovar a sessão quando a api responder 401 (interceptor do Axios, ADR-013); a confirmação de e-mail depende do Resend.
- **Rever quando:** houver app mobile ou api consumida por terceiros (cookie `SameSite=Strict` não serve), ou login social for pedido.
- **Regra no código:** módulo `auth` e guard de perfis na api, "Dados sensíveis e segurança" no `AGENTS.md`. As telas e regras de cadastro e login vêm de HUs e specs.
