import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

type UserRole    = 'admin' | 'operator' | 'employee';
type AuditAction = 'create' | 'update' | 'delete' | 'login' | 'logout' | 'rfid_scan' | 'permission_change';

interface AuditParams {
  actorId?:    string;
  actorRole?:  UserRole;
  action:      AuditAction;
  entityType:  string;
  entityId?:   string;
  oldValue?:   object;
  newValue?:   object;
  ipAddress?:  string;
  terminalId?: string;
  metadata?:   object;
}

export async function auditLog(params: AuditParams): Promise<void> {
  try {
    await prisma.auditLog.create({ data: params as any });
  } catch (err) {
    // Audit failures must never break the main flow
    logger.error('Audit log write failed', err);
  }
}
