import { ListingForm } from "@/components/listings/ListingForm";

export default async function EditItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ListingForm itemId={id} />;
}
