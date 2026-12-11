# Lote 7 — Performance, dependências, CI/release e triagem de PRs

> Estado: código local validado, **sem publicação/deploy**. Base local:
> HEAD `8adfd6f` + lotes 5/6 locais não commitados. `.github/workflows/`
> **não foi editado** neste lote (sem permissão) — a correção está
> documentada abaixo para aplicação manual/autorizada.

## 1. Performance — o que mudou e ganho medido

Build de produção (`bun run build`) antes/depois, mesmo checkout:

| Métrica                                                           |                        Antes |                 Depois |                                              Diferença |
| ----------------------------------------------------------------- | ---------------------------: | ---------------------: | -----------------------------------------------------: |
| `dist/client` total                                               |                  3.382.346 B |            2.375.652 B |                              **−1.006.694 B (−29,8%)** |
| JS cliente (soma dos chunks)                                      |   2.383.035 B (167 arquivos) |      2.002.012 B (163) |                                             −381.023 B |
| Entry `index-*.js`                                                |       593.600 B (gz 170.292) | 593.519 B (gz 170.256) |                                       −81 B (ver nota) |
| Chunk framer-motion (`proxy-*.js`)                                |        120.927 B (gz 38.735) |  124.921 B (gz 40.177) | continua existindo, mas **fora da landing e do shell** |
| Chunks html2canvas + canvg (`index.es`) + DOMPurify (`purify.es`) | 199.409 + 151.424 + 29.023 B |    0 (stub de ~0,3 KB) |                                         **−379.856 B** |
| `public/` (ícones)                                                |                720 KB aprox. |                 136 KB |        **−~599 KB** (duplicado removido + quantização) |
| `bun.lock`                                                        |                    332.055 B |              222.285 B |                                             −109.770 B |

### 1.1 framer-motion fora da landing e do shell

- `src/components/LandingMotion.tsx`: reescrito sem framer-motion
  (CSS transition + IntersectionObserver, mesma API usada:
  `MotionStagger`, `MotionItem`, `useSmoothAnchors`). Exports mortos
  `MagneticWrap`, `Parallax`, `MarqueeRow` removidos (zero usos).
- `src/routes/index.tsx`: `motion.*` substituído por tags + utilitário
  existente `animate-fade-in-up` / componente `Reveal` já presente
  (ganhou prop `as` para preservar semântica `span/h2/p`).
- `src/components/RouteFade.tsx`: fade do shell autenticado em CSS puro.
- Resultado verificado nos chunks: `routes-*.js` (landing) e
  `route-*.js` (shell autenticado) **não importam mais `proxy-*.js`**;
  o primeiro carregamento da landing e do app autenticado deixa de
  baixar ~121 KB raw / ~39 KB gz de framer-motion. A lib continua
  apenas nas rotas com animação complexa (`ia`, `respirar`,
  `minha-fila`, `EllaVoiceMode`), carregadas sob demanda.
- `prefers-reduced-motion` e `.a11y-reduce-motion`: respeitados pelas
  regras globais de `styles.css` + checagem no `LandingMotion`.
- Nota honesta: o **entry de ~594 KB não era framer-motion** (é o
  compartilhado root/router/react-query/supabase/sonner). Ele não
  encolheu neste lote; reduzi-lo exige outra frente (ex.: lazy do
  `Toaster`/prompts do root, revisão do que o root importa), com risco
  de hidratação — não feito sem prova visual.

### 1.2 jsPDF: já era dynamic import; opcionais viraram stub

- `downloadPdf` em `src/lib/transcriptExport.ts` **já** fazia
  `await import("jspdf")` — o chunk do jsPDF (398.687 B) só baixa ao
  clicar em exportar PDF na rota `consulta.$id`.
- O problema restante: o bundler emitia os chunks das opcionais do
  jsPDF (html2canvas, DOMPurify, canvg = 379.856 B) mesmo sem nenhum
  uso de HTML→PDF/SVG→PDF no código (grep: zero `.html(`,
  `addSvgAsImage`, `html2canvas`, `DOMPurify` em `src/`).
- Correção: alias em `vite.config.ts` para
  `src/lib/jspdf-optional-dep-stub.ts`, que lança erro explícito se
  algum dia `doc.html()`/`addSvgAsImage()` forem chamados. Para
  reverter: remover os aliases e instalar as libs.
- Ganho real: tamanho de deploy/dist e de cache de assets; o usuário
  já não baixava esses chunks (só seriam buscados dentro de `html()`).

### 1.3 Favicon/ícones: deduplicação + quantização

- `public/favicon.png` e `public/icon-512.png` eram **idênticos**
  (mesmo MD5, 220.661 B). `favicon.png` removido;
  `rel="icon"` agora aponta para `/favicon-32.png` (32×32) e
  og:image/twitter:image/JSON-LD para `/icon-512.png`.
- Todos os ícones quantizados para paleta de 256 cores (dithering
  Floyd–Steinberg, dimensões e alpha preservados; comparação visual
  lado a lado sem diferença perceptível no tamanho de exibição):
  icon-512 220.661→49.741; icon-maskable-512 154.451→31.157;
  icon-192 43.748→12.147; icon-maskable-192 30.639→7.205;
  apple-touch-icon 39.435→11.033; favicon-32 2.284→1.743.
