import { isImageMediaType } from "@/lib/attachments";
import { getApiUser } from "@/server/auth/dal";
import { getAttachment } from "@/server/queries/chats";

/** GET /api/attachments/<id>: gambar lampiran pesan chat. */
export async function GET(_request: Request, ctx: RouteContext<"/api/attachments/[id]">) {
  const user = await getApiUser();
  if (!user) return new Response("Silakan login terlebih dahulu.", { status: 401 });
  const { id } = await ctx.params;
  const file = await getAttachment(id, user);
  if (!file || !isImageMediaType(file.mediaType)) {
    return new Response("Lampiran tidak ditemukan.", { status: 404 });
  }
  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.mediaType,
      "Content-Length": String(file.data.length),
      // Isi lampiran tidak pernah berubah (ID baru untuk tiap gambar).
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
