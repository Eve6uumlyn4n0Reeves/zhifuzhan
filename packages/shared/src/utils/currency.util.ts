/**
export class CurrencyUtil {
  static centsToYuan(cents: number): number {
    if (typeof cents !== 'number') return 0;
    return cents / 100;
  }
  static yuanToCents(yuan: number): number {
    if (typeof yuan !== 'number') return 0;
    return Math.round(yuan * 100);
  }
  static formatAmount(cents: number): string {
    return `¥${(cents / 100).toFixed(2)}`;
  }
}

 * 货币金额转换工具类
 * 统一处理分（cents）和元（yuan）之间的转换
 */

export class CurrencyUtil {
  /**
   * 将分转换为元（保留2位小数）
   * @param cents 分值（整数）
   * @returns 元值（字符串，保留2位小数）
   */
  static centsToYuan(cents: number): string {
    if (typeof cents !== 'number' || isNaN(cents)) {
      return '0.00';
    }
    return (cents / 100).toFixed(2);
  }

  /**
   * 将元转换为分
   * @param yuan 元值（数字或字符串）
   * @returns 分值（整数）
   */
  static yuanToCents(yuan: number | string): number {
    const numYuan = typeof yuan === 'string' ? parseFloat(yuan) : yuan;
    if (isNaN(numYuan)) {
      return 0;
    }
    return Math.round(numYuan * 100);
  }

  /**
   * 格式化金额显示（带货币符号）
   * @param cents 分值（整数）
   * @param currency 货币代码，默认 CNY
   * @param locale 本地化设置，默认 zh-CN
   * @returns 格式化的金额字符串
   */
  static formatAmount(cents: number, currency: string = 'CNY', locale: string = 'zh-CN'): string {
    const yuan = cents / 100;

    try {
      return new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(yuan);
    } catch (error) {
      // 降级处理
      const symbol = currency === 'CNY' ? '¥' : '$';
      return `${symbol}${yuan.toFixed(2)}`;
    }
  }

  /**
   * 格式化金额显示（不带货币符号）
   * @param cents 分值（整数）
   * @param locale 本地化设置，默认 zh-CN
   * @returns 格式化的金额字符串
   */
  static formatAmountPlain(cents: number, locale: string = 'zh-CN'): string {
    const yuan = cents / 100;

    try {
      return new Intl.NumberFormat(locale, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(yuan);
    } catch (error) {
      return yuan.toFixed(2);
    }
  }

  /**
   * 验证金额是否有效
   * @param cents 分值
   * @returns 是否有效
   */
  static isValidAmount(cents: number): boolean {
    return typeof cents === 'number' &&
           !isNaN(cents) &&
           isFinite(cents) &&
           cents >= 0 &&
           Number.isInteger(cents);
  }

  /**
   * 计算金额总和
   * @param amounts 金额数组（分）
   * @returns 总和（分）
   */
  static sum(amounts: number[]): number {
    return amounts.reduce((total, amount) => {
      if (!this.isValidAmount(amount)) {
        return total;
      }
      return total + amount;
    }, 0);
  }

  /**
   * 计算百分比金额
   * @param amount 基础金额（分）
   * @param percentage 百分比（如 10 表示 10%）
   * @returns 计算结果（分，四舍五入）
   */
  static calculatePercentage(amount: number, percentage: number): number {
    if (!this.isValidAmount(amount) || typeof percentage !== 'number' || isNaN(percentage)) {
      return 0;
    }
    return Math.round(amount * percentage / 100);
  }

  /**
   * 比较两个金额
   * @param amount1 金额1（分）
   * @param amount2 金额2（分）
   * @returns -1: amount1 < amount2, 0: 相等, 1: amount1 > amount2
   */
  static compare(amount1: number, amount2: number): number {
    if (!this.isValidAmount(amount1) || !this.isValidAmount(amount2)) {
      throw new Error('Invalid amount for comparison');
    }

    if (amount1 < amount2) return -1;
    if (amount1 > amount2) return 1;
    return 0;
  }

  /**
   * 将 API 响应中的金额字段转换为前端显示格式
   * @param data 包含金额字段的对象
   * @param centsFields 需要转换的分字段名数组
   * @returns 转换后的对象
   */
  static convertCentsFieldsForDisplay<T extends Record<string, any>>(
    data: T,
    centsFields: string[]
  ): T & Record<string, string> {
    const result = { ...data } as any;

    for (const field of centsFields) {
      const centsField = field;
      const yuanField = field.replace('Cents', ''); // 如 amountCents -> amount

      if (typeof data[centsField] === 'number') {
        result[yuanField] = this.centsToYuan(data[centsField]);
        result[`${yuanField}Formatted`] = this.formatAmount(data[centsField]);
      }
    }

    return result;
  }

  /**
   * 将前端输入的金额转换为 API 请求格式
   * @param data 包含金额字段的对象
   * @param yuanFields 需要转换的元字段名数组
   * @returns 转换后的对象
   */
  static convertYuanFieldsForAPI<T extends Record<string, any>>(
    data: T,
    yuanFields: string[]
  ): T & Record<string, number> {
    const result = { ...data } as any;

    for (const field of yuanFields) {
      const yuanField = field;
      const centsField = `${field}Cents`; // 如 amount -> amountCents

      if (data[yuanField] !== undefined) {
        result[centsField] = this.yuanToCents(data[yuanField]);
        // 可选：删除原始的元字段
        // delete result[yuanField];
      }
    }

    return result;
  }

  /**
   * 获取货币符号
   * @param currency 货币代码
   * @returns 货币符号
   */
  static getCurrencySymbol(currency: string): string {
    const symbols: Record<string, string> = {
      'CNY': '¥',
      'USD': '$',
      'EUR': '€',
      'GBP': '£',
      'JPY': '¥',
      'KRW': '₩',
      'HKD': 'HK$',
    };

    return symbols[currency.toUpperCase()] || currency;
  }

  /**
   * 验证货币代码是否支持
   * @param currency 货币代码
   * @returns 是否支持
   */
  static isSupportedCurrency(currency: string): boolean {
    const supportedCurrencies = ['CNY', 'USD', 'EUR', 'GBP', 'JPY', 'KRW', 'HKD'];
    return supportedCurrencies.includes(currency.toUpperCase());
  }
}
