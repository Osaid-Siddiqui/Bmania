import React, { useMemo, useState } from 'react';
import { Copy, Edit3, FolderPlus, Plus, Search, Trash2, Utensils } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '../../db/dexieDb';
import { useAuth } from '../../contexts/AuthContext';
import { useDataQuery } from '../../hooks/useDataSync';
import { dataService, emitDbChange, uid } from '../../services/dataService';
import { formatMoney } from '../../utils/formatCurrency';
import {
  ConfirmDialog,
  Modal,
  PageHeader,
  ProductThumbnail,
} from '../../components/common/UiPrimitives';
import type { Category, Product, RecipeIngredient } from '../../types/domain';

export function ProductsPage() {
  const { user } = useAuth();
  const { data } = useDataQuery(
    async () => {
      const [products, categories, inventory, recipes, settings] = await Promise.all([
        db.products.toArray(),
        db.categories.orderBy('sortOrder').toArray(),
        db.inventoryItems.toArray(),
        db.recipes.toArray(),
        db.settings.get('singleton'),
      ]);
      return { products, categories, inventory, recipes, settings };
    },
    { products: [], categories: [], inventory: [], recipes: [], settings: undefined }
  );

  const cur = data.settings?.currencySymbol ?? 'PKR ';
  const [catFilter, setCatFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProd, setEditingProd] = useState<Product | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');

  // Form states
  const [pName, setPName] = useState('');
  const [pSku, setPSku] = useState('');
  const [pCatId, setPCatId] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pPrice, setPPrice] = useState('1250');
  const [pCost, setPCost] = useState('420');
  const [pPrep, setPPrep] = useState('10');
  const [pImg, setPImg] = useState('');
  const [pAvailable, setPAvailable] = useState(true);
  const [pFeatured, setPFeatured] = useState(false);
  const [pRecipe, setPRecipe] = useState<RecipeIngredient[]>([]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.products.filter((p) => {
      if (catFilter !== 'all' && p.categoryId !== catFilter) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.sku.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data.products, catFilter, search]);

  const sellingNum = Number(pPrice) || 0;
  const costNum = Number(pCost) || 0;
  const grossProfit = sellingNum - costNum;
  const marginPct = sellingNum > 0 ? (grossProfit / sellingNum) * 100 : 0;

  const openCreate = () => {
    setEditingProd(null);
    setPName('');
    setPSku(`BM-NEW-${data.products.length + 1}`);
    setPCatId(data.categories[0]?.id ?? '');
    setPDesc('');
    setPPrice('1250');
    setPCost('420');
    setPPrep('10');
    setPImg('/src/assets/images/bmania_hero_burger_1796371945565.jpg');
    setPAvailable(true);
    setPFeatured(false);
    setPRecipe([]);
    setProductModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditingProd(p);
    setPName(p.name);
    setPSku(p.sku);
    setPCatId(p.categoryId);
    setPDesc(p.description);
    setPPrice(String(p.sellingPrice));
    setPCost(String(p.ingredientCost));
    setPPrep(String(p.prepTimeMinutes));
    setPImg(p.imageUrl);
    setPAvailable(p.available);
    setPFeatured(Boolean(p.isFeatured));
    const rec = data.recipes.find((r) => r.productId === p.id);
    setPRecipe(rec?.ingredients ?? []);
    setProductModalOpen(true);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPImg(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const cat = data.categories.find((c) => c.id === pCatId);
    const now = new Date().toISOString();
    const prodId = editingProd?.id ?? uid('prd');

    const payload: Product = {
      id: prodId,
      sku: pSku.trim(),
      name: pName.trim(),
      categoryId: pCatId,
      categoryName: cat?.name ?? 'Menu',
      imageUrl: pImg,
      description: pDesc.trim(),
      sellingPrice: sellingNum,
      ingredientCost: costNum,
      prepTimeMinutes: Number(pPrep) || 8,
      available: pAvailable,
      isFeatured: pFeatured,
      variants: editingProd?.variants ?? [],
      addons: editingProd?.addons ?? [],
      createdAt: editingProd?.createdAt ?? now,
    };

    await db.products.put(payload);
    const existingRec = await db.recipes.where('productId').equals(prodId).first();
    await db.recipes.put({
      id: existingRec?.id ?? uid('rec'),
      productId: prodId,
      ingredients: pRecipe,
      updatedAt: now,
    });

    await dataService.logActivity(
      user?.fullName ?? 'Staff',
      user?.role ?? 'admin',
      editingProd ? 'Updated Product' : 'Created Product',
      'Product',
      payload.sku,
      `${payload.name} (${formatMoney(payload.sellingPrice, cur)})`
    );
    emitDbChange('products');
    toast.success(editingProd ? 'Product updated.' : 'Product created.');
    setProductModalOpen(false);
  };

  const handleDuplicate = async (p: Product) => {
    const newId = uid('prd');
    const copy: Product = {
      ...p,
      id: newId,
      sku: `${p.sku}-COPY`,
      name: `${p.name} (Copy)`,
      createdAt: new Date().toISOString(),
    };
    await db.products.put(copy);
    const rec = await db.recipes.where('productId').equals(p.id).first();
    if (rec) {
      await db.recipes.put({ ...rec, id: uid('rec'), productId: newId });
    }
    emitDbChange('products');
    toast.success(`Duplicated ${p.name}`);
  };

  const toggleAvailability = async (p: Product) => {
    const next = !p.available;
    await db.products.update(p.id, { available: next });
    if (!next) {
      await dataService.addNotification(
        `Product Marked Unavailable: ${p.name}`,
        `SKU ${p.sku} was toggled out of stock on the menu.`,
        'inventory',
        '/crm/products'
      );
    }
    emitDbChange('products');
    toast.success(`${p.name} marked ${next ? 'Available' : 'Unavailable'}`);
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const cat: Category = {
      id: uid('cat'),
      name: newCatName.trim(),
      description: newCatDesc.trim(),
      sortOrder: data.categories.length + 1,
      active: true,
    };
    await db.categories.put(cat);
    emitDbChange('products');
    setNewCatName('');
    setNewCatDesc('');
    toast.success(`Category "${cat.name}" created.`);
  };

  const addRecipeIngredient = () => {
    const firstInv = data.inventory[0];
    if (!firstInv) return;
    setPRecipe((prev) => [
      ...prev,
      {
        inventoryItemId: firstInv.id,
        inventoryItemName: firstInv.name,
        unit: firstInv.unit,
        quantity: 1,
      },
    ]);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Products & Menu Management"
        subtitle="Manage menu items, categories, automatic profit margins, and recipe ingredient deductions."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCatModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#E5E7EB] bg-white hover:bg-slate-50 cursor-pointer"
            >
              <FolderPlus className="w-4 h-4" />
              Categories ({data.categories.length})
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Product
            </button>
          </div>
        }
      />

      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => setCatFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
              catFilter === 'all' ? 'bg-[#111827] text-white' : 'bg-slate-100 text-[#64748B]'
            }`}
          >
            All ({data.products.length})
          </button>
          {data.categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCatFilter(c.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                catFilter === c.id ? 'bg-[#F97316] text-white' : 'bg-slate-100 text-[#64748B]'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search menu or SKU..."
            className="w-full pl-9 pr-3 py-1.5 text-xs border border-[#E5E7EB] rounded-lg"
          />
        </div>
      </div>

      {/* Product Table */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-[#E5E7EB]">
              <tr className="text-left text-xs text-[#64748B]">
                <th className="py-3 px-4 font-medium">Product</th>
                <th className="py-3 px-4 font-medium">SKU / Category</th>
                <th className="py-3 px-4 font-medium text-right">Selling Price</th>
                <th className="py-3 px-4 font-medium text-right">Cost</th>
                <th className="py-3 px-4 font-medium text-right">Profit &amp; Margin</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((p) => {
                const profit = p.sellingPrice - p.ingredientCost;
                const margin = p.sellingPrice > 0 ? (profit / p.sellingPrice) * 100 : 0;
                return (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <ProductThumbnail src={p.imageUrl} alt={p.name} tone={p.visualTone} className="w-11 h-11 rounded-lg" />
                        <div>
                          <div className="text-xs font-semibold text-[#111827]">{p.name}</div>
                          <div className="text-[11px] text-[#64748B] line-clamp-1 max-w-xs">{p.description}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-mono text-xs text-[#111827]">{p.sku}</div>
                      <div className="text-[11px] text-[#64748B]">{p.categoryName}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums">
                      {formatMoney(p.sellingPrice, cur)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-[#64748B] tabular-nums">
                      {formatMoney(p.ingredientCost, cur)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                      <span className="font-semibold text-[#16A34A]">{formatMoney(profit, cur)}</span>
                      <span className="text-[#64748B] ml-1.5">({margin.toFixed(1)}%)</span>
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => toggleAvailability(p)}
                        className={`px-2.5 py-0.5 rounded-md text-xs font-medium border cursor-pointer ${
                          p.available
                            ? 'bg-green-50 text-green-700 border-green-200'
                            : 'bg-red-50 text-red-700 border-red-200'
                        }`}
                      >
                        {p.available ? 'Available' : 'Unavailable'}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          className="p-1.5 rounded-lg border border-[#E5E7EB] hover:bg-slate-100 cursor-pointer"
                          title="Edit"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicate(p)}
                          className="p-1.5 rounded-lg border border-[#E5E7EB] hover:bg-slate-100 cursor-pointer"
                          title="Duplicate"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(p)}
                          className="p-1.5 rounded-lg border border-[#E5E7EB] text-[#DC2626] hover:bg-red-50 cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Product Modal */}
      <Modal
        open={productModalOpen}
        onClose={() => setProductModalOpen(false)}
        title={editingProd ? `Edit ${editingProd.name}` : 'Add New Menu Product'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveProduct} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-medium mb-1">Product Name</label>
              <input type="text" required value={pName} onChange={(e) => setPName(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
            </div>
            <div>
              <label className="block font-medium mb-1">SKU</label>
              <input type="text" required value={pSku} onChange={(e) => setPSku(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono" />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-medium mb-1">Category</label>
              <select value={pCatId} onChange={(e) => setPCatId(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white">
                {data.categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Selling Price ({cur.trim()})</label>
              <input type="number" step="1" required value={pPrice} onChange={(e) => setPPrice(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono" />
            </div>
            <div>
              <label className="block font-medium mb-1">Ingredient Cost ({cur.trim()})</label>
              <input type="number" step="1" required value={pCost} onChange={(e) => setPCost(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono" />
            </div>
            <div>
              <label className="block font-medium mb-1">Prep Time (min)</label>
              <input type="number" value={pPrep} onChange={(e) => setPPrep(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono" />
            </div>
          </div>

          {/* Live Profit Calculation Strip */}
          <div className="p-3 rounded-lg bg-slate-50 border border-[#E5E7EB] flex items-center justify-between">
            <span className="text-[#64748B]">Automatic Gross Profit Calculation</span>
            <span className="font-mono font-bold text-[#16A34A] tabular-nums">
              Profit: {formatMoney(grossProfit, cur)} · Margin: {marginPct.toFixed(1)}%
            </span>
          </div>

          <div>
            <label className="block font-medium mb-1">Description</label>
            <textarea rows={2} value={pDesc} onChange={(e) => setPDesc(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <div>
              <label className="block font-medium mb-1">Upload Product Image</label>
              <input type="file" accept="image/*" onChange={handleImageUpload} className="text-xs" />
            </div>
            <div className="flex items-center gap-4 pt-3 sm:pt-0">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={pAvailable} onChange={(e) => setPAvailable(e.target.checked)} />
                Available on Menu
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={pFeatured} onChange={(e) => setPFeatured(e.target.checked)} />
                Featured Item
              </label>
            </div>
          </div>

          {/* Recipe Builder */}
          <div className="border-t border-[#E5E7EB] pt-3">
            <div className="flex items-center justify-between mb-2">
              <div className="font-semibold text-[#111827] flex items-center gap-1.5">
                <Utensils className="w-3.5 h-3.5 text-[#F97316]" />
                Recipe Ingredients (Auto-deducted on order)
              </div>
              <button
                type="button"
                onClick={addRecipeIngredient}
                className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 font-medium cursor-pointer"
              >
                + Add Ingredient
              </button>
            </div>
            <div className="space-y-2">
              {pRecipe.map((ing, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <select
                    value={ing.inventoryItemId}
                    onChange={(e) => {
                      const inv = data.inventory.find((i) => i.id === e.target.value);
                      if (!inv) return;
                      setPRecipe((prev) =>
                        prev.map((row, rIdx) =>
                          rIdx === idx
                            ? { ...row, inventoryItemId: inv.id, inventoryItemName: inv.name, unit: inv.unit }
                            : row
                        )
                      );
                    }}
                    className="col-span-7 px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg bg-white"
                  >
                    {data.inventory.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name} ({i.unit})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    value={ing.quantity}
                    onChange={(e) =>
                      setPRecipe((prev) =>
                        prev.map((row, rIdx) => (rIdx === idx ? { ...row, quantity: Number(e.target.value) } : row))
                      )
                    }
                    className="col-span-3 px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setPRecipe((prev) => prev.filter((_, rIdx) => rIdx !== idx))}
                    className="col-span-2 text-[#DC2626] hover:underline"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setProductModalOpen(false)} className="px-4 py-2 rounded-lg border border-[#E5E7EB]">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#F97316] text-white font-semibold">
              Save Product
            </button>
          </div>
        </form>
      </Modal>

      {/* Categories Modal */}
      <Modal open={catModalOpen} onClose={() => setCatModalOpen(false)} title="Manage Product Categories" maxWidth="max-w-md">
        <div className="space-y-4 text-xs">
          <form onSubmit={handleAddCategory} className="space-y-2 pb-3 border-b border-[#E5E7EB]">
            <input
              type="text"
              required
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="New category name (e.g., Special Deals)"
              className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={newCatDesc}
                onChange={(e) => setNewCatDesc(e.target.value)}
                placeholder="Short description"
                className="flex-1 px-3 py-2 border border-[#E5E7EB] rounded-lg"
              />
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#F97316] text-white font-semibold">
                Add
              </button>
            </div>
          </form>
          <div className="divide-y divide-slate-100">
            {data.categories.map((c) => (
              <div key={c.id} className="py-2 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-[#111827]">{c.name}</div>
                  <div className="text-[#64748B]">{c.description}</div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await db.categories.delete(c.id);
                    emitDbChange('products');
                  }}
                  className="text-[#DC2626] hover:underline"
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Product"
        message={`Delete ${deleteTarget?.name}? This removes it from POS and Online Menu.`}
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (deleteTarget) {
            await db.products.delete(deleteTarget.id);
            emitDbChange('products');
            toast.success('Product deleted.');
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
