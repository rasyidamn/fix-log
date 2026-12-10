import { listRecentChats } from "@/server/queries/chats";

import { RecentChatsMenu } from "./recent-chats-menu";

const LIMIT = 15;

/** Daftar chat terbaru di sidebar (server component, dibungkus Suspense di layout). */
export async function RecentChats() {
  const chats = await listRecentChats(LIMIT + 1);
  return <RecentChatsMenu chats={chats.slice(0, LIMIT)} hasMore={chats.length > LIMIT} />;
}
