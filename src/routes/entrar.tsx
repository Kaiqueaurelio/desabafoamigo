import { createFileRoute, redirect } from "@tanstack/react-router";

// Compatibilidade com links/PWA antigos: /entrar?intencao=ella|voluntario
export const Route = createFileRoute("/entrar")({
  validateSearch: (s: Record<string, unknown>): { intencao?: string } => ({
    intencao: typeof s.intencao === "string" ? s.intencao : undefined,
  }),
  beforeLoad: ({ search }) => {
    const next =
      search.intencao === "ella"
        ? "/ia"
        : search.intencao === "voluntario"
          ? "/conversar"
          : "/inicio";
    throw redirect({ to: "/auth", search: { next, guest: true } });
  },
  component: () => null,
});
