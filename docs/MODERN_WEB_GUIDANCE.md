# Modern Web Guidance aplicado

Fonte oficial: Chrome for Developers / GoogleChrome `modern-web-guidance`.
CLI usada sem telemetria: `npx modern-web-guidance@latest ... --telemetry=false`.
Guias consultados: forms, accessibility, performance, responsive-design,
optimize-image-priority, install-web-app. `legacy-scan` rodado no repositório.

Aplicado (sem mudar identidade, dados, áreas separadas ou sessão):
- Enter nos chats seguro para IME (`isComposing`), sem enviar no meio da composição.
- Payload "lembrar e-mail" com TextEncoder/TextDecoder (sem `escape`/`unescape`).
- Foto da Ella no hero com dimensões, `fetchPriority="high"` e `decoding="async"`;
  abaixo da dobra com `loading="lazy"` (menos layout shift).
- Busca do Relaxar com `name`, sem autocorreção e `enterKeyHint="search"`.
- `text-size-adjust: 100%` para escala de texto previsível no celular.

Já existia e foi mantido: autocomplete correto (e-mail/senha/código único),
`inputMode` numérico/telefone, foco visível global, `100dvh`, alvos de toque
de 44px, menu inferior enxuto e botão Atualizar do PWA.
