import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import * as nodemailer from 'nodemailer';

export interface EmailOptions {
  to: string | string[];
  cc?: string | string[];
  bcc?: string | string[];
  subject: string;
  text?: string;
  html?: string;
  attachments?: Array<{
    filename: string;
    content: Buffer | string;
    contentType?: string;
  }>;
  template?: string;
  templateData?: Record<string, any>;
}

export interface EmailResult {
  messageId: string;
  accepted: string[];
  rejected: string[];
  pending?: string[];
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly transporter: nodemailer.Transporter;
  private readonly provider: 'sendgrid' | 'smtp' | 'ses';

  constructor(
    private readonly configService: ConfigService,
    private readonly httpService: HttpService
  ) {
    this.provider = this.configService.get<'sendgrid' | 'smtp' | 'ses'>('EMAIL_PROVIDER', 'smtp');
    
    if (this.provider === 'smtp') {
      this.transporter = this.createSMTPTransporter();
    }
  }

  /**
   * 发送邮件
   */
  async sendEmail(options: EmailOptions): Promise<EmailResult> {
    try {
      switch (this.provider) {
        case 'sendgrid':
          return await this.sendWithSendGrid(options);
        case 'smtp':
          return await this.sendWithSMTP(options);
        case 'ses':
          return await this.sendWithSES(options);
        default:
          throw new BadRequestException(`Unsupported email provider: ${this.provider}`);
      }
    } catch (error) {
      this.logger.error(`Failed to send email: ${error.message}`, error.stack);
      throw new BadRequestException(`Email sending failed: ${error.message}`);
    }
  }

  /**
   * 发送模板邮件
   */
  async sendTemplateEmail(
    template: string,
    to: string | string[],
    data: Record<string, any>,
    options?: Partial<EmailOptions>
  ): Promise<EmailResult> {
    const templateContent = await this.renderTemplate(template, data);
    
    return this.sendEmail({
      to,
      subject: templateContent.subject,
      html: templateContent.html,
      text: templateContent.text,
      ...options,
    });
  }

  /**
   * 发送验证邮件
   */
  async sendVerificationEmail(
    email: string,
    verificationToken: string,
    userName?: string
  ): Promise<EmailResult> {
    const verificationUrl = `${this.configService.get('APP_URL')}/verify-email?token=${verificationToken}`;
    
    return this.sendTemplateEmail('email-verification', email, {
      userName: userName || email,
      verificationUrl,
      appName: this.configService.get('APP_NAME', 'Payment Platform'),
    });
  }

  /**
   * 发送密码重置邮件
   */
  async sendPasswordResetEmail(
    email: string,
    resetToken: string,
    userName?: string
  ): Promise<EmailResult> {
    const resetUrl = `${this.configService.get('APP_URL')}/reset-password?token=${resetToken}`;
    
    return this.sendTemplateEmail('password-reset', email, {
      userName: userName || email,
      resetUrl,
      appName: this.configService.get('APP_NAME', 'Payment Platform'),
      expiresIn: '1小时',
    });
  }

  /**
   * 发送订单确认邮件
   */
  async sendOrderConfirmationEmail(
    email: string,
    orderData: {
      orderNumber: string;
      items: Array<{
        name: string;
        quantity: number;
        price: string;
      }>;
      totalAmount: string;
      customerName?: string;
    }
  ): Promise<EmailResult> {
    return this.sendTemplateEmail('order-confirmation', email, {
      ...orderData,
      appName: this.configService.get('APP_NAME', 'Payment Platform'),
    });
  }

  /**
   * 发送支付成功邮件
   */
  async sendPaymentSuccessEmail(
    email: string,
    paymentData: {
      orderNumber: string;
      amount: string;
      paidAt: Date;
      customerName?: string;
    }
  ): Promise<EmailResult> {
    return this.sendTemplateEmail('payment-success', email, {
      ...paymentData,
      paidAtFormatted: paymentData.paidAt.toLocaleString('zh-CN'),
      appName: this.configService.get('APP_NAME', 'Payment Platform'),
    });
  }

  /**
   * 使用SendGrid发送邮件
   */
  private async sendWithSendGrid(options: EmailOptions): Promise<EmailResult> {
    const apiKey = this.configService.get<string>('SENDGRID_API_KEY');
    if (!apiKey) {
      throw new BadRequestException('SendGrid API key not configured');
    }

    const fromEmail = this.configService.get<string>('EMAIL_FROM');
    const fromName = this.configService.get<string>('EMAIL_FROM_NAME', 'Payment Platform');

    const emailData = {
      personalizations: [{
        to: Array.isArray(options.to) 
          ? options.to.map(email => ({ email }))
          : [{ email: options.to }],
        cc: options.cc ? (Array.isArray(options.cc) 
          ? options.cc.map(email => ({ email }))
          : [{ email: options.cc }]) : undefined,
        bcc: options.bcc ? (Array.isArray(options.bcc) 
          ? options.bcc.map(email => ({ email }))
          : [{ email: options.bcc }]) : undefined,
        subject: options.subject,
      }],
      from: {
        email: fromEmail,
        name: fromName,
      },
      content: [
        ...(options.text ? [{ type: 'text/plain', value: options.text }] : []),
        ...(options.html ? [{ type: 'text/html', value: options.html }] : []),
      ],
      attachments: options.attachments?.map(att => ({
        filename: att.filename,
        content: Buffer.isBuffer(att.content) 
          ? att.content.toString('base64')
          : Buffer.from(att.content).toString('base64'),
        type: att.contentType,
        disposition: 'attachment',
      })),
    };

    try {
      const response = await firstValueFrom(
        this.httpService.post('https://api.sendgrid.com/v3/mail/send', emailData, {
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
        })
      );

      return {
        messageId: response.headers['x-message-id'] || 'sendgrid-' + Date.now(),
        accepted: Array.isArray(options.to) ? options.to : [options.to],
        rejected: [],
      };
    } catch (error) {
      this.logger.error('SendGrid email failed:', error.response?.data || error.message);
      throw error;
    }
  }

