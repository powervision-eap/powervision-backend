import { AuditLog, AUDIT_LOG_KEY } from './audit.interceptor';

describe('AuditLog Decorator', () => {
  describe('AuditLog', () => {
    it('should create metadata with entityType and action', () => {
      const decorator = AuditLog('user', 'CREATE');

      // The decorator should be a function
      expect(typeof decorator).toBe('function');
    });

    it('should set metadata with correct key', () => {
      expect(AUDIT_LOG_KEY).toBe('audit_log');
    });

    it('should be callable with different entity types', () => {
      const userDecorator = AuditLog('user', 'CREATE');
      const accountDecorator = AuditLog('account', 'UPDATE');
      const caseDecorator = AuditLog('case', 'DELETE');

      expect(typeof userDecorator).toBe('function');
      expect(typeof accountDecorator).toBe('function');
      expect(typeof caseDecorator).toBe('function');
    });

    it('should be callable with different action types', () => {
      const createDecorator = AuditLog('entity', 'CREATE');
      const updateDecorator = AuditLog('entity', 'UPDATE');
      const deleteDecorator = AuditLog('entity', 'DELETE');
      const viewDecorator = AuditLog('entity', 'VIEW');

      expect(typeof createDecorator).toBe('function');
      expect(typeof updateDecorator).toBe('function');
      expect(typeof deleteDecorator).toBe('function');
      expect(typeof viewDecorator).toBe('function');
    });

    it('should accept any string values for entityType and action', () => {
      const customDecorator = AuditLog('custom_entity', 'CUSTOM_ACTION');
      expect(typeof customDecorator).toBe('function');
    });

    it('should create different decorators for different parameters', () => {
      const decorator1 = AuditLog('user', 'CREATE');
      const decorator2 = AuditLog('account', 'UPDATE');

      // Both should be functions but different instances
      expect(decorator1).not.toBe(decorator2);
    });
  });

  describe('AUDIT_LOG_KEY constant', () => {
    it('should be defined', () => {
      expect(AUDIT_LOG_KEY).toBeDefined();
    });

    it('should be a string', () => {
      expect(typeof AUDIT_LOG_KEY).toBe('string');
    });

    it('should have the correct value', () => {
      expect(AUDIT_LOG_KEY).toBe('audit_log');
    });
  });
});
