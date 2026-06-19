import React, { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import toast from 'react-hot-toast';

export default function AdminMenu() {
  const [categories, setCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/menu')
      .then(({ data }) => setCategories(data.categories))
      .catch(() => toast.error('Failed to load menu'))
      .finally(() => setLoading(false));
  }, []);

  async function toggleAvailability(itemId: string, current: string) {
    const newStatus = current === 'available' ? 'out_of_stock' : 'available';
    try {
      await api.patch(`/menu/${itemId}`, { status: newStatus });
      setCategories((prev) => prev.map((cat) => ({
        ...cat,
        items: cat.items.map((i: any) => i.id === itemId ? { ...i, status: newStatus } : i),
      })));
      toast.success(`Item marked ${newStatus.replace('_', ' ')}`);
    } catch {
      toast.error('Failed to update item');
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Menu Management</h1>
      {loading ? (
        <div className="space-y-3">{[1,2,3].map((i) => <div key={i} className="skeleton h-40 rounded-xl" />)}</div>
      ) : (
        categories.map((cat) => (
          <section key={cat.id} className="card space-y-3">
            <h2 className="text-xl font-bold text-gray-800 dark:text-white">{cat.name}</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {cat.items?.map((item: any) => (
                <div key={item.id} className="flex items-center gap-3 p-3 rounded-xl border border-gray-100 dark:border-gray-700">
                  <div className="flex-1">
                    <p className="font-semibold">{item.name}</p>
                    <p className="text-sm text-gray-500">₹{Number(item.currentPrice).toFixed(2)} · {item.dietaryType}</p>
                  </div>
                  <button
                    onClick={() => toggleAvailability(item.id, item.status)}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium min-h-[40px] ${
                      item.status === 'available'
                        ? 'bg-green-100 text-green-700 hover:bg-green-200'
                        : 'bg-red-100 text-red-700 hover:bg-red-200'
                    }`}
                  >
                    {item.status === 'available' ? 'Available' : 'Out of Stock'}
                  </button>
                </div>
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
