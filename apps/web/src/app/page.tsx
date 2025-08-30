import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  CreditCardIcon,
  ShoppingCartIcon,
  UserGroupIcon,
  ChartBarIcon
} from '@heroicons/react/24/outline';

export default function HomePage() {
  const t = useTranslations();
  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 to-primary-100">
      <div className="container mx-auto px-4 py-16">
        {/* Header */}
        <div className="text-center mb-16">
          <h1 className="text-4xl font-bold text-gray-900 mb-4">
            {t('app.title')}
          </h1>
          <p className="text-xl text-gray-600 max-w-2xl mx-auto">
            {t('app.description')}
          </p>
        </div>

        {/* Feature Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 mb-16">
          <FeatureCard
            icon={<CreditCardIcon className="h-8 w-8" />}
            title="支付管理"
            description="支付订单处理、退款管理、支付网关集成"
            href="/payments"
            color="primary"
          />
          <FeatureCard
            icon={<ShoppingCartIcon className="h-8 w-8" />}
            title="订单管理"
            description="订单创建、状态跟踪、订单历史记录"
            href="/orders"
            color="success"
          />
          <FeatureCard
            icon={<UserGroupIcon className="h-8 w-8" />}
            title="用户管理"
            description="用户账户管理、权限控制、身份验证"
            href="/users"
            color="warning"
          />
          <FeatureCard
            icon={<ChartBarIcon className="h-8 w-8" />}
            title="数据分析"
            description="交易统计、收入分析、性能监控"
            href="/analytics"
            color="error"
          />
        </div>

        {/* Quick Actions */}
        <div className="card max-w-4xl mx-auto">
          <div className="card-header">
            <h2 className="text-lg font-medium text-gray-900">快速操作</h2>
          </div>
          <div className="card-body">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Link href="/orders/new" className="btn-primary">
                创建新订单
              </Link>
              <Link href="/products" className="btn-secondary">
                管理商品
              </Link>
              <Link href="/payments" className="btn-outline">
                查看支付记录
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface FeatureCardProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  href: string;
  color: 'primary' | 'success' | 'warning' | 'error';
}

function FeatureCard({ icon, title, description, href, color }: FeatureCardProps) {
  const colorClasses = {
    primary: 'text-primary-600 bg-primary-100',
    success: 'text-success-600 bg-success-100',
    warning: 'text-warning-600 bg-warning-100',
    error: 'text-error-600 bg-error-100',
  };

  return (
    <Link href={href} className="card hover:shadow-lg transition-shadow duration-200">
      <div className="card-body text-center">
        <div className={`inline-flex p-3 rounded-lg ${colorClasses[color]} mb-4`}>
          {icon}
        </div>
        <h3 className="text-lg font-semibold text-gray-900 mb-2">{title}</h3>
        <p className="text-gray-600 text-sm">{description}</p>
      </div>
    </Link>
  );
}
