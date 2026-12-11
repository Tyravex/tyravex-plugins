import { SupportCenterScreen } from "@/plugins/support-center/runtime/components/layout/SupportCenterScreen";

export function SupportCenterPage({
  preview = false,
  staff = false,
}: {
  preview?: boolean;
  staff?: boolean;
}) {
  return <SupportCenterScreen preview={preview} staff={staff} />;
}
