import { PasswordUtil } from '../utils/password.util';

describe('PasswordUtil', () => {
  describe('hash and verify', () => {
    it('should hash and verify password correctly', async () => {
      const password = 'TestPassword123!';
      const hash = await PasswordUtil.hash(password);
      
      expect(hash).toBeDefined();
      expect(hash).not.toBe(password);
      
      const isValid = await PasswordUtil.verify(password, hash);
      expect(isValid).toBe(true);
      
      const isInvalid = await PasswordUtil.verify('WrongPassword', hash);
      expect(isInvalid).toBe(false);
    });
  });

  describe('validatePasswordStrength', () => {
    it('should validate strong password', () => {
      const result = PasswordUtil.validatePasswordStrength('StrongPass123!');
      
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
      expect(result.score).toBeGreaterThan(3);
    });

    it('should reject weak password', () => {
      const result = PasswordUtil.validatePasswordStrength('weak');
      
      expect(result.isValid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.score).toBeLessThan(2);
    });

    it('should provide detailed error messages', () => {
      const result = PasswordUtil.validatePasswordStrength('abc');
      
      expect(result.errors).toContain('密码长度至少8位');
      expect(result.errors).toContain('密码必须包含大写字母');
      expect(result.errors).toContain('密码必须包含数字');
      expect(result.errors).toContain('密码必须包含特殊字符');
    });
  });

  describe('generateRandomPassword', () => {
    it('should generate password with correct length', () => {
      const password = PasswordUtil.generateRandomPassword(16);
      expect(password).toHaveLength(16);
    });

    it('should generate different passwords', () => {
      const password1 = PasswordUtil.generateRandomPassword();
      const password2 = PasswordUtil.generateRandomPassword();
      expect(password1).not.toBe(password2);
    });

    it('should generate strong password', () => {
      const password = PasswordUtil.generateRandomPassword(12);
      const result = PasswordUtil.validatePasswordStrength(password);
      expect(result.isValid).toBe(true);
    });
  });

  describe('checkIfCompromised', () => {
    it('should detect common passwords', async () => {
      const isCompromised = await PasswordUtil.checkIfCompromised('123456');
      expect(isCompromised).toBe(true);
    });

    it('should not flag strong passwords', async () => {
      const isCompromised = await PasswordUtil.checkIfCompromised('StrongUniquePass123!');
      expect(isCompromised).toBe(false);
    });
  });

  describe('token generation', () => {
    it('should generate reset token', () => {
      const token = PasswordUtil.generateResetToken();
      expect(token).toBeDefined();
      expect(token).toHaveLength(64); // 32 bytes = 64 hex chars
    });

    it('should generate verification token', () => {
      const token = PasswordUtil.generateVerificationToken();
      expect(token).toBeDefined();
      expect(token).toHaveLength(64); // 32 bytes = 64 hex chars
    });

    it('should generate unique tokens', () => {
      const token1 = PasswordUtil.generateResetToken();
      const token2 = PasswordUtil.generateResetToken();
      expect(token1).not.toBe(token2);
    });
  });
});
