# Nginx 网关 (nginx-gateway)

## 职责与边界
- 反向代理与负载均衡（/api → api-backend）
- SSL 终止与安全头
- 基础防护（限流/超时/缓存）

## 参考架构
- 上游：api-backend、web-frontend
- 下游：Cloudflare WAF（可选）

## 最小配置片段
```nginx
http {
  log_format json '{"time":"$time_iso8601","ip":"$remote_addr","req":"$request","status":$status,"rt":$request_time,"ua":"$http_user_agent","reqid":"$request_id"}';
  map $http_x_request_id $reqid { default $request_id; }
  server {
    listen 443 ssl http2;
    server_name example.com;
    # ssl_certificate /path; ssl_certificate_key /path;

    location /api/ {
      proxy_pass http://api-backend:3000/;
      proxy_set_header X-Request-ID $reqid;
      proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
      proxy_set_header X-Forwarded-Proto $scheme;
      proxy_read_timeout 30s;
    }
  }
}
```

## 安全与性能基线
- 安全头：HSTS、X-Frame-Options、X-Content-Type-Options、CSP
- 超时：read 30s / send 30s / keepalive 75s
- 压缩：gzip/brotli 按需

## 运行与运维
- 日志：json 格式，接入 Loki
- 健康：upstream 健康检查（被动/主动）
- 回滚：保留上一个稳定配置，先 dry-run 再 reload

