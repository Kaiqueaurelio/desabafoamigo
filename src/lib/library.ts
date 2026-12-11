import { supabase } from "@/integrations/supabase/client";
import {
  DEFAULT_SUPABASE_URL,
  DEFAULT_SUPABASE_PUBLISHABLE_KEY,
} from "@/integrations/supabase/public-config";
const BUCKET = "library-media";
/**
 * Retorna URL assinada (1h) para um caminho no bucket privado library-media.
 * Se o valor recebido já é uma URL http(s), devolve como está — permite
 * combinar arquivos hospedados no bucket com URLs externas curadas.
 */
export async function libraryMediaUrl(
  pathOrUrl: string | null | undefined,
): Promise<string | null> {
  if (!pathOrUrl) return null;
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(pathOrUrl, 3600);
  if (error) return null;
  return data.signedUrl;
}

const LIBRARY_MIME_TYPES: Record<"audio" | "image", ReadonlySet<string>> = {
  audio: new Set([
    "audio/mpeg",
    "audio/mp4",
    "audio/x-m4a",
    "audio/wav",
    "audio/x-wav",
    "audio/ogg",
    "audio/webm",
    "audio/aac",
    "audio/flac",
  ]),
  image: new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "image/avif",
    "image/heic",
    "image/heif",
  ]),
};

export const LIBRARY_FILE_LIMITS = {
  audio: 50 * 1024 * 1024,
  image: 5 * 1024 * 1024,
} as const;

export function validateLibraryFile(file: Pick<File, "size" | "type">, kind: "audio" | "image") {
  const limit = LIBRARY_FILE_LIMITS[kind];
  if (file.size > limit) {
    throw new Error(
      kind === "audio"
        ? "Arquivo muito grande. O limite para áudio é 50 MB."
        : "Arquivo muito grande. O limite para imagem é 5 MB.",
    );
  }
  if (!LIBRARY_MIME_TYPES[kind].has(file.type)) {
    throw new Error(
      kind === "audio"
        ? "Formato de áudio não suportado. Use MP3, M4A, WAV, OGG, WebM, AAC ou FLAC."
        : "Formato de imagem não suportado. Use JPG, PNG, WebP, GIF, AVIF ou HEIC.",
    );
  }
}

type TusResponse = {
  status: number;
  uploadOffset: number | null;
  location: string | null;
};

function tusRequest({
  method,
  url,
  headers,
  body,
  onUploadProgress,
}: {
  method: "POST" | "PATCH" | "HEAD";
  url: string;
  headers: Record<string, string>;
  body?: Blob;
  onUploadProgress?: (loaded: number) => void;
}): Promise<TusResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    Object.entries(headers).forEach(([key, value]) => {
      if (value) xhr.setRequestHeader(key, value);
    });
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onUploadProgress?.(event.loaded);
    };
    xhr.onload = () => {
      const rawOffset = xhr.getResponseHeader("Upload-Offset");
      resolve({
        status: xhr.status,
        uploadOffset: rawOffset === null ? null : Number(rawOffset),
        location: xhr.getResponseHeader("Location"),
      });
    };
    xhr.onerror = () => reject(new Error("Conexão interrompida durante o upload."));
    xhr.ontimeout = () => reject(new Error("O upload demorou demais e foi interrompido."));
    xhr.timeout = 120_000;
    xhr.send(body);
  });
}

function isRetryableTusStatus(status: number) {
  return status === 408 || status === 409 || status === 425 || status === 429 || status >= 500;
}

