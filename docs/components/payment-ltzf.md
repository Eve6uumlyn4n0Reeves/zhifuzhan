# 蓝兔支付（LTZF）实现说明

## 环境变量（与实现对齐）
```bash
PAYMENT_GATEWAY=ltzf
LTZF_MCH_ID=your-merchant-id
LTZF_KEY=your-api-key
LTZF_GATEWAY=https://api.ltzf.cn
LTZF_NOTIFY_URL=https://yourdomain.com/api/v1/payments/ltzf/notify
LTZF_RETURN_URL=https://yourdomain.com/payment/result
PAYMENT_WEBHOOK_IPS=1.2.3.4,5.6.7.8
```

## 签名算法
- 排除 `sign` 字段，对剩余参数按 key 字母序排序
- 以 `key=value` 形式用 `&` 连接，末尾追加 `&key=<LTZF_KEY>`
- 对拼接字符串执行 MD5，结果转大写

伪代码：
```text
sorted = sortKeys(params without 'sign')
signString = join(sorted, `${k}=${v}`, '&') + `&key=${LTZF_KEY}`
sign = UPPERCASE(MD5(signString))
```

代码参考：
- apps/api/src/modules/payments/services/payment-gateway.service.ts:1
- apps/api/src/modules/payments/services/payment-callback.service.ts:1

## 回调与验签
- `POST /api/v1/payments/ltzf/notify`
- Header 支持 `X-Real-IP` / `X-Forwarded-For`，用于白名单判定
- `main.ts` 注册了 `fastify-raw-body`，可在需要时扩展“原文验签”

## 金额单位
- 内部统一使用分（cents）存储与比较；对外展示时使用元（yuan）
- 转换工具：`packages/shared/src/utils/currency.util.ts:1`
