import SharedCode from "@/components/SharedCode";

export default async function SharePage({ params }: { params: Promise<{ shareId: string }> }) {
  const { shareId } = await params;
  return <SharedCode shareId={shareId} />;
}
