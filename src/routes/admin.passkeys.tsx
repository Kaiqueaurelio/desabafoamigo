import { createFileRoute, Link } from "@tanstack/react-router";
import { AdminTopBar } from "@/components/AdminSidebar";
import { ensureAdminAal2 } from "@/lib/adminGuard";
import { ArrowLeft, KeyRound } from "lucide-react";

export const Route = createFileRoute("/admin/passkeys")({
  ssr: false,
  beforeLoad: async () => {
    await ensureAdminAal2();
  },
  component: AdminPasskeys,
});

function AdminPasskeys() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-8 space-y-6">
      <AdminTopBar />
      <Link
        to="/admin"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Voltar ao painel
      </Link>
      <div className="rounded-2xl border border-border bg-card p-6">
        <div className="flex items-start gap-3">
          <KeyRound className="mt-0.5 h-5 w-5 text-primary" />
          <div>
            <h1 className="text-xl font-semibold text-primary">Chaves de acesso indisponíveis</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              O cadastro e o login por passkey ainda não estão ativos no servidor. Para manter a
              conta protegida, continue usando senha e o código de 6 dígitos.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
