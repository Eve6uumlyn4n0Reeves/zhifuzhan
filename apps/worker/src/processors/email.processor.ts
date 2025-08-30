import { Injectable, Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { QueueJobResult, JobProcessor } from '../services/queue.service';

export interface EmailJobData {
  type: 'send_email' | 'send_template_email' | 'send_verification_email' | 'send_password_reset_email';
  to: string | string[];
  subject?: string;
  template?: string;
  templateData?: Record<string, any>;
  html?: string;
  text?: string;
  priority?: 'low' | 'normal' | 'high';
  metadata?: Record<string, any>;
}

@Injectable()
export class EmailProcessor implements JobProcessor<EmailJobData> {
  private readonly logger = new Logger(EmailProcessor.name);

  async process(job: Job<EmailJobData>): Promise<QueueJobResult> {
    const { data } = job;
    
    try {
      this.logger.log(`Processing email job: ${data.type} to ${data.to}`);

      switch (data.type) {
        case 'send_email':
          return await this.sendEmail(data);
        case 'send_template_email':
          return await this.sendTemplateEmail(data);
        case 'send_verification_email':
          return await this.sendVerificationEmail(data);
        case 'send_password_reset_email':
          return await this.sendPasswordResetEmail(data);
        default:
          throw new Error(`Unknown email job type: ${data.type}`);
      }
    } catch (error) {
      this.logger.error(`Email job failed: ${error.message}`, error.stack);
      return {
        success: false,
        error: error.message,
      };
    }
  }

  /**
   * 发送普通邮件
   */
  private async sendEmail(data: EmailJobData): Promise<QueueJobResult> {
    // 这里应该集成实际的邮件服务
    // 例如：await this.emailService.sendEmail(...)
    
    // 模拟邮件发送
    await this.simulateEmailSending();
    
    this.logger.log(`Email sent successfully to ${data.to}`);
    
    return {
      success: true,
      result: {
        messageId: `email_${Date.now()}`,
        to: data.to,
        subject: data.subject,
        sentAt: new Date(),
      },
    };
  }

  /**
   * 发送模板邮件
   */
  private async sendTemplateEmail(data: EmailJobData): Promise<QueueJobResult> {
    if (!data.template) {
      throw new Error('Template is required for template email');
    }

    // 渲染模板
    const renderedContent = await this.renderTemplate(data.template, data.templateData || {});
    
    // 发送邮件
    await this.simulateEmailSending();
    
    this.logger.log(`Template email sent successfully: ${data.template} to ${data.to}`);
    
    return {
      success: true,
      result: {
        messageId: `template_email_${Date.now()}`,
        to: data.to,
        template: data.template,
        sentAt: new Date(),
      },
    };
  }

  /**
   * 发送验证邮件
   */
  private async sendVerificationEmail(data: EmailJobData): Promise<QueueJobResult> {
    const templateData = data.templateData || {};
    
    if (!templateData.verificationToken) {
      throw new Error('Verification token is required');
    }

    // 构建验证链接
    const verificationUrl = `${process.env.APP_URL}/verify-email?token=${templateData.verificationToken}`;
    
    const emailContent = {
      subject: '验证您的邮箱地址',
      html: `
        <h2>邮箱验证</h2>
        <p>请点击下面的链接验证您的邮箱地址：</p>
        <p><a href="${verificationUrl}">验证邮箱</a></p>
        <p>如果您无法点击链接，请复制以下地址到浏览器：</p>
        <p>${verificationUrl}</p>
        <p>此链接将在24小时后过期。</p>
      `,
    };

    await this.simulateEmailSending();
    
    this.logger.log(`Verification email sent to ${data.to}`);
    
    return {
      success: true,
      result: {
        messageId: `verification_${Date.now()}`,
        to: data.to,
        verificationUrl,
        sentAt: new Date(),
      },
    };
  }

  /**
   * 发送密码重置邮件
   */
  private async sendPasswordResetEmail(data: EmailJobData): Promise<QueueJobResult> {
    const templateData = data.templateData || {};
    
    if (!templateData.resetToken) {
      throw new Error('Reset token is required');
    }

    // 构建重置链接
    const resetUrl = `${process.env.APP_URL}/reset-password?token=${templateData.resetToken}`;
    
    const emailContent = {
      subject: '重置您的密码',
      html: `
        <h2>密码重置</h2>
        <p>我们收到了您的密码重置请求。</p>
        <p>请点击下面的链接重置您的密码：</p>
        <p><a href="${resetUrl}">重置密码</a></p>
        <p>如果您无法点击链接，请复制以下地址到浏览器：</p>
        <p>${resetUrl}</p>
        <p>此链接将在1小时后过期。</p>
        <p>如果您没有请求重置密码，请忽略此邮件。</p>
      `,
    };

    await this.simulateEmailSending();
    
    this.logger.log(`Password reset email sent to ${data.to}`);
    
    return {
      success: true,
      result: {
        messageId: `password_reset_${Date.now()}`,
        to: data.to,
        resetUrl,
        sentAt: new Date(),
      },
    };
  }

  /**
   * 渲染邮件模板
   */
  private async renderTemplate(template: string, data: Record<string, any>): Promise<{
    subject: string;
    html: string;
    text: string;
  }> {
    // 简化的模板渲染逻辑
    // 实际项目中应该使用专业的模板引擎
    
    const templates = {
      'welcome': {
        subject: `欢迎使用 ${data.appName || 'Payment Platform'}`,
        html: `<h1>欢迎 ${data.userName}！</h1><p>感谢您注册我们的服务。</p>`,
        text: `欢迎 ${data.userName}！感谢您注册我们的服务。`,
      },
      'order-confirmation': {
        subject: `订单确认 - ${data.orderNumber}`,
        html: `
          <h2>订单确认</h2>
          <p>订单号：${data.orderNumber}</p>
          <p>金额：¥${data.amount}</p>
          <p>感谢您的购买！</p>
        `,
        text: `订单确认 - ${data.orderNumber}，金额：¥${data.amount}`,
      },
      'payment-success': {
        subject: `支付成功 - ${data.orderNumber}`,
        html: `
          <h2>支付成功</h2>
          <p>您的订单 ${data.orderNumber} 支付已成功完成。</p>
          <p>支付金额：¥${data.amount}</p>
          <p>支付时间：${data.paidAt}</p>
        `,
        text: `支付成功 - 订单 ${data.orderNumber}，金额 ¥${data.amount}`,
      },
    };

    const templateContent = templates[template];
    if (!templateContent) {
      throw new Error(`Template not found: ${template}`);
    }

    return templateContent;
  }

  /**
   * 模拟邮件发送（开发环境）
   */
  private async simulateEmailSending(): Promise<void> {
    // 模拟网络延迟
    const delay = Math.random() * 2000 + 500; // 500-2500ms
    await new Promise(resolve => setTimeout(resolve, delay));
    
    // 模拟偶尔的失败（5%概率）
    if (Math.random() < 0.05) {
      throw new Error('Simulated email sending failure');
    }
  }

  /**
   * 验证邮件地址格式
   */
  private validateEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }

  /**
   * 获取邮件优先级数值
   */
  private getPriorityValue(priority: 'low' | 'normal' | 'high' = 'normal'): number {
    const priorities = {
      low: 1,
      normal: 5,
      high: 10,
    };
    return priorities[priority];
  }
}