  /**
   * 使用SMTP发送邮件
   */
  private async sendWithSMTP(options: EmailOptions): Promise<EmailResult> {
    const mailOptions = {
      from: {
        name: this.configService.get<string>('EMAIL_FROM_NAME', 'Payment Platform'),
        address: this.configService.get<string>('EMAIL_FROM'),
      },
      to: options.to,
      cc: options.cc,
      bcc: options.bcc,
      subject: options.subject,
      text: options.text,
      html: options.html,
      attachments: options.attachments,
    };

    const result = await this.transporter.sendMail(mailOptions);
    
    return {
      messageId: result.messageId,
      accepted: result.accepted,
      rejected: result.rejected,
      pending: result.pending,
    };
  }

  /**
   * 使用AWS SES发送邮件（占位）
   */
  private async sendWithSES(options: EmailOptions): Promise<EmailResult> {
    // TODO: 实现AWS SES集成
    throw new BadRequestException('AWS SES integration not implemented yet');
  }

  /**
   * 创建SMTP传输器
   */
  private createSMTPTransporter(): nodemailer.Transporter {
    const config = {
      host: this.configService.get<string>('SMTP_HOST'),
      port: this.configService.get<number>('SMTP_PORT', 587),
      secure: this.configService.get<boolean>('SMTP_SECURE', false),
      auth: {
        user: this.configService.get<string>('SMTP_USER'),
        pass: this.configService.get<string>('SMTP_PASS'),
      },
    };

    return nodemailer.createTransporter(config);
  }

  /**
   * 渲染邮件模板
   */
  private async renderTemplate(template: string, data: Record<string, any>): Promise<{
    subject: string;
    html: string;
    text: string;
  }> {
    // 简化的模板渲染，实际项目中可以使用Handlebars、Mustache等模板引擎
    const templates = {
      'email-verification': {
        subject: '验证您的邮箱地址',
        html: `
          <h2>欢迎使用 ${data.appName}！</h2>
          <p>您好 ${data.userName}，</p>
          <p>请点击下面的链接验证您的邮箱地址：</p>
          <p><a href="${data.verificationUrl}" style="background: #007bff; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">验证邮箱</a></p>
          <p>如果您无法点击按钮，请复制以下链接到浏览器：</p>
          <p>${data.verificationUrl}</p>
          <p>此链接将在24小时后过期。</p>
        `,
        text: `欢迎使用 ${data.appName}！请访问以下链接验证您的邮箱：${data.verificationUrl}`,
      },
      'password-reset': {
        subject: '重置您的密码',
        html: `
          <h2>密码重置请求</h2>
          <p>您好 ${data.userName}，</p>
          <p>我们收到了您的密码重置请求。请点击下面的链接重置密码：</p>
          <p><a href="${data.resetUrl}" style="background: #dc3545; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">重置密码</a></p>
          <p>如果您无法点击按钮，请复制以下链接到浏览器：</p>
          <p>${data.resetUrl}</p>
          <p>此链接将在${data.expiresIn}后过期。</p>
          <p>如果您没有请求重置密码，请忽略此邮件。</p>
        `,
        text: `密码重置请求。请访问以下链接重置密码：${data.resetUrl}`,
      },
      'order-confirmation': {
        subject: `订单确认 - ${data.orderNumber}`,
        html: `
          <h2>订单确认</h2>
          <p>您好 ${data.customerName || '客户'}，</p>
          <p>感谢您的订单！订单详情如下：</p>
          <p><strong>订单号：</strong>${data.orderNumber}</p>
          <p><strong>订单项目：</strong></p>
          <ul>
            ${data.items.map(item => `<li>${item.name} x ${item.quantity} - ¥${item.price}</li>`).join('')}
          </ul>
          <p><strong>总金额：</strong>¥${data.totalAmount}</p>
          <p>我们将尽快处理您的订单。</p>
        `,
        text: `订单确认 - ${data.orderNumber}。总金额：¥${data.totalAmount}`,
      },
      'payment-success': {
        subject: `支付成功 - ${data.orderNumber}`,
        html: `
          <h2>支付成功</h2>
          <p>您好 ${data.customerName || '客户'}，</p>
          <p>您的支付已成功完成！</p>
          <p><strong>订单号：</strong>${data.orderNumber}</p>
          <p><strong>支付金额：</strong>¥${data.amount}</p>
          <p><strong>支付时间：</strong>${data.paidAtFormatted}</p>
          <p>感谢您的购买！</p>
        `,
        text: `支付成功 - 订单 ${data.orderNumber}，金额 ¥${data.amount}`,
      },
    };

    const templateContent = templates[template];
    if (!templateContent) {
      throw new BadRequestException(`Template not found: ${template}`);
    }

    return templateContent;
  }

  /**
   * 验证邮箱地址格式
   */
  validateEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }

  /**
   * 批量验证邮箱地址
   */
  validateEmails(emails: string[]): { valid: string[]; invalid: string[] } {
    const valid: string[] = [];
    const invalid: string[] = [];

    for (const email of emails) {
      if (this.validateEmail(email)) {
        valid.push(email);
      } else {
        invalid.push(email);
      }
    }

    return { valid, invalid };
  }
}
