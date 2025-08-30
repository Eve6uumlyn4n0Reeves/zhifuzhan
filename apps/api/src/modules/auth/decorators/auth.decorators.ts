import { SetMetadata, createParamDecorator, ExecutionContext } from '@nestjs/common';
import { FastifyRequest } from 'fastify';
import { UserRole, Permission, AuthUser } from '../dto/auth.dto';
import { IS_PUBLIC_KEY, ROLES_KEY, PERMISSIONS_KEY } from '../guards/auth.guard';

/**
 * 标记端点为公开访问，不需要认证
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/**
 * 要求用户具有指定角色
 */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

/**
 * 要求用户具有指定权限
 */
export const Permissions = (...permissions: Permission[]) => SetMetadata(PERMISSIONS_KEY, permissions);

/**
 * 获取当前认证用户信息
 */
export const CurrentUser = createParamDecorator(
  (data: keyof AuthUser | undefined, ctx: ExecutionContext): AuthUser | any => {
    const request = ctx.switchToHttp().getRequest<FastifyRequest>();
    const user = (request as any).user as AuthUser;

    return data ? user?.[data] : user;
  },
);

/**
 * 获取当前用户ID
 */
export const CurrentUserId = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): string => {
    const request = ctx.switchToHttp().getRequest<FastifyRequest>();
    const user = (request as any).user as AuthUser;
    return user?.id;
  },
);

/**
 * 检查用户是否为管理员
 */
export const AdminOnly = () => Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN);

/**
 * 检查用户是否为超级管理员
 */
export const SuperAdminOnly = () => Roles(UserRole.SUPER_ADMIN);

/**
 * 要求用户管理权限
 */
export const RequireUserManagement = () => Permissions(Permission.USER_WRITE, Permission.USER_DELETE);

/**
 * 要求订单管理权限
 */
export const RequireOrderManagement = () => Permissions(Permission.ORDER_MANAGE);

/**
 * 要求商品管理权限
 */
export const RequireProductManagement = () => Permissions(Permission.PRODUCT_MANAGE);

/**
 * 要求库存管理权限
 */
export const RequireInventoryManagement = () => Permissions(Permission.INVENTORY_MANAGE);

/**
 * 要求支付管理权限
 */
export const RequirePaymentManagement = () => Permissions(Permission.PAYMENT_MANAGE);

/**
 * 要求系统管理权限
 */
export const RequireSystemAdmin = () => Permissions(Permission.SYSTEM_ADMIN);
