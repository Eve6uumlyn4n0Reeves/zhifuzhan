import { z } from 'zod';
export declare const createPaginationSchema: () => z.ZodObject<{
    page: z.ZodDefault<z.ZodNumber>;
    limit: z.ZodDefault<z.ZodNumber>;
    sort: z.ZodOptional<z.ZodString>;
    filter: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    page: number;
    limit: number;
    filter?: string | undefined;
    sort?: string | undefined;
}, {
    filter?: string | undefined;
    sort?: string | undefined;
    page?: number | undefined;
    limit?: number | undefined;
}>;
export declare const createIdParamSchema: () => z.ZodObject<{
    id: z.ZodString;
}, "strip", z.ZodTypeAny, {
    id: string;
}, {
    id: string;
}>;
export declare const emailSchema: z.ZodString;
export declare const passwordSchema: z.ZodString;
export declare const usernameSchema: z.ZodString;
export declare const requestIdSchema: z.ZodString;
export declare const idempotencyKeySchema: z.ZodString;
export declare const amountSchema: z.ZodNumber;
export declare const dateRangeSchema: z.ZodEffects<z.ZodObject<{
    startDate: z.ZodOptional<z.ZodString>;
    endDate: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    startDate?: string | undefined;
    endDate?: string | undefined;
}, {
    startDate?: string | undefined;
    endDate?: string | undefined;
}>, {
    startDate?: string | undefined;
    endDate?: string | undefined;
}, {
    startDate?: string | undefined;
    endDate?: string | undefined;
}>;
export declare function validateUUID(value: string): boolean;
export declare function validateEmail(email: string): boolean;
export declare function sanitizeString(input: string): string;
export declare function formatZodError(error: z.ZodError): Record<string, string[]>;
//# sourceMappingURL=validation.d.ts.map