- `manifest.webmanifest` inalterado (mesmos arquivos/tamanhos/purposes).
- **Sobreposição com lote 6 (necessária):** `public/sw.js` precacheava
  `/favicon.png` via `cache.addAll` (falha total se um item 404).
  Removida essa linha e bump dos caches `public-html-v6→v7` /
  `app-assets-v6→v7` para purgar o duplicado já cacheado. É a única
  alteração em arquivo dos lotes 5/6. Precache de ícones cai de
  ~490 KB para ~107 KB.

## 2. Dependências e componentes órfãos

Método: grep de imports em `src/`, `tests/` e configs para cada dep;
para UI, importadores externos + internos (transitivo). Só removido o
comprovadamente sem uso.

### 2.1 Componentes UI removidos (28) + hook órfão (1)

`src/components/ui/`: aspect-ratio, avatar, breadcrumb, calendar,
carousel, chart, checkbox, collapsible, command, context-menu, drawer,
dropdown-menu, form, hover-card, input-otp, label, menubar,
navigation-menu, pagination, popover, radio-group, resizable,
scroll-area, separator, sidebar, slider, toggle, toggle-group.
Mais `src/hooks/use-mobile.tsx` (só era usado pelo sidebar) e
`public/favicon.png`. **Total: 30 arquivos deletados** — na publicação
via snapshot, cada um precisa de `delete_file` explícito.
Restam 18 componentes UI, todos com importador real. `components.json`
(shadcn) mantido: um futuro `shadcn add` recria o que for necessário.

### 2.2 Dependências removidas (28 runtime + 5 dev)

Runtime: `@hookform/resolvers`, `date-fns`, `embla-carousel-autoplay`,
`embla-carousel-react`, `cmdk`, `input-otp`, `react-day-picker`,
`react-hook-form`, `react-resizable-panels`, `recharts`, `vaul` e os
Radix exclusivos dos componentes removidos (aspect-ratio, avatar,
checkbox, collapsible, context-menu, dropdown-menu, hover-card, label,
menubar, navigation-menu, popover, radio-group, scroll-area, separator,
slider, toggle, toggle-group).
Dev: `@testing-library/user-event`, `@vitest/ui`, `drizzle-orm`
(schema em branco, zero import), `vite-plugin-pwa`, `workbox-window`
(SW é manual em `public/sw.js`).
`bun.lock` regenerado com `bun install --lockfile-only`: só deleções
(+4 linhas: spec do zod e 3 hoists), sem bump de versão de nada.

### 2.3 Mantidas de propósito (sem import direto, mas com motivo)

- `@tanstack/router-plugin`: pin de versão do plugin usado
  internamente pelo TanStack Start.
- `@lovable.dev/vite-plugin-dev-server-bridge`,
  `@lovable.dev/vite-plugin-hmr-gate`, `lovable-tagger`: tooling da
  plataforma Lovable (citados no `bunfig.toml`); remover pode quebrar
  o ambiente Lovable sem ganho de bundle.
- `eslint-config-prettier`: peer dependency do
  `eslint-plugin-prettier/recommended`.
- `wrangler`, `@types/*`, `react-dom`: CLI/tipos/implicit runtime.

### 2.4 zod e nitro

- `zod`: `^3.24.2` → **`^3.25.76`**. O range antigo permitia versão
  abaixo do piso exigido pelos peers instalados
  (`@ai-sdk/*` exigem `zod ^3.25.76 || ^4.1.8`); a versão já resolvida
  no lock é 3.25.76, então é só alinhar o range — zero mudança de
  código/lock de versão.
- `nitro`: **mantido** em `^3.0.261103-rc`. Prova: `npm view nitro
dist-tags` retorna `latest: 3.0.261103-rc` — não existe 3.x estável
  para trocar; o RC é o canal atual do Nitro 3 usado pelo plugin da
  Vercel. Reavaliar quando sair estável.

## 3. CI/release duplicado — correção exata (NÃO aplicada)

Diagnóstico (leitura de `.github/workflows/`):

1. `ci.yml` tem 3 jobs: `build-dev` (lint/typecheck/test/build:dev,
   linhas 17–65), `build-prod` (rebuild produção, 67–102) e
   `release` (104–177: em todo push na main cria tag
   `vAAAA.MM.DD-<sha>` e GitHub Release com zip/tar do dist).
2. `release.yml` (tag `v*` ou manual) refaz build:prod e cria/atualiza
   a Release da tag. Como o job `release` do `ci.yml` **cria uma tag
   `v*`**, ele dispara o `release.yml` em seguida: build de produção
   duplicado + segunda publicação na mesma tag (`--clobber`).
3. Efeito colateral: toda push na main vira uma Release pública
   (ruído), e cada PR paga dois builds completos sequenciais
   (dev + prod) com dois uploads de `dist/` retidos por 14 dias.

Correção recomendada (aplicar com permissão de workflows):

