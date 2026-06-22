import React, { useEffect, useState, useCallback } from 'react';
import { api } from '../../lib/api';
import toast from 'react-hot-toast';
import Modal from '../../components/admin/Modal';
import PageHeader from '../../components/admin/PageHeader';
import { PlusIcon, PencilIcon, TrashIcon, TagIcon } from '@heroicons/react/24/outline';
import { UNIT_OPTIONS } from '../../types/menu';

interface Category { id: string; name: string; description?: string; displayOrder: number; isActive: boolean; }
interface MenuItem  {
  id: string; name: string; description?: string; categoryId: string;
  unit: string;
  basePrice: number; currentPrice: number; dietaryType: string;
  status: string; isFeatured: boolean; displayOrder: number;
  preparationTimeMins: number; allergens: string[]; sku?: string;
}

const DIETARY_BADGE: Record<string, string> = {
  veg:          'bg-green-100 text-green-700',
  non_veg:      'bg-red-100 text-red-700',
  vegan:        'bg-emerald-100 text-emerald-700',
  contains_egg: 'bg-yellow-100 text-yellow-700',
};
const STATUS_BADGE: Record<string, string> = {
  available:    'bg-green-100 text-green-700',
  out_of_stock: 'bg-orange-100 text-orange-700',
  discontinued: 'bg-gray-100 text-gray-500',
};

const BLANK_ITEM = {
  name: '', description: '', categoryId: '', unit: '1 Portion',
  basePrice: '', currentPrice: '', dietaryType: 'veg',
  status: 'available', isFeatured: false,
  displayOrder: 0, preparationTimeMins: 10, allergens: '', sku: '',
};
const BLANK_CAT = { name: '', description: '', displayOrder: 0 };

