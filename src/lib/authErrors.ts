const NETWORK_FAILURE_PATTERN =
  /load failed|failed to fetch|fetch failed|networkerror|network request failed|internet connection.*offline|network is unreachable|err_network|connection timed out|timed out/i;

function readErrorMessage(error: unknown): string {
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && "message" in error) {
    const message = (error as { message?: unknown }).message;
    return typeof message === "string" ? message : "";
  }
  return "";
}

/**
 * Safari/WebKit commonly reports failed browser requests as the generic
 * TypeError message "Load failed". Keep this classification narrow so that
 * invalid credentials and normal Auth API responses are never retried.
 */
export function isNetworkError(error: unknown): boolean {
  return NETWORK_FAILURE_PATTERN.test(readErrorMessage(error));
}

/**
 * Converts low-level Supabase/browser errors into safe, actionable copy.
 * Technical details from the server are intentionally not shown to end users.
 */
export function getAuthErrorMessage(error: unknown, isOnline?: boolean): string {
  if (isNetworkError(error)) {
    if (isOnline === false) {
      return "Seu dispositivo está sem conexão com a internet. Conecte-se e tente novamente.";
    }

    return "Não foi possível conectar ao serviço de login. Verifique sua conexão e tente novamente. Se a internet estiver funcionando, tente novamente em instantes.";
  }

  const message = readErrorMessage(error).toLowerCase();
  if (message.includes("rate limit") || message.includes("too many requests")) {
    return "Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.";
  }
  if (message.includes("redirect") || message.includes("not allowed")) {
    return "O link de recuperação não está liberado para este endereço. Avise a equipe do Desabafo Amigo.";
  }
  if (message.includes("sending") || message.includes("smtp") || message.includes("email")) {
    return "Não foi possível enviar o e-mail agora. Tente novamente em alguns minutos.";
  }

  return "Não foi possível concluir seu acesso. Confira seus dados e tente novamente.";
}
