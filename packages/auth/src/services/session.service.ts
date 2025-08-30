import { Injectable } from '@nestjs/common';
import * as crypto from 'crypto';

export interface SessionData {
  userId: string;
  email?: string;
  roles: string[];
  permissions: string[];
  createdAt: number;
  lastAccessedAt: number;
  ipAddress?: string;
  userAgent?: string;
  csrfSecret?: string;
}

export interface SessionConfig {
  maxAge: number; // 会话最大存活时间（秒）
  renewThreshold: number; // 自动续期阈值（秒）
  maxSessions: number; // 每个用户最大会话数
  secure: boolean; // 是否只在HTTPS下使用
  sameSite: 'strict' | 'lax' | 'none';
  httpOnly: boolean;
}

@Injectable()
export class SessionService {
  private readonly sessions = new Map<string, SessionData>();
  private readonly userSessions = new Map<string, Set<string>>();
  
  private readonly config: SessionConfig = {
    maxAge: 24 * 60 * 60, // 24小时
    renewThreshold: 60 * 60, // 1小时
    maxSessions: 5, // 每个用户最多5个会话
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    httpOnly: true,
  };

  /**
   * 创建新会话
   */
  async createSession(
    userId: string,
    email?: string,
    roles: string[] = [],
    permissions: string[] = [],
    ipAddress?: string,
    userAgent?: string
  ): Promise<string> {
    const sessionId = this.generateSessionId();
    const now = Date.now();

    // 检查用户会话数量限制
    await this.enforceSessionLimit(userId);

    const sessionData: SessionData = {
      userId,
      email,
      roles,
      permissions,
      createdAt: now,
      lastAccessedAt: now,
      ipAddress,
      userAgent,
      csrfSecret: crypto.randomBytes(32).toString('hex'),
    };

    this.sessions.set(sessionId, sessionData);
    
    // 记录用户会话
    if (!this.userSessions.has(userId)) {
      this.userSessions.set(userId, new Set());
    }
    this.userSessions.get(userId)!.add(sessionId);

    return sessionId;
  }

  /**
   * 获取会话数据
   */
  async getSession(sessionId: string): Promise<SessionData | null> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return null;
    }

    // 检查会话是否过期
    const now = Date.now();
    if (now - session.createdAt > this.config.maxAge * 1000) {
      await this.destroySession(sessionId);
      return null;
    }

    // 更新最后访问时间
    session.lastAccessedAt = now;

    // 检查是否需要续期
    if (now - session.createdAt > this.config.renewThreshold * 1000) {
      session.createdAt = now;
    }

    return session;
  }

  /**
   * 更新会话数据
   */
  async updateSession(sessionId: string, updates: Partial<SessionData>): Promise<boolean> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return false;
    }

    Object.assign(session, updates, {
      lastAccessedAt: Date.now(),
    });

    return true;
  }

  /**
   * 销毁会话
   */
  async destroySession(sessionId: string): Promise<boolean> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return false;
    }

    // 从用户会话列表中移除
    const userSessionSet = this.userSessions.get(session.userId);
    if (userSessionSet) {
      userSessionSet.delete(sessionId);
      if (userSessionSet.size === 0) {
        this.userSessions.delete(session.userId);
      }
    }

    this.sessions.delete(sessionId);
    return true;
  }

  /**
   * 销毁用户的所有会话
   */
  async destroyUserSessions(userId: string): Promise<number> {
    const userSessionSet = this.userSessions.get(userId);
    if (!userSessionSet) {
      return 0;
    }

    let destroyedCount = 0;
    for (const sessionId of userSessionSet) {
      if (this.sessions.delete(sessionId)) {
        destroyedCount++;
      }
    }

    this.userSessions.delete(userId);
    return destroyedCount;
  }

  /**
   * 获取用户的所有会话
   */
  async getUserSessions(userId: string): Promise<SessionData[]> {
    const userSessionSet = this.userSessions.get(userId);
    if (!userSessionSet) {
      return [];
    }

    const sessions: SessionData[] = [];
    for (const sessionId of userSessionSet) {
      const session = this.sessions.get(sessionId);
      if (session) {
        sessions.push(session);
      }
    }

    return sessions;
  }

  /**
   * 清理过期会话
   */
  async cleanupExpiredSessions(): Promise<number> {
    const now = Date.now();
    let cleanedCount = 0;

    for (const [sessionId, session] of this.sessions.entries()) {
      if (now - session.createdAt > this.config.maxAge * 1000) {
        await this.destroySession(sessionId);
        cleanedCount++;
      }
    }

    return cleanedCount;
  }

  /**
   * 获取会话统计信息
   */
  getSessionStats(): {
    totalSessions: number;
    totalUsers: number;
    averageSessionsPerUser: number;
  } {
    const totalSessions = this.sessions.size;
    const totalUsers = this.userSessions.size;
    const averageSessionsPerUser = totalUsers > 0 ? totalSessions / totalUsers : 0;

    return {
      totalSessions,
      totalUsers,
      averageSessionsPerUser: Math.round(averageSessionsPerUser * 100) / 100,
    };
  }

  /**
   * 生成会话ID
   */
  private generateSessionId(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * 强制执行会话数量限制
   */
  private async enforceSessionLimit(userId: string): Promise<void> {
    const userSessionSet = this.userSessions.get(userId);
    if (!userSessionSet || userSessionSet.size < this.config.maxSessions) {
      return;
    }

    // 找到最旧的会话并删除
    let oldestSessionId: string | null = null;
    let oldestTime = Date.now();

    for (const sessionId of userSessionSet) {
      const session = this.sessions.get(sessionId);
      if (session && session.lastAccessedAt < oldestTime) {
        oldestTime = session.lastAccessedAt;
        oldestSessionId = sessionId;
      }
    }

    if (oldestSessionId) {
      await this.destroySession(oldestSessionId);
    }
  }
}
