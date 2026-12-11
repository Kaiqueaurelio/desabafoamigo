# Funcionamento offline

O Desabafo Amigo usa um único service worker (`public/sw.js`) para cache seguro e Web Push.

## O que funciona sem internet

- Páginas públicas já visitadas: início, sobre, voluntariado, privacidade, termos, relaxar e página offline.
- Assets estáticos da mesma origem já carregados, como JavaScript, CSS, fontes e imagens.
- Registro de humor e diário emocional: o registro é guardado no aparelho, aparece como pendente e sincroniza automaticamente quando a conexão volta.

## Sincronização

- Cada registro recebe um UUID no aparelho antes de ser guardado.
- A fila é separada por usuário e só sincroniza com a sessão do mesmo usuário.
- O envio usa `upsert` com `ignoreDuplicates`, evitando duplicação se a resposta da rede se perder.
- Conversas, IA, fila de voluntários, autenticação e admin continuam exigindo internet.

## Privacidade e limites

- API, autenticação, admin e páginas privadas não entram no cache de HTML.
- O texto pendente do diário fica no armazenamento local do navegador até sincronizar; por isso a interface avisa que ele está guardado neste aparelho.
- Limpar os dados do navegador antes da sincronização pode apagar registros pendentes.
