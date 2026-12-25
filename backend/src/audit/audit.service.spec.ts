import { InMemoryAuditLogRepository } from './audit.repository';
import { AuditService } from './audit.service';

describe('AuditService', () => {
  it('appends and returns defensive copies of audit log entries', async () => {
    const service = new AuditService(new InMemoryAuditLogRepository());

    const entry = await service.record({
      action: 'DISPUTE_RESOLVED',
      actorType: 'ADMIN',
      actorId: 'adm-1',
      targetType: 'DISPUTE',
      targetId: 'dsp-1',
      details: 'decision=RESOLVED_REFUND',
    });

    expect(entry).toMatchObject({
      id: 'aud-1',
      action: 'DISPUTE_RESOLVED',
      actorType: 'ADMIN',
      actorId: 'adm-1',
      targetType: 'DISPUTE',
      targetId: 'dsp-1',
      details: 'decision=RESOLVED_REFUND',
    });

    const listed = await service.listAll();
    expect(listed).toHaveLength(1);
    listed[0].action = 'TAMPERED';
    expect((await service.listAll())[0].action).toBe('DISPUTE_RESOLVED');
  });
});
