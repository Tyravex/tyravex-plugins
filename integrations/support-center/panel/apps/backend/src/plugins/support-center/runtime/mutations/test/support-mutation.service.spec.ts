import { SupportMutationService } from '../support-mutation.service';
import { bufferSupportNotification } from '../../notifications/support-notification-buffer';
import type { PrismaService } from '@/prisma/prisma.service';
import type { NotificationsGateway } from '@/modules/notifications/notifications.gateway';
import type { Tx } from '../../support-context';

describe('support transaction delivery boundary', () => {
  const actor = { id: 7, username: 'client', permissions: [] };
  const notification = {
    id: 1,
    userId: 7,
    content: 'safe metadata',
    createdAt: new Date(),
    read: false,
    isTest: false,
    testChannel: null,
    audience: 'PERSONAL',
    category: 'GENERAL',
    severity: 'info',
    resourceType: null,
    resourceId: null,
    resourceName: null,
    eventKey: null,
    occurrences: 1,
    lastOccurredAt: new Date(),
    resolvedAt: null,
    relatedNotificationId: null,
    dedupeKey: null,
    incidentId: null,
    sourceRevision: null,
    deliveryRevision: 1,
    reminderCount: 0,
    supersededById: null,
  };
  let tx: Tx;
  const transaction = jest.fn<
    Promise<unknown>,
    [(tx: Tx) => Promise<unknown>]
  >();
  const prisma = { $transaction: transaction };
  const sendToUser = jest.fn<Promise<void>, unknown[]>();
  const gateway = { sendToUser };
  let mutations: SupportMutationService;
  const email = { enqueue: jest.fn() };
  beforeEach(() => {
    email.enqueue.mockReset().mockResolvedValue(undefined);
    tx = {
      $queryRaw: jest.fn().mockImplementation((sql: TemplateStringsArray) => {
        const text = sql.join('');
        if (text.includes('FROM "Plugin"')) return [{ id: 'plugin' }];
        if (text.includes(' AS ready')) return [{ ready: true }];
        if (text.includes('RETURNING attempts'))
          return [{ attempts: 1, retryAfter: 60 }];
        return [];
      }),
      $executeRaw: jest.fn(),
    } as unknown as Tx;
    transaction.mockReset().mockImplementation((fn) => fn(tx));
    sendToUser.mockReset().mockResolvedValue(undefined);
    mutations = new SupportMutationService(
      prisma as unknown as PrismaService,
      gateway as unknown as NotificationsGateway,
      email,
    );
  });
  it('does not deliver a notification when commit fails after the mutation', async () => {
    transaction.mockImplementation(async (fn) => {
      await fn(tx);
      throw Error('Commit failed');
    });
    await expect(
      mutations.run(actor, 'message', {}, (transaction) => {
        bufferSupportNotification(transaction, notification);
        return Promise.resolve({ ok: true });
      }),
    ).rejects.toThrow('Commit failed');
    expect(gateway.sendToUser).not.toHaveBeenCalled();
    expect(email.enqueue).toHaveBeenCalledWith(notification, tx);
  });
  it('does not turn a committed mutation into a failure when socket delivery fails', async () => {
    gateway.sendToUser.mockRejectedValue(Error('Disconnected'));
    await expect(
      mutations.run(actor, 'message', {}, (transaction) => {
        bufferSupportNotification(transaction, notification);
        return Promise.resolve({ ok: true });
      }),
    ).resolves.toEqual({ ok: true });
    expect(gateway.sendToUser).toHaveBeenCalledWith(7, notification);
  });
  it('rejects malformed keys before opening a transaction', async () => {
    await expect(
      mutations.run(actor, 'message', {}, jest.fn(), 'invalid'),
    ).rejects.toThrow('SUPPORT_IDEMPOTENCY_INVALID');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
  it('does not commit or send sockets when atomic email enqueue fails', async () => {
    email.enqueue.mockRejectedValueOnce(Error('Outbox unavailable'));
    await expect(
      mutations.run(actor, 'message', {}, (transaction) => {
        bufferSupportNotification(transaction, notification);
        return Promise.resolve({ ok: true });
      }),
    ).rejects.toThrow('Outbox unavailable');
    expect(email.enqueue).toHaveBeenCalledWith(notification, tx);
    expect(gateway.sendToUser).not.toHaveBeenCalled();
  });
});