1. **Apagar o job `release` inteiro do `ci.yml`** (linhas 104–177).
   Release passa a ter um único caminho: `release.yml`, disparado por
   tag explícita `v*` ou manualmente. Se o desejo for release
   automática a cada push na main, manter o job do `ci.yml` e apagar
   o `release.yml` — mas não os dois.
2. **Fundir `build-dev` + `build-prod` num job só**: manter
   lint/typecheck/test e trocar o passo `bun run build:dev` por
   `bun run build:prod`, apagando o job `build-prod` (linhas 67–102)
   e o upload duplicado de dist. Build de produção é o que vai ao ar;
   o build dev não valida nada que o prod + testes já não validem.
   (Se quiserem manter os dois modos, usar `strategy.matrix` num job
   só, sem `needs` sequencial.)
3. Opcional: `e2e.yml` roda nos mesmos eventos do `ci.yml`; pode
   virar job do `ci.yml` reaproveitando install/cache, ou manter
   separado se o tempo de fila importar — não é duplicação de release.
4. Nota: o `ci.yml` local já tem uma modificação fora deste lote
   (linha 177: `TAG="v${{ github.run_id }}"` →
   `TAG="${{ steps.tag.outputs.value }}"`), que corrige a tag do
   `gh release create` para bater com a tag computada — se o job
   `release` for mantido, essa correção precisa ir junto; se o job
   for apagado (item 1), ela se torna desnecessária.

## 4. Triagem das PRs antigas (somente leitura, nada fechado)

Limitação: os refs remotos locais estão desatualizados
(`origin/main` local = `6b7704c`, lote 5) e o git local **não mapeia
número de PR → branch**. A triagem abaixo é por branch remota
existente (12 branches, nov/2026); quem for fechar deve casar
#10/#9/#8/#7/#6/#5/#1 com a branch pelo nome no GitHub. Todas estão
36–325 commits atrás da main atual: **nenhuma deve ser mergeada
direto**; o caminho é fechar ou extrair item pontual em PR novo.

| Branch                               | Atrás | Análise                                                                                                                     | Recomendação                                                                                                            |
| ------------------------------------ | ----: | --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `ci/fix-aichat-prettier-20261124`    |    36 | 1 arquivo, só formatação; `aiChat.functions.ts` mudou muito desde então                                                     | Fechar sem merge                                                                                                        |
| `feat/ella-live-voice`               |    77 | Live voice já está na main (EllaVoiceMode, live-relay, lotes)                                                               | Fechar sem merge; cherry-pick só se faltar fix específico, com teste                                                    |
| `feat/ella-live-voice-mode`          |    77 | Idem, variante da mesma feature                                                                                             | Fechar sem merge                                                                                                        |
| `fix/cloudflare-supabase-server-env` |    98 | `server-env`/`ai-gateway` evoluíram na main                                                                                 | Fechar sem merge                                                                                                        |
| `fix/global-app-error-recovery`      |    96 | `recoverAppFromRootError` já na main                                                                                        | Fechar (incorporada)                                                                                                    |
| `fix/ios-auth-load-failed`           |    97 | Classificação "Load failed" já em `authErrors.ts`                                                                           | Fechar (incorporada)                                                                                                    |
| `fix/library-audio-upload-resumable` |    39 | Upload TUS resumable já em `library.ts`                                                                                     | Fechar (incorporada)                                                                                                    |
| `fix/lovable-ai-fallback`            |    98 | Fallback Lovable já em `ai-gateway.server.ts`                                                                               | Fechar (incorporada)                                                                                                    |
| `fix/security-and-ai-ops-audit`      |    79 | Grande (42 commits): csrf-middleware, `admin.respostas-ia`, migration — **não estão na main**; toca `ci.yml`/`package.json` | **Não fechar sem decisão**; não mergear direto — auditar o que ainda vale contra lotes 1–6 e extrair em PR novo pequeno |
| `fix/unlimited-audio-upload-storage` |    36 | `aiAudioUpload.ts` + migration de storage não estão na main                                                                 | Decisão de produto/custo; se quiser, PR novo com revisão de abuso/custo — não mergear direto                            |
| `hackathon/safety-hardening`         |   325 | aiSafety/testes já expandidos na main; lint-só-alterados obsoleto (hoje lint completo)                                      | Fechar sem merge                                                                                                        |
| `script/upload-asmr-library`         |    36 | Script novo isolado (`scripts/upload-asmr.ts`), sem conflito provável                                                       | Único candidato a cherry-pick simples se ainda útil; senão fechar                                                       |

## 5. Validações executadas

- `bun run typecheck` — ok.
- `bun run test` — 90 testes ok (89 anteriores + 1 novo do stub),
  1 skipped pré-existente.
- ESLint nos arquivos alterados do lote — 0 erros (1 warning
  pré-existente de react-refresh pelo hook exportado em
  `LandingMotion.tsx`, já existia).
- `bun run build` — ok; chunks medidos na seção 1.
- `git diff --check` — ok.
- Não executado: e2e/Playwright e conferência visual no navegador
  (landing/shell sem framer e ícones quantizados merecem um olhar
  antes de publicar).
