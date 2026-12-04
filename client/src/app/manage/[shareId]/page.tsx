import ShareManager from "@/components/ShareManager";

export default async function ManagePage({ params }: { params: Promise<{ shareId: string }> }) {
  const { shareId } = await params;
  return <ShareManager shareId={shareId} />;
}
