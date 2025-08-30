import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';

export interface PasswordStrengthResult {
  isValid: boolean;
  errors: string[];
  score: number; // 0-100
  suggestions: string[];
}

export interface PasswordHashOptions {
  saltRounds?: number;
}

export class PasswordUtil {
  private static readonly DEFAULT_SALT_ROUNDS = 12;
  private static readonly MIN_PASSWORD_LENGTH = 8;
  private static readonly MAX_PASSWORD_LENGTH = 128;

  /**
   * 哈希密码（增强版本，支持错误处理）
   */
  static async hash(password: string, options: PasswordHashOptions = {}): Promise<string> {
    if (!password) {
      throw new Error('Password cannot be empty');
    }

    if (password.length < this.MIN_PASSWORD_LENGTH) {
      throw new Error(`Password must be at least ${this.MIN_PASSWORD_LENGTH} characters long`);
    }

    if (password.length > this.MAX_PASSWORD_LENGTH) {
      throw new Error(`Password must be no more than ${this.MAX_PASSWORD_LENGTH} characters long`);
    }

    const saltRounds = options.saltRounds || this.DEFAULT_SALT_ROUNDS;
    return bcrypt.hash(password, saltRounds);
  }

  /**
   * 验证密码（增强版本，支持错误处理）
   */
  static async verify(password: string, hashedPassword: string): Promise<boolean> {
    if (!password || !hashedPassword) {
      return false;
    }

    try {
      return await bcrypt.compare(password, hashedPassword);
    } catch (error) {
      // 记录错误但不抛出，避免信息泄露
      return false;
    }
  }

  /**
   * 生成随机密码（使用加密安全的随机数）
   */
  static generateRandomPassword(length: number = 16): string {
    if (length < 8 || length > 128) {
      throw new Error('Password length must be between 8 and 128 characters');
    }

    const lowercase = 'abcdefghijklmnopqrstuvwxyz';
    const uppercase = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const numbers = '0123456789';
    const symbols = '!@#$%^&*()_+-=[]{}|;:,.<>?';

    // 确保至少包含每种字符类型
    let password = '';
    password += lowercase[crypto.randomInt(0, lowercase.length)];
    password += uppercase[crypto.randomInt(0, uppercase.length)];
    password += numbers[crypto.randomInt(0, numbers.length)];
    password += symbols[crypto.randomInt(0, symbols.length)];

    // 填充剩余长度
    const allChars = lowercase + uppercase + numbers + symbols;
    for (let i = password.length; i < length; i++) {
      password += allChars[crypto.randomInt(0, allChars.length)];
    }

    // 打乱字符顺序
    return password.split('').sort(() => crypto.randomInt(0, 3) - 1).join('');
  }

  /**
   * 验证密码强度（增强版本）
   */
  static validatePasswordStrength(password: string): PasswordStrengthResult {
    const errors: string[] = [];
    const suggestions: string[] = [];
    let score = 0;

    // 长度检查
    if (password.length < this.MIN_PASSWORD_LENGTH) {
      errors.push(`密码长度至少${this.MIN_PASSWORD_LENGTH}位`);
      suggestions.push('增加密码长度');
    } else {
      score += Math.min(password.length * 2, 25); // 最多25分
    }

    // 字符类型检查
    const hasLowercase = /[a-z]/.test(password);
    const hasUppercase = /[A-Z]/.test(password);
    const hasNumbers = /\d/.test(password);
    const hasSymbols = /[!@#$%^&*()_+\-=\[\]{}|;:,.<>?]/.test(password);

    if (!hasLowercase) {
      errors.push('密码必须包含小写字母');
      suggestions.push('添加小写字母');
    } else {
      score += 15;
    }

    if (!hasUppercase) {
      errors.push('密码必须包含大写字母');
      suggestions.push('添加大写字母');
    } else {
      score += 15;
    }

    if (!hasNumbers) {
      errors.push('密码必须包含数字');
      suggestions.push('添加数字');
    } else {
      score += 15;
    }

    if (!hasSymbols) {
      errors.push('密码必须包含特殊字符');
      suggestions.push('添加特殊字符 (!@#$%^&* 等)');
    } else {
      score += 15;
    }

    // 复杂度检查
    const uniqueChars = new Set(password).size;
    if (uniqueChars < password.length * 0.6) {
      suggestions.push('避免重复字符');
      score -= 10;
    } else {
      score += 15;
    }

    // 常见模式检查
    if (/(.)\1{2,}/.test(password)) {
      suggestions.push('避免连续重复字符');
      score -= 10;
    }

    if (/123|abc|qwe|asd/i.test(password)) {
      suggestions.push('避免连续字符序列');
      score -= 10;
    }

    return {
      isValid: errors.length === 0 && score >= 60,
      errors,
      score: Math.max(0, Math.min(score, 100)),
      suggestions,
    };
  }

  /**
   * 生成密码重置令牌（增强版本）
   */
  static generateResetToken(): { token: string; expires: Date } {
    const token = crypto.randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 60 * 60 * 1000); // 1小时后过期
    return { token, expires };
  }

  /**
   * 生成邮箱验证令牌（增强版本）
   */
  static generateVerificationToken(): { token: string; expires: Date } {
    const token = crypto.randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24小时后过期
    return { token, expires };
  }

  /**
   * 检查密码是否被泄露（增强版本）
   */
  static async checkIfCompromised(password: string): Promise<boolean> {
    // 检查常见弱密码（扩展列表）
    const commonPasswords = [
      '123456', 'password', '123456789', '12345678', '12345',
      '1234567', '1234567890', 'qwerty', 'abc123', 'password123',
      'admin', 'letmein', 'welcome', 'monkey', '1234', 'dragon',
      'master', 'hello', 'freedom', 'whatever', 'qazwsx', 'trustno1',
      'jordan', 'harley', 'robert', 'matthew', 'daniel', 'andrew',
      'joshua', 'anthony', 'william', 'david', 'charles', 'thomas'
    ];

    const lowerPassword = password.toLowerCase();

    // 直接匹配
    if (commonPasswords.includes(lowerPassword)) {
      return true;
    }

    // 检查是否为常见密码的变体（添加数字或符号）
    for (const common of commonPasswords) {
      if (lowerPassword.includes(common) && lowerPassword.length <= common.length + 4) {
        return true;
      }
    }

    return false;
  }

  /**
   * 生成安全的随机字符串
   */
  static generateSecureRandomString(length: number = 32): string {
    return crypto.randomBytes(length).toString('hex');
  }

  /**
   * 计算密码熵值
   */
  static calculateEntropy(password: string): number {
    const charsetSize = this.getCharsetSize(password);
    return Math.log2(Math.pow(charsetSize, password.length));
  }

  /**
   * 获取密码字符集大小
   */
  private static getCharsetSize(password: string): number {
    let size = 0;

    if (/[a-z]/.test(password)) size += 26;
    if (/[A-Z]/.test(password)) size += 26;
    if (/\d/.test(password)) size += 10;
    if (/[!@#$%^&*()_+\-=\[\]{}|;:,.<>?]/.test(password)) size += 32;

    return size;
  }

  /**
   * 验证令牌是否过期
   */
  static isTokenExpired(expires: Date): boolean {
    return new Date() > expires;
  }
}
