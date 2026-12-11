import { useEffect, useState } from "react";
import { CloudUpload, WifiOff } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  OFFLINE_MOOD_QUEUE_EVENT,
  readPendingMoodEntries,
  syncPendingMoodEntries,
} from "@/lib/offlineMoodQueue";

export function OfflineSyncStatus() {
  // Alguns navegadores informam navigator.onLine=false mesmo com rede.
  // O aviso só aparece após um evento offline real ou com registro pendente.
  const [online, setOnline] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    let disposed = false;

    async function refreshAndSync() {
      const { data } = await supabase.auth.getSession();
      const userId = data.session?.user.id;
      if (disposed) return;
      setPendingCount(userId ? readPendingMoodEntries(userId).length : 0);
      if (userId && navigator.onLine) {
        await syncPendingMoodEntries(userId);
        if (!disposed) setPendingCount(readPendingMoodEntries(userId).length);
      }
    }

    function handleOnline() {
      setOnline(true);
      void refreshAndSync();
    }
    function handleOffline() {
      setOnline(false);
      void refreshAndSync();
    }

    void refreshAndSync();
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener(OFFLINE_MOOD_QUEUE_EVENT, refreshAndSync);
    const { data } = supabase.auth.onAuthStateChange(() => void refreshAndSync());

    return () => {
      disposed = true;
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener(OFFLINE_MOOD_QUEUE_EVENT, refreshAndSync);
      data.subscription.unsubscribe();
    };
  }, []);

  if (online && pendingCount === 0) return null;

  return (
    <div
      role="status"
      className="fixed inset-x-3 bottom-20 z-50 mx-auto flex max-w-md items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground shadow-lg sm:bottom-4"
    >
      {online ? (
        <CloudUpload className="size-4 shrink-0 text-primary" aria-hidden />
      ) : (
        <WifiOff className="size-4 shrink-0 text-primary" aria-hidden />
      )}
      <span>
        {!online
          ? pendingCount > 0
            ? `Sem internet. ${pendingCount} ${pendingCount === 1 ? "registro guardado" : "registros guardados"} neste aparelho.`
            : "Sem internet. O diário continua disponível neste aparelho."
          : `Sincronizando ${pendingCount} ${pendingCount === 1 ? "registro" : "registros"} do diário…`}
      </span>
    </div>
  );
}
