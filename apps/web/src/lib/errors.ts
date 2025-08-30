export function mapApiError(err: any): string {
  const resp = err?.response;
  if (resp?.data) {
    const code = resp.data.code || resp.data.errorCode;
    const msg = resp.data.message || resp.data.error || resp.statusText;
    // 简单映射，可按 docs/api-design.md 扩充
    switch (code) {
      case 'VALIDATION_ERROR':
        return msg || '参数校验失败';
      case 'UNAUTHORIZED':
        return '未登录或登录已过期';
      case 'FORBIDDEN':
        return '无权限执行该操作';
      case 'RATE_LIMITED':
        return '请求过于频繁，请稍后重试';
      case 'CONFLICT':
        return msg || '资源冲突';
      default:
        return msg || '请求失败，请稍后重试';
    }
  }
  if (err?.message) return err.message;
  return '网络异常或服务器错误';
}

