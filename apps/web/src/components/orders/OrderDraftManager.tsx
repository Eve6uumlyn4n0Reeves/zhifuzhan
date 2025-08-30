'use client';

import { useLocalStorage } from '@/hooks/useLocalStorage';
import { useTranslations } from 'next-intl';
import { toast } from 'react-hot-toast';

interface OrderDraft {
  items: Array<{ skuId: string; quantity: number }>;
  couponCode?: string;
  notes?: string;
  savedAt: string;
}

interface OrderDraftManagerProps {
  currentDraft: any;
  onLoadDraft: (draft: OrderDraft) => void;
  onSaveDraft: () => void;
}

export default function OrderDraftManager({ 
  currentDraft, 
  onLoadDraft, 
  onSaveDraft 
}: OrderDraftManagerProps) {
  const t = useTranslations();
  const [savedDrafts, setSavedDrafts] = useLocalStorage<OrderDraft[]>('order-drafts', []);

  const handleSaveDraft = () => {
    if (!currentDraft.items?.length || currentDraft.items.every((item: any) => !item.skuId)) {
      toast.error('请先添加商品再保存草稿');
      return;
    }

    const draft: OrderDraft = {
      items: currentDraft.items.filter((item: any) => item.skuId),
      couponCode: currentDraft.couponCode,
      notes: currentDraft.notes,
      savedAt: new Date().toISOString(),
    };

    const newDrafts = [draft, ...savedDrafts.slice(0, 4)]; // 最多保存5个草稿
    setSavedDrafts(newDrafts);
    toast.success('草稿已保存');
    onSaveDraft();
  };

  const handleLoadDraft = (draft: OrderDraft) => {
    onLoadDraft(draft);
    toast.success('草稿已加载');
  };

  const handleDeleteDraft = (index: number) => {
    const newDrafts = savedDrafts.filter((_, i) => i !== index);
    setSavedDrafts(newDrafts);
    toast.success('草稿已删除');
  };

  if (savedDrafts.length === 0) {
    return (
      <div className="bg-gray-50 border border-gray-200 rounded p-4">
        <div className="flex justify-between items-center">
          <span className="text-sm text-gray-600">暂无保存的草稿</span>
          <button
            type="button"
            className="btn-outline text-xs"
            onClick={handleSaveDraft}
          >
            保存当前草稿
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-gray-50 border border-gray-200 rounded p-4">
      <div className="flex justify-between items-center mb-3">
        <h3 className="font-medium text-gray-800">订单草稿</h3>
        <button
          type="button"
          className="btn-outline text-xs"
          onClick={handleSaveDraft}
        >
          保存当前草稿
        </button>
      </div>
      
      <div className="space-y-2">
        {savedDrafts.map((draft, index) => (
          <div key={index} className="bg-white border rounded p-3 text-sm">
            <div className="flex justify-between items-start">
              <div className="flex-1">
                <div className="font-medium">
                  {draft.items.length} 个商品
                  {draft.couponCode && <span className="text-blue-600 ml-2">含优惠券</span>}
                </div>
                <div className="text-xs text-gray-500">
                  {new Date(draft.savedAt).toLocaleString()}
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="text-blue-600 hover:text-blue-800 text-xs"
                  onClick={() => handleLoadDraft(draft)}
                >
                  加载
                </button>
                <button
                  type="button"
                  className="text-red-600 hover:text-red-800 text-xs"
                  onClick={() => handleDeleteDraft(index)}
                >
                  删除
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
