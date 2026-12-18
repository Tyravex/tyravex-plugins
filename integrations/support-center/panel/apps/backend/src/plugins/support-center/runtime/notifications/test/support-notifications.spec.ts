import type { Tx } from '../../support-context';
import { supportNotify } from '../support-notifications';

describe('Support-owned notification metadata', () => {
  const create = jest.fn().mockResolvedValue(undefined);
  const tx = {
    $queryRaw: jest
      .fn()
      .mockResolvedValue([
        { serviceId: 'service-1', serviceName: 'Service', ownerId: 7 },
      ]),
    notification: { create },
  } as unknown as Tx;
  beforeEach(() => jest.clearAllMocks());
  it.each([
    ['MESSAGE_ADDED', 'info'],
    ['STATUS_RESOLVED', 'success'],
    ['ACCESS_GRANTED_BY_OWNER', 'success'],
    ['ACCESS_REVOKED', 'warning'],
  ] as const)(
    'owns the audience/category/severity for %s',
    async (event, severity) => {
      await supportNotify(tx, 7, 'ticket-1', event);
      expect(create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: 7,
          audience: 'PERSONAL',
          category: 'PLUGIN',
          severity,
          resourceType: 'SUPPORT_TICKET',
          resourceId: 'ticket-1',
          eventKey: event,
        }) as unknown,
      });
    },
  );
  it('stores only prior public facts and never message contents, ticket subjects or credentials', async () => {
    jest.mocked(tx.$queryRaw).mockResolvedValueOnce([
      {
        serviceId: 'service-1',
        serviceName: 'Service',
        ownerId: 7,
        subject: 'NEVER_EXPORT_SUBJECT',
        message: 'NEVER_EXPORT_MESSAGE',
        token: 'NEVER_EXPORT_TOKEN',
      },
    ]);
    await supportNotify(tx, 7, 'ticket-1', 'ACCESS_REVOKED');
    const stored = JSON.stringify(create.mock.calls);
    expect(stored).not.toContain('NEVER_EXPORT');
    expect(stored).toContain('ACCESS_REVOKED');
  });
});
