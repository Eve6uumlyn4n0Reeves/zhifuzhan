'use client';

export default function EmptyState({ title = '暂无数据', description }: { title?: string; description?: string }) {
  return (
    <div className="border border-gray-200 bg-white text-gray-600 px-6 py-10 rounded text-center">
      <p className="text-base font-medium">{title}</p>
      {description && <p className="text-sm text-gray-500 mt-1">{description}</p>}
    </div>
  );
}

