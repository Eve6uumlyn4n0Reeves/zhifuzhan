'use client';
import Protected from '@/components/auth/Protected';

import { useMutation, useQuery } from '@tanstack/react-query';
import api from '@/lib/apiClient';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useFieldArray } from 'react-hook-form';
import { toast } from 'react-hot-toast';
import { useRouter } from 'next/navigation';
import OrderEstimate, { OrderEstimateProps } from '@/components/orders/OrderEstimate';

const schema = z.object({
  items: z.array(
    z.object({
      skuId: z.string().min(1, '必填'),
      quantity: z.coerce.number().min(1, '至少 1 件').max(99, '最多 99 件'),
    })
  ).min(1, '至少添加 1 个商品'),
  couponCode: z.string().optional(),
  notes: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

async function fetchSkus() {
  const res = await api.get('/products/skus');
  return res.data?.data || [];
}

function NewOrderPage() {
  const router = useRouter();
  const { data: skus } = useQuery<any[]>({ queryKey: ['skus'], queryFn: fetchSkus });

  const { control, register, handleSubmit, watch, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { items: [{ skuId: '', quantity: 1 }] },
  });

  const { fields, append, remove } = useFieldArray({ control, name: 'items' });

  // 监听表单变化用于价格预估
  const watchedItems = watch('items');
  const watchedCoupon = watch('couponCode');

  const mutation = useMutation({
    mutationFn: async (values: FormValues) => {
      const res = await api.post('/orders', values, { headers: { 'Idempotency-Key': `web_${Date.now()}` } });
      return res.data?.data;
    },
    onSuccess: (data: any) => {
      toast.success('订单创建成功');
      router.push(`/orders/${data.id}`);
    },
    onError: async (err: any) => {
      const { mapApiError } = await import('@/lib/errors');
      toast.error(mapApiError(err));
    }
  });

  return (
    <div className="container mx-auto px-4 py-6">
      <h1 className="text-2xl font-semibold mb-6">新建订单</h1>

      <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="space-y-6 max-w-2xl">
        <div className="space-y-4">
          {fields.map((field, index) => (
            <div key={field.id} className="grid grid-cols-12 gap-3 items-end">
              <div className="col-span-7">
                <label className="block text-sm text-gray-600 mb-1">SKU</label>
                <select
                  {...register(`items.${index}.skuId` as const)}
                  className="w-full border rounded px-3 py-2"
                >
                  <option value="">请选择 SKU</option>
                  {skus?.map((sku: any) => (
                    <option key={sku.id} value={sku.id}>{sku.name}（库存{sku.inventory}）</option>
                  ))}
                </select>
                {errors.items?.[index]?.skuId && <p className="text-sm text-red-600 mt-1">{errors.items[index]?.skuId?.message as any}</p>}
              </div>
              <div className="col-span-3">
                <label className="block text-sm text-gray-600 mb-1">数量</label>
                <input type="number" min={1} max={99} {...register(`items.${index}.quantity` as const)} className="w-full border rounded px-3 py-2" />
                {errors.items?.[index]?.quantity && <p className="text-sm text-red-600 mt-1">{errors.items[index]?.quantity?.message as any}</p>}
              </div>
              <div className="col-span-2 text-right">
                <button type="button" onClick={() => remove(index)} className="btn-secondary">移除</button>
              </div>
            </div>
          ))}
          <button type="button" onClick={() => append({ skuId: '', quantity: 1 })} className="btn-outline">添加商品</button>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm text-gray-600 mb-1">优惠券</label>
            <input {...register('couponCode')} className="w-full border rounded px-3 py-2" placeholder="可选" />
          </div>
          <div>
            <label className="block text-sm text-gray-600 mb-1">备注</label>
            <input {...register('notes')} className="w-full border rounded px-3 py-2" placeholder="可选" />
          </div>
        </div>

        {/* 价格预估 */}
        <OrderEstimate
          items={(watchedItems || []) as OrderEstimateProps['items']}
          couponCode={watchedCoupon as OrderEstimateProps['couponCode']}
        />

        <div className="flex items-center gap-3">
          <button type="submit" className="btn-primary" disabled={mutation.isPending}>创建订单</button>
          {mutation.isPending && <span className="text-gray-500 text-sm">提交中...</span>}
        </div>
      </form>
    </div>
  );
}

export default function Page() {
  return (
    <Protected>
      <NewOrderPage />
    </Protected>
  );
}


