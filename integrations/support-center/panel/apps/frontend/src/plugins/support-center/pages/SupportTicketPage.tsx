import { SupportCenterScreen } from "@/plugins/support-center/runtime/components/layout/SupportCenterScreen";

export function SupportTicketPage({ staff = false }: { staff?: boolean }) {
  return <SupportCenterScreen staff={staff} detail />;
}
