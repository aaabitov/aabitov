import { GameRoomScreen } from "@/components/game-room-screen";

export default async function GameRoomPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;

  return <GameRoomScreen sessionId={sessionId} />;
}
