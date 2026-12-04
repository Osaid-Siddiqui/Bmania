import React, { createContext, useContext, useState } from 'react';
import type { Product } from '../types/domain';

export interface StoreCartItem {
  key: string;
  product: Product;
  quantity: number;
  selectedVariant?: string;
  variantDelta: number;
  selectedAddons: { name: string; price: number }[];
  notes: string;
}

interface CartContextValue {
  items: StoreCartItem[];
  addItem: (
    product: Product,
    variantName?: string,
    variantDelta?: number,
    addons?: { name: string; price: number }[],
    notes?: string
  ) => void;
  updateQty: (key: string, delta: number) => void;
  removeItem: (key: string) => void;
  clearCart: () => void;
  totalItems: number;
  subtotal: number;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<StoreCartItem[]>([]);

  const addItem = (
    product: Product,
    variantName = '',
    variantDelta = 0,
    addons: { name: string; price: number }[] = [],
    notes = ''
  ) => {
    const key = `${product.id}_${variantName}_${addons.map((a) => a.name).sort().join('|')}_${notes}`;
    setItems((prev) => {
      const existing = prev.find((i) => i.key === key);
      if (existing) {
        return prev.map((i) => (i.key === key ? { ...i, quantity: i.quantity + 1 } : i));
      }
      return [
        ...prev,
        { key, product, quantity: 1, selectedVariant: variantName, variantDelta, selectedAddons: addons, notes },
      ];
    });
  };

  const updateQty = (key: string, delta: number) => {
    setItems((prev) =>
      prev
        .map((i) => (i.key === key ? { ...i, quantity: i.quantity + delta } : i))
        .filter((i) => i.quantity > 0)
    );
  };

  const removeItem = (key: string) => {
    setItems((prev) => prev.filter((i) => i.key !== key));
  };

  const clearCart = () => setItems([]);

  const totalItems = items.reduce((s, i) => s + i.quantity, 0);
  const subtotal = items.reduce((s, i) => {
    const unit = i.product.sellingPrice + i.variantDelta + i.selectedAddons.reduce((a, b) => a + b.price, 0);
    return s + unit * i.quantity;
  }, 0);

  return (
    <CartContext.Provider value={{ items, addItem, updateQty, removeItem, clearCart, totalItems, subtotal }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
