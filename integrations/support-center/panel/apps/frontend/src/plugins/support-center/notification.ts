import { supportTicketPath } from "@/plugins/support-center/paths";
import { SUPPORT_NOTIFICATION_EVENTS } from "./contracts";
import type { PluginNotificationPresentation } from "@/features/plugins/sdk/frontend-plugin";
export function supportNotification(content: string): PluginNotificationPresentation | undefined {
    if (content.startsWith("tyravex:support:v1:") &&
        content.length < 2000) {
        try {
            const data = JSON.parse(content.slice("tyravex:support:v1:".length));
            if (data &&
                typeof data.ticketId === "string" &&
                /^[a-f0-9-]{36}$/.test(data.ticketId) &&
                typeof data.serviceId === "string" &&
                /^[a-zA-Z0-9_-]{1,100}$/.test(data.serviceId) &&
                typeof data.serviceName === "string" &&
                data.serviceName.length <= 200 &&
                typeof data.staff === "boolean") {
                const event = SUPPORT_NOTIFICATION_EVENTS.includes(data.event)
                    ? data.event
                    : null;
                return {
                    kind: "info",
                    namespace: "plugin.tyravex.support-center",
                    titleKey: event ? `notification_${event}` : "notification",
                    descriptionKey: "notificationBody",
                    href: supportTicketPath(data.ticketId, data.staff),
                    severity: event === "STATUS_RESOLVED"
                        ? "success"
                        : event === "ACCESS_REQUESTED" || event === "ACCESS_REJECTED"
                            ? "warning"
                            : "info",
                    serviceId: data.serviceId,
                    serviceName: data.serviceName,
                    reference: `#${data.ticketId}`,
                };
            }
        }
        catch {
            /* Legacy support codes are handled below. */
        }
    }
    const support = /^tyravex:support:v1:([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/.exec(content);
    if (support)
        return {
            kind: "info",
            namespace: "plugin.tyravex.support-center",
            titleKey: "notification",
            descriptionKey: "notificationBody",
            href: supportTicketPath(support[1]),
            severity: "info",
        };
}
