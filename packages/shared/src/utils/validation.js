"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.dateRangeSchema = exports.amountSchema = exports.idempotencyKeySchema = exports.requestIdSchema = exports.usernameSchema = exports.passwordSchema = exports.emailSchema = exports.createIdParamSchema = exports.createPaginationSchema = void 0;
exports.validateUUID = validateUUID;
exports.validateEmail = validateEmail;
exports.sanitizeString = sanitizeString;
exports.formatZodError = formatZodError;
const zod_1 = require("zod");
// 通用验证工具
const createPaginationSchema = () => zod_1.z.object({
    page: zod_1.z.coerce.number().int().min(1).default(1),
    limit: zod_1.z.coerce.number().int().min(1).max(100).default(20),
    sort: zod_1.z.string().optional(),
    filter: zod_1.z.string().optional(),
});
exports.createPaginationSchema = createPaginationSchema;
const createIdParamSchema = () => zod_1.z.object({
    id: zod_1.z.string().uuid('Invalid UUID format'),
});
exports.createIdParamSchema = createIdParamSchema;
// 通用字段验证
exports.emailSchema = zod_1.z.string().email('Invalid email format');
exports.passwordSchema = zod_1.z.string().min(8, 'Password must be at least 8 characters');
exports.usernameSchema = zod_1.z.string().min(3).max(50).regex(/^[a-zA-Z0-9_-]+$/, 'Username can only contain letters, numbers, underscores and hyphens');
// 请求ID验证
exports.requestIdSchema = zod_1.z.string().min(1).max(255);
exports.idempotencyKeySchema = zod_1.z.string().min(1).max(255);
// 金额验证（以分为单位）
exports.amountSchema = zod_1.z.number().int().min(0);
// 日期范围验证
exports.dateRangeSchema = zod_1.z.object({
    startDate: zod_1.z.string().datetime().optional(),
    endDate: zod_1.z.string().datetime().optional(),
}).refine((data) => {
    if (data.startDate && data.endDate) {
        return new Date(data.startDate) <= new Date(data.endDate);
    }
    return true;
}, {
    message: 'Start date must be before or equal to end date',
    path: ['endDate'],
});
// 验证工具函数
function validateUUID(value) {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    return uuidRegex.test(value);
}
function validateEmail(email) {
    return exports.emailSchema.safeParse(email).success;
}
function sanitizeString(input) {
    return input.trim().replace(/\s+/g, ' ');
}
// 错误格式化
function formatZodError(error) {
    const formatted = {};
    for (const issue of error.issues) {
        const path = issue.path.join('.');
        if (!formatted[path]) {
            formatted[path] = [];
        }
        formatted[path].push(issue.message);
    }
    return formatted;
}
//# sourceMappingURL=validation.js.map