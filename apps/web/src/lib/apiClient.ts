import axios from 'axios';

// 基于 Next 重写规则：前端请求以 '/api' 开头，后端实际为 NEXT_PUBLIC_API_URL（通常含 /api/v1）
const baseURL = '/api';

function genReqId() {
  // 简易请求ID，避免额外依赖
  return `web_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export const api = axios.create({
  baseURL,
  withCredentials: true,
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  // 添加请求ID与通用头
  (config.headers as any)['X-Request-ID'] = (global as any).__reqid || genReqId();
  (config.headers as any)['Accept'] = 'application/json';
  (config.headers as any)['Content-Type'] = 'application/json';
  (config.headers as any)['Accept-Language'] = navigator?.language || 'zh-CN';
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (error) => {
    // 统一错误提示与上报留钩子
    if (error.response) {
      // 可在此接入 toast 或 Sentry
      // toast.error(error.response.data?.message || '请求失败');
    }
    return Promise.reject(error);
  }
);

export default api;