export async function uploadLibraryFile(
  file: File,
  kind: "audio" | "image",
  onProgress?: (percent: number) => void,
): Promise<string> {
  validateLibraryFile(file, kind);
  const ext = file.name.split(".").pop() ?? (kind === "audio" ? "mp3" : "jpg");
  const path = `${kind}/${crypto.randomUUID()}.${ext}`;

  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || !sessionData.session?.access_token) {
    throw new Error("Sessão expirada. Entre novamente para enviar arquivos.");
  }

  const projectUrl = (import.meta.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/$/, "");
  const apiKey =
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    import.meta.env.VITE_SUPABASE_ANON_KEY ||
    DEFAULT_SUPABASE_PUBLISHABLE_KEY;
  const authHeaders = {
    apikey: apiKey,
    Authorization: `Bearer ${sessionData.session.access_token}`,
  };
  const chunkSize = 6 * 1024 * 1024;

  try {
    const endpoint = `${projectUrl}/storage/v1/upload/resumable`;
    const created = await tusRequest({
      method: "POST",
      url: endpoint,
      headers: {
        ...authHeaders,
        "Tus-Resumable": "1.0.0",
        "Upload-Length": String(file.size),
        "Upload-Metadata": `bucketName ${btoa(BUCKET)},objectName ${btoa(path)},contentType ${btoa(
          file.type || (kind === "audio" ? "audio/mpeg" : "image/jpeg"),
        )},cacheControl ${btoa("3600")}`,
        "x-upsert": "false",
      },
    });
    if (created.status < 200 || created.status >= 300 || !created.location) {
      throw new Error(`Não foi possível iniciar o upload (${created.status}).`);
    }

    const uploadUrl = new URL(created.location, endpoint).toString();
    let offset = 0;

    while (offset < file.size) {
      const chunkStart = offset;
      const chunk = file.slice(chunkStart, Math.min(chunkStart + chunkSize, file.size));
      let lastError: Error | null = null;
      let advanced = false;

      for (let attempt = 0; attempt < 3 && !advanced; attempt += 1) {
        try {
          const response = await tusRequest({
            method: "PATCH",
            url: uploadUrl,
            headers: {
              ...authHeaders,
              "Tus-Resumable": "1.0.0",
              "Upload-Offset": String(chunkStart),
              "Content-Type": "application/offset+octet-stream",
            },
            body: chunk,
            onUploadProgress: (loaded) => {
              onProgress?.(Math.min(99, Math.round(((chunkStart + loaded) / file.size) * 100)));
            },
          });

          if (response.status >= 200 && response.status < 300) {
            if (
              response.uploadOffset === null ||
              !Number.isFinite(response.uploadOffset) ||
              response.uploadOffset <= chunkStart
            ) {
              throw new Error("O servidor não confirmou o progresso do upload.");
            }
            offset = response.uploadOffset;
            advanced = true;
            break;
          }

          lastError = new Error(`Erro no upload (${response.status}).`);
          if (!isRetryableTusStatus(response.status)) break;
        } catch (error) {
          lastError = error instanceof Error ? error : new Error("Falha no upload.");
        }

        if (attempt < 2) {
          // Recover the server-side offset before retrying. If the previous
          // chunk actually landed, continue from there instead of resending it.
          try {
            const head = await tusRequest({
              method: "HEAD",
              url: uploadUrl,
              headers: { ...authHeaders, "Tus-Resumable": "1.0.0" },
            });
            if (
              head.status >= 200 &&
              head.status < 300 &&
              head.uploadOffset !== null &&
              Number.isFinite(head.uploadOffset) &&
              head.uploadOffset > chunkStart
            ) {
              offset = head.uploadOffset;
              advanced = true;
              break;
            }
          } catch {
            // The next PATCH retry is still worthwhile after a transient HEAD failure.
          }
          await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
        }
      }

      if (!advanced) throw lastError ?? new Error("Falha no upload.");
    }

    onProgress?.(100);
    return path;
  } catch (tusError) {
    // A multipart retry is only safe for a single-chunk file. For larger
    // files it hides the resumable failure and usually fails again.
    if (file.size > chunkSize) {
      throw tusError instanceof Error
        ? tusError
        : new Error("Falha no upload. Verifique a conexão e tente novamente.");
    }
    console.warn("Upload resumível falhou, usando upload padrão:", tusError);
    onProgress?.(50);
    const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
      cacheControl: "3600",
      upsert: false,
    });
    if (error) throw new Error(`Falha no upload: ${error.message}`);
    onProgress?.(100);
    return path;
  }
}
export async function removeLibraryFile(path: string) {
  if (!path || /^https?:\/\//i.test(path)) return;
  await supabase.storage.from(BUCKET).remove([path]);
}
export const AUDIO_CATEGORIES = [
  { id: "asmr", label: "ASMR" },
  { id: "meditacao", label: "Meditação guiada" },
  { id: "autoajuda", label: "Autoajuda" },
  { id: "natureza", label: "Sons da natureza" },
  { id: "sono", label: "Para dormir" },
  { id: "respiracao", label: "Respiração" },
] as const;

export function audioCategoryLabel(category: string) {
  return AUDIO_CATEGORIES.find((c) => c.id === category)?.label ?? category;
}
export const PHRASE_CATEGORIES = [
  { id: "acolhimento", label: "Acolhimento" },
  { id: "coragem", label: "Coragem" },
  { id: "autocuidado", label: "Autocuidado" },
  { id: "motivacao", label: "Motivação" },
  { id: "respiracao", label: "Respiração" },
  { id: "emocoes", label: "Emoções" },
] as const;
export const IMAGE_CATEGORIES = [
  { id: "acolhimento", label: "Acolhimento" },
  { id: "natureza", label: "Natureza" },
  { id: "abstrato", label: "Abstrato" },
] as const;
