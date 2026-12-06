export function renderErrorPage(): string {
  // No <style> element or inline event handler: the server CSP intentionally
  // blocks both. Presentation uses style attributes only.
  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <title>Algo deu errado</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="light dark" />
  </head>
  <body style="font:15px/1.5 system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:Canvas;color:CanvasText;display:grid;place-items:center;min-height:100vh;margin:0;padding:1.5rem;box-sizing:border-box">
    <div style="max-width:30rem;width:100%;text-align:center;padding:2rem;box-sizing:border-box">
      <div aria-hidden="true" style="width:3rem;height:3rem;border-radius:999px;display:grid;place-items:center;margin:0 auto 1rem;background:#dff5e8;color:#166534;font-size:1.5rem;font-weight:700">!</div>
      <h1 style="font-size:clamp(1.55rem,4vw,2rem);line-height:1.15;margin:0 0 .75rem">Algo deu errado.</h1>
      <p style="margin:0 auto 1.25rem;max-width:24rem">Lamentamos, mas não foi possível carregar esta página.</p>
      <div style="display:flex;gap:.75rem;justify-content:center;flex-wrap:wrap;margin-top:1.5rem">
        <form method="get" action="" style="margin:0">
          <button type="submit" style="padding:.75rem 1rem;border-radius:.75rem;font:inherit;font-weight:700;cursor:pointer;border:1px solid transparent;min-width:9.5rem;background:#166534;color:#fff">Tentar novamente</button>
        </form>
        <a href="/" style="padding:.75rem 1rem;border-radius:.75rem;font-weight:700;text-decoration:none;border:1px solid #cbd5e1;min-width:9.5rem;background:Canvas;color:CanvasText;box-sizing:border-box">Voltar ao início</a>
      </div>
      <p style="margin-top:1.25rem;font-size:.875rem">Se o problema persistir, tente novamente em alguns instantes.</p>
    </div>
  </body>
</html>`;
}