export default function AdminMenu() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [items,      setItems]      = useState<MenuItem[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [activeCat,  setActiveCat]  = useState<string>('');

  const [showItemModal, setShowItemModal] = useState(false);
  const [showCatModal,  setShowCatModal]  = useState(false);
  const [editItem,      setEditItem]      = useState<any>(BLANK_ITEM);
  const [editCat,       setEditCat]       = useState<any>(BLANK_CAT);
  const [saving,        setSaving]        = useState(false);

  // Custom unit input toggle
  const [customUnit, setCustomUnit] = useState('');
  const [useCustom,  setUseCustom]  = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [menuRes, catRes] = await Promise.all([api.get('/menu'), api.get('/categories')]);
      const cats: Category[] = catRes.data.categories;
      const allItems: MenuItem[] = menuRes.data.categories.flatMap((c: any) => c.items ?? []);
      setCategories(cats);
      setItems(allItems);
      if (!activeCat && cats.length) setActiveCat(cats[0].id);
    } catch { toast.error('Failed to load menu'); }
    finally   { setLoading(false); }
  }, [activeCat]);

  useEffect(() => { load(); }, []); // eslint-disable-line

  const visibleItems = activeCat ? items.filter((i) => i.categoryId === activeCat) : items;

  // ── Save item ─────────────────────────────────────────────
  async function saveItem(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const resolvedUnit = useCustom ? customUnit.trim() || '1 Portion' : editItem.unit;
      const payload = {
        ...editItem,
        unit:         resolvedUnit,
        basePrice:    Number(editItem.basePrice),
        currentPrice: Number(editItem.currentPrice),
        preparationTimeMins: Number(editItem.preparationTimeMins),
        displayOrder: Number(editItem.displayOrder),
        allergens: editItem.allergens
          ? String(editItem.allergens).split(',').map((s: string) => s.trim()).filter(Boolean)
          : [],
      };
      if (editItem.id) {
        await api.patch(`/menu/${editItem.id}`, payload);
        toast.success('Item updated');
      } else {
        await api.post('/menu', payload);
        toast.success('Item added');
      }
      setShowItemModal(false);
      setUseCustom(false);
      setCustomUnit('');
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message ?? 'Save failed');
    } finally { setSaving(false); }
  }

  // ── Save category ─────────────────────────────────────────
  async function saveCategory(e: React.FormEvent) {
    e.preventDefault(); setSaving(true);
    try {
      const payload = { ...editCat, displayOrder: Number(editCat.displayOrder) };
      if (editCat.id) {
        await api.patch(`/categories/${editCat.id}`, payload);
        toast.success('Category updated');
      } else {
        await api.post('/categories', payload);
        toast.success('Category added');
      }
      setShowCatModal(false); load();
    } catch (err: any) {
      toast.error(err.response?.data?.message ?? 'Save failed');
    } finally { setSaving(false); }
  }

  async function toggleStatus(item: MenuItem) {
    const next = item.status === 'available' ? 'out_of_stock' : 'available';
    try {
      await api.patch(`/menu/${item.id}`, { status: next });
      setItems((prev) => prev.map((i) => i.id === item.id ? { ...i, status: next } : i));
      toast.success(`Marked ${next.replace('_', ' ')}`);
    } catch { toast.error('Update failed'); }
  }

  async function discontinueItem(item: MenuItem) {
    if (!confirm(`Discontinue "${item.name}"?`)) return;
    try {
      await api.delete(`/menu/${item.id}`);
      setItems((prev) => prev.filter((i) => i.id !== item.id));
      toast.success('Item discontinued');
    } catch { toast.error('Failed'); }
  }

  function openAddItem() {
    setEditItem({ ...BLANK_ITEM, categoryId: activeCat });
    setUseCustom(false); setCustomUnit('');
    setShowItemModal(true);
  }

  function openEditItem(item: MenuItem) {
    const isPreset = UNIT_OPTIONS.includes(item.unit as any);
    setEditItem({ ...item, allergens: (item.allergens ?? []).join(', ') });
    setUseCustom(!isPreset);
    setCustomUnit(!isPreset ? item.unit : '');
    setShowItemModal(true);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Menu Management"
        subtitle={`${items.length} items across ${categories.length} categories`}
        action={
          <div className="flex gap-2">
            <button onClick={() => { setEditCat(BLANK_CAT); setShowCatModal(true); }}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-gray-300 dark:border-gray-600 text-sm font-medium hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200">
              <TagIcon className="w-4 h-4" /> Add Category
            </button>
            <button onClick={openAddItem}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-500 text-white text-sm font-medium hover:bg-brand-600">
              <PlusIcon className="w-4 h-4" /> Add Item
            </button>
          </div>
        }
      />

      {/* Category tabs */}
      <div className="flex gap-2 flex-wrap">
        <button onClick={() => setActiveCat('')}
          className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${!activeCat ? 'bg-brand-500 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200'}`}
        >All</button>
        {categories.map((cat) => (
          <button key={cat.id} onClick={() => setActiveCat(cat.id)}
            className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${activeCat === cat.id ? 'bg-brand-500 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200'}`}
          >
            {cat.name}
            <span className="ml-1.5 text-xs opacity-70">({items.filter((i) => i.categoryId === cat.id).length})</span>
          </button>
        ))}
      </div>

      {/* Items table */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">{[1,2,3,4,5].map((i) => <div key={i} className="h-12 bg-gray-100 dark:bg-gray-700 rounded-xl animate-pulse" />)}</div>
        ) : visibleItems.length === 0 ? (
          <div className="text-center py-16 text-gray-400">
            <p className="font-medium">No items yet</p>
            <p className="text-sm mt-1">Click "Add Item" to get started</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm" aria-label="Menu items table">
              <thead className="bg-gray-50 dark:bg-gray-700/50 border-b border-gray-200 dark:border-gray-700">
                <tr>
                  {['Name','Category','Unit','Price / Unit','Dietary','Prep','Status','★','Actions'].map((h) => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                {visibleItems.map((item) => (
                  <tr key={item.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/30 group">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-gray-900 dark:text-white">{item.name}</p>
                      {item.description && <p className="text-xs text-gray-400 truncate max-w-[200px]">{item.description}</p>}
                    </td>
                    <td className="px-4 py-3 text-gray-500 dark:text-gray-400 whitespace-nowrap">
                      {categories.find((c) => c.id === item.categoryId)?.name ?? '—'}
                    </td>
                    {/* Unit column */}
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 text-xs font-semibold whitespace-nowrap">
                        {item.unit || '1 Portion'}
                      </span>
                    </td>
                    {/* Price shows clearly as "per unit" */}
                    <td className="px-4 py-3">
                      <p className="font-bold text-gray-900 dark:text-white">₹{Number(item.currentPrice).toFixed(2)}</p>
                      {Number(item.basePrice) !== Number(item.currentPrice) && (
                        <p className="text-xs text-gray-400 line-through">₹{Number(item.basePrice).toFixed(2)}</p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${DIETARY_BADGE[item.dietaryType] ?? 'bg-gray-100 text-gray-600'}`}>
                        {item.dietaryType.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-500 whitespace-nowrap">{item.preparationTimeMins}m</td>
                    <td className="px-4 py-3">
                      <button onClick={() => toggleStatus(item)}
                        className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${STATUS_BADGE[item.status] ?? 'bg-gray-100'}`}>
                        {item.status.replace(/_/g, ' ')}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-center">
                      {item.isFeatured ? <span className="text-yellow-500 text-base">★</span> : <span className="text-gray-300 text-base">☆</span>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button onClick={() => openEditItem(item)}
                          className="p-1.5 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-900/30 text-blue-500" title="Edit">
                          <PencilIcon className="w-4 h-4" />
                        </button>
                        <button onClick={() => discontinueItem(item)}
                          className="p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/30 text-red-400" title="Discontinue">
                          <TrashIcon className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Add/Edit Item Modal ─────────────────────────────── */}
      <Modal open={showItemModal} onClose={() => setShowItemModal(false)}
        title={editItem.id ? 'Edit Menu Item' : 'Add Menu Item'} maxWidth="max-w-2xl">
        <form onSubmit={saveItem} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">

            {/* Name */}
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Item Name *</label>
              <input required value={editItem.name}
                onChange={(e) => setEditItem((p: any) => ({ ...p, name: e.target.value }))}
                className="input w-full" placeholder="e.g. Chicken Biryani" />
            </div>

            {/* Description */}
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Description</label>
              <textarea rows={2} value={editItem.description ?? ''}
                onChange={(e) => setEditItem((p: any) => ({ ...p, description: e.target.value }))}
                className="input w-full resize-none" placeholder="Short description…" />
            </div>

            {/* Category */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Category *</label>
              <select required value={editItem.categoryId}
                onChange={(e) => setEditItem((p: any) => ({ ...p, categoryId: e.target.value }))}
                className="input w-full">
                <option value="">Select…</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>

            {/* Dietary */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Dietary Type</label>
              <select value={editItem.dietaryType}
                onChange={(e) => setEditItem((p: any) => ({ ...p, dietaryType: e.target.value }))}
                className="input w-full">
                {['veg','non_veg','vegan','contains_egg'].map((d) => (
                  <option key={d} value={d}>{d.replace(/_/g,' ')}</option>
                ))}
              </select>
            </div>

            {/* ── Unit field ─────────────────────────────────── */}
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Unit <span className="text-gray-400 font-normal">(price is per this unit)</span> *
              </label>

              {/* Preset buttons */}
              <div className="flex flex-wrap gap-2 mb-2">
                {UNIT_OPTIONS.map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => { setEditItem((p: any) => ({ ...p, unit: u })); setUseCustom(false); }}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ${
                      !useCustom && editItem.unit === u
                        ? 'bg-brand-500 text-white border-brand-500'
                        : 'bg-white dark:bg-gray-700 border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:border-brand-400 hover:text-brand-600'
                    }`}
                  >
                    {u}
                  </button>
                ))}
                {/* Custom option */}
                <button
                  type="button"
                  onClick={() => setUseCustom(true)}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ${
                    useCustom
                      ? 'bg-purple-500 text-white border-purple-500'
                      : 'bg-white dark:bg-gray-700 border-gray-300 dark:border-gray-600 text-gray-500 hover:border-purple-400'
                  }`}
                >
                  + Custom
                </button>
              </div>

              {/* Custom unit text input */}
              {useCustom && (
                <input
                  autoFocus
                  value={customUnit}
                  onChange={(e) => setCustomUnit(e.target.value)}
                  placeholder="e.g. 200 Gm, Half Plate, 2 Pieces…"
                  className="input w-full"
                />
              )}

              {/* Preview */}
              <p className="text-xs text-gray-400 mt-1.5">
                Will display as:{' '}
                <span className="font-semibold text-gray-600 dark:text-gray-300">
                  ₹{editItem.currentPrice || '0'} / {useCustom ? (customUnit || '…') : editItem.unit}
                </span>
              </p>
            </div>

            {/* Base price */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Base / Cost Price (₹)</label>
              <input type="number" min="0" step="0.01" value={editItem.basePrice}
                onChange={(e) => setEditItem((p: any) => ({ ...p, basePrice: e.target.value, currentPrice: e.target.value }))}
                className="input w-full" placeholder="0.00" />
            </div>

            {/* Selling price */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Selling Price (₹) *{' '}
                <span className="text-gray-400 font-normal text-xs">
                  per {useCustom ? (customUnit || 'unit') : editItem.unit}
                </span>
              </label>
              <input required type="number" min="0" step="0.01" value={editItem.currentPrice}
                onChange={(e) => setEditItem((p: any) => ({ ...p, currentPrice: e.target.value }))}
                className="input w-full" placeholder="0.00" />
            </div>

            {/* Prep time */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Prep Time (mins)</label>
              <input type="number" min="1" max="120" value={editItem.preparationTimeMins}
                onChange={(e) => setEditItem((p: any) => ({ ...p, preparationTimeMins: e.target.value }))}
                className="input w-full" />
            </div>

            {/* Status */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Status</label>
              <select value={editItem.status}
                onChange={(e) => setEditItem((p: any) => ({ ...p, status: e.target.value }))}
                className="input w-full">
                <option value="available">Available</option>
                <option value="out_of_stock">Out of Stock</option>
                <option value="discontinued">Discontinued</option>
              </select>
            </div>

            {/* SKU */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">SKU</label>
              <input value={editItem.sku ?? ''} onChange={(e) => setEditItem((p: any) => ({ ...p, sku: e.target.value }))}
                className="input w-full" placeholder="Optional" />
            </div>

            {/* Display order */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Display Order</label>
              <input type="number" value={editItem.displayOrder}
                onChange={(e) => setEditItem((p: any) => ({ ...p, displayOrder: e.target.value }))}
                className="input w-full" />
            </div>

            {/* Allergens */}
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Allergens (comma-separated)</label>
              <input value={editItem.allergens}
                onChange={(e) => setEditItem((p: any) => ({ ...p, allergens: e.target.value }))}
                className="input w-full" placeholder="e.g. gluten, dairy, nuts" />
            </div>

            {/* Featured */}
            <div className="col-span-2 flex items-center gap-2">
              <input type="checkbox" id="featured" checked={editItem.isFeatured}
                onChange={(e) => setEditItem((p: any) => ({ ...p, isFeatured: e.target.checked }))}
                className="w-4 h-4 rounded border-gray-300 text-brand-500 focus:ring-brand-500" />
              <label htmlFor="featured" className="text-sm text-gray-700 dark:text-gray-300">Mark as Featured</label>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-gray-100 dark:border-gray-700">
            <button type="button" onClick={() => setShowItemModal(false)}
              className="px-4 py-2 rounded-xl border border-gray-300 text-sm font-medium hover:bg-gray-50 dark:border-gray-600 dark:hover:bg-gray-700">
              Cancel
            </button>
            <button type="submit" disabled={saving}
              className="px-5 py-2 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium disabled:opacity-50">
              {saving ? 'Saving…' : editItem.id ? 'Update Item' : 'Add Item'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── Add/Edit Category Modal ─────────────────────────── */}
      <Modal open={showCatModal} onClose={() => setShowCatModal(false)}
        title={editCat.id ? 'Edit Category' : 'Add Category'}>
        <form onSubmit={saveCategory} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Category Name *</label>
            <input required value={editCat.name}
              onChange={(e) => setEditCat((p: any) => ({ ...p, name: e.target.value }))}
              className="input w-full" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Description</label>
            <input value={editCat.description ?? ''}
              onChange={(e) => setEditCat((p: any) => ({ ...p, description: e.target.value }))}
              className="input w-full" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Display Order</label>
            <input type="number" value={editCat.displayOrder}
              onChange={(e) => setEditCat((p: any) => ({ ...p, displayOrder: e.target.value }))}
              className="input w-full" />
          </div>
          <div className="flex justify-end gap-3 pt-2 border-t border-gray-100 dark:border-gray-700">
            <button type="button" onClick={() => setShowCatModal(false)}
              className="px-4 py-2 rounded-xl border border-gray-300 text-sm font-medium hover:bg-gray-50 dark:border-gray-600">
              Cancel
            </button>
            <button type="submit" disabled={saving}
              className="px-5 py-2 rounded-xl bg-brand-500 text-white text-sm font-medium disabled:opacity-50">
              {saving ? 'Saving…' : 'Save Category'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
