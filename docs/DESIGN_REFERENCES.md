# Referências de design do Desabafo Amigo

Este documento adapta princípios gerais de produtos maduros ao contexto de
acolhimento do Desabafo Amigo. Não copiamos identidade, textos, telas ou
ativos de terceiros.

| Referência citada no vídeo | Princípio aplicado aqui                                                                                     |
| -------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Apple — animações          | Movimento curto, previsível e respeitando `prefers-reduced-motion`; sem parallax ou efeitos 3D decorativos. |
| Duolingo — onboarding      | Uma decisão por vez, progresso visível, voltar/pular e linguagem direta.                                    |
| Linear — interface         | Bordas nítidas, hierarquia densa mas legível, estados de foco e seleção consistentes.                       |
| Pentagram — tipografia     | Escala tipográfica clara, títulos com tracking ajustado e largura de leitura controlada.                    |
| Muji — minimalismo         | Superfícies planas, poucos ornamentos, sem glow, glass ou gradientes decorativos.                           |
| Airbnb — busca e filtros   | Busca textual, categorias em chips, contagem de resultados e limpeza rápida dos filtros.                    |
| Aesop — direção de arte    | Paleta calma e editorial, muito espaço em branco e cor usada com parcimônia.                                |
| Notion — dashboards        | Métricas agrupadas por assunto, números tabulares e leitura rápida sem cards chamativos.                    |
| Stripe — landing page      | Proposta clara, demonstração do produto, limites honestos e CTA principal evidente.                         |
| Framer — microinterações   | Hover, foco, pressionar e seleção com retorno imediato, sem deslocar o layout.                              |

## Regras práticas

- Priorizar conteúdo e próxima ação; decoração nunca compete com acolhimento
  ou emergência.
- Usar tokens semânticos (`background`, `card`, `border`, `primary`) em vez de
  cores fixas que quebram no tema claro/escuro.
- Cards são planos, com borda e raio consistente. Sombra só quando ajuda a
  separar uma camada temporária.
- Animações de entrada duram cerca de 450 ms ou menos e desaparecem com
  redução de movimento.
- Toda ação interativa tem alvo confortável, foco visível e estado ativo.

## Referências do mesmo propósito

| Referência       | Princípio aplicado aqui                                                                   |
| ---------------- | ----------------------------------------------------------------------------------------- |
| 7 Cups e CVV     | Proposta direta, linguagem humana e limites honestos para conversa com pessoa voluntária. |
| Crisis Text Line | Caminho curto até ajuda e explicação clara do que acontece depois.                        |
| TalkLife         | Tom de pertencimento, sem parecer clínica ou painel corporativo.                          |
| Wysa             | Ella identificada como IA, ferramentas opcionais e encaminhamento seguro.                 |
| Finch            | Humor e autocuidado leves, sem gamificação em contexto de crise.                          |
| Headspace e Calm | Biblioteca por necessidade, respiro visual e poucas escolhas por tela.                    |
| Day One          | Diário como caderno pessoal, com escrita sem distração.                                   |


## Paleta do logo (11/12/2026)

Cores extraídas de `src/assets/logo.png`: roxo profundo `#403060`, lavanda `#b0a0d0`/`#c0a0d0` e rosa `#e08090`/`#f0b0b0`. Os tokens em `src/styles.css` usam roxo como primária, lavanda em superfícies suaves e rosa como destaque, nos temas claro e escuro, mesclados com o layout antigo e sem o laranja do modo noite quente.

## Fontes indicadas em 20/12/2026 (Mobbin, Dribbble, 21st.dev, Awwwards, Behance)

Princípios públicos adaptados, sem copiar assets, textos ou design proprietário:

| Fonte | Princípio aplicado |
| --- | --- |
| Mobbin | Fluxos reais de saúde: mostrar as superfícies centrais antes de pedir dados/permissões; permissão só depois de valor percebido. Push desceu para depois do check-in de humor. |
| Dribbble | Bem-estar sem linguagem de produtividade: sem sequência/pontos/cobrança, check-in de um toque com círculos suaves por peso emocional, sem emoji. |
| 21st.dev | Componentes acessíveis: foco visível, alvos de 44px, movimento reduzido respeitado, contraste real nos CTAs. |
| Awwwards | Respiro, tipografia editorial e hierarquia clara; rostos reais (Ella) em vez de ilustração genérica; CTA evidente. |
| Behance | Sistema consistente e linguagem sem culpa; apoio urgente acessível sem alarmar a tela principal; listas divididas em vez de grade de cards iguais. |
