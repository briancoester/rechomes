import { requireAdmin } from "@/lib/auth";
import NewClientForm from "@/components/NewClientForm";

export const dynamic = "force-dynamic";

export default async function NewClient() {
  await requireAdmin();
  return <NewClientForm />;
}
