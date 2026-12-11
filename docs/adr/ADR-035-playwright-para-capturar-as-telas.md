# ADR-035 · Adotar o Playwright para capturar as telas do web

- **Situação:** aceita
- **Data:** 2026-12-11
- **Decisores:** equipe do Elos
- **Proposta por:** @AMorlin
- **Aceita por:** @AMorlin, 2026-12-11
- **Relacionadas:** #278, #277, SPEC-004, SPEC-006, SPEC-007, SPEC-008, SPEC-009, SPEC-011, SPEC-016, SPEC-020, SPEC-021, SPEC-022

## Contexto

Os testes do web rodam no jsdom, que não mede layout: as conferências manuais em 360 px continuam pendentes em várias specs (`docs/agentes/estado-atual.md`), e a skill `desenhar-interface` depende de abrir cada tela à mão. Isso deixa passar rolagem lateral, alvo de toque pequeno e quebra de texto, e torna a revisão visual cara e repetitiva. Precisamos de um comando único que abra o web com a api simulada, capture as telas dos três perfis em 360, 768 e 1440 px e falhe quando houver rolagem lateral em 360 px.

## Decisão

- O **Playwright** entra como dependência de desenvolvimento do repositório, com versão fixa no `package.json` da raiz.
- Um script em `scripts/telas.mjs` sobe o web (Vite) com uma api simulada por interceptação de `/api/**` no navegador, autentica os três perfis e captura as telas em 360, 768 e 1440 px, salvando as imagens numa pasta temporária.
- O script falha com código de saída diferente de zero quando `document.documentElement.scrollWidth > clientWidth` em 360 px.
- A skill `desenhar-interface` passa a usar esse comando para a conferência visual; a comparação automática de imagens no CI fica fora do escopo.

## Alternativas consideradas

- **Continuar só com jsdom:** não mede layout e não resolve as conferências pendentes.
- **Cypress:** cobre o mesmo terreno, mas é mais pesado para um script de captura e não tem o mesmo controle de viewport e de contexto por perfil.
- **Puppeteer:** é a base do Playwright, mas sem o runner, os projetos por viewport e os utilitários de espera que o script usa.
- **Capturas manuais:** foi o que fizemos até aqui; depende de abrir tela por tela e não falha sozinho quando algo quebra.

## Consequências

- **Ganhamos:** um comando reproduzível para conferir 360/768/1440, menos revisão manual e uma barreira automática contra rolagem lateral.
- **Pagamos:** mais uma dependência de desenvolvimento e o download do navegador; o script precisa de manutenção quando uma tela ou rota muda; a captura não entra no CI por enquanto.
- **Rever quando:** o Playwright ficar pesado demais para o projeto ou o Vitest Browser Mode cobrir a captura com o mesmo custo.
- **Regra no código:** `package.json` (devDependency), `scripts/telas.mjs`, `docs/agentes/interface.md` e a skill `desenhar-interface`; a issue #278 acompanha a implementação.

---

Conferência antes de aceitar:

- [x] O contexto se entende sem ter participado da conversa
- [x] Há pelo menos uma alternativa real, com o motivo da recusa
- [x] Há pelo menos uma consequência negativa
- [x] A decisão diz onde é verificada (script e skill)
