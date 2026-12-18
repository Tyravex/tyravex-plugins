export const PLUGIN_ID = 'tyravex.discord-notifications';
export const NAMESPACE = 'plugin.tyravex.discord-notifications';
export const EVENTS = [
  'operation.completed',
  'operation.failed',
  'backup.completed',
  'backup.failed',
  'schedule.completed',
  'schedule.failed',
  'schedule.skipped',
  'service.failed',
  'system.alert',
] as const;
export type EventKind = (typeof EVENTS)[number] | 'test';
export type Language = 'en' | 'pl' | 'de';
export const VARIABLES = [
  'panel.name',
  'service.name',
  'service.id',
  'event.name',
  'event.status',
  'event.action',
  'schedule.name',
  'event.time',
] as const;
export type Variable = (typeof VARIABLES)[number];
export const FIELD_KEYS = [
  'service.name',
  'service.id',
  'event.action',
  'schedule.name',
  'event.time',
] as const;
export interface MessageTemplate {
  username: string;
  avatarUrl: string;
  content: string;
  title: string;
  description: string;
  color: string;
  automaticColor: boolean;
  thumbnailUrl: string;
  imageUrl: string;
  footer: string;
  fields: (typeof FIELD_KEYS)[number][];
  timestamp: boolean;
}
export interface DiscordEvent {
  key: string;
  kind: EventKind;
  status: 'success' | 'error' | 'warning' | 'info';
  occurredAt: string;
  serviceId?: string;
  serviceName?: string;
  scheduleName?: string;
  action?: string;
  notification?: NotificationMetadata;
  recipientUserId?: number;
  incidentId?: string;
  sourceRevision?: number;
}
export interface Connection {
  id: string;
  version: number;
  name: string;
  scope: 'personal' | 'admin';
  enabled: boolean;
  language: Language;
  serviceIds: string[];
  events: EventKind[];
  template: MessageTemplate;
  hasWebhook: boolean;
  createdAt: string;
}
export interface Delivery {
  id: string;
  connectionId: string;
  connectionName?: string;
  event: DiscordEvent;
  status:
    'PENDING' | 'SENDING' | 'DELIVERED' | 'FAILED' | 'UNKNOWN' | 'CANCELLED';
  attempts: number;
  code: string | null;
  createdAt: string;
  finishedAt: string | null;
}
export interface PluginState {
  available: boolean;
  canManageAdmin: boolean;
  connections: Connection[];
  services: { id: string; name: string }[];
  history: Delivery[];
  hasMore: boolean;
}
import type { NotificationMetadata } from '@shared/types';
