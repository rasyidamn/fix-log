import "server-only";

/**
 * Jawaban AI yang sedang dialirkan, per chat (satu proses server).
 * - Mencegah dua jawaban bersamaan untuk chat yang sama (mis. dua tab).
 * - Tombol Stop membatalkan jawaban lewat AbortController di sini.
 */
const g = globalThis as unknown as { __fixlogActiveStreams?: Map<string, AbortController> };
export const activeStreams = (g.__fixlogActiveStreams ??= new Map<string, AbortController>());
