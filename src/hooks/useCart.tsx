"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useState,
  useSyncExternalStore,
} from "react";

export interface CartItem {
  type: "book" | "combo";
  id: string;
  slug: string;
  title: string;
  author_name?: string;
  image_url: string | null;
  mrp: number;
  price: number;
  weight_grams: number;
  max_stock: number;
  quantity: number;
}

interface CartContextValue {
  items: CartItem[];
  totalCount: number;
  subtotal: number;
  totalWeightGrams: number;
  hydrated: boolean;
  drawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  addItem: (
    item: Omit<CartItem, "quantity">,
    qty?: number,
    openDrawerOnAdd?: boolean
  ) => void;
  updateQuantity: (type: "book" | "combo", id: string, quantity: number) => void;
  reconcileItems: (
    updates: Array<{
      type: "book" | "combo";
      id: string;
      available: boolean;
      price?: number;
      mrp?: number;
      weight_grams?: number;
      max_stock: number;
      title?: string;
      image_url?: string | null;
    }>
  ) => void;
  removeItem: (type: "book" | "combo", id: string) => void;
  clearCart: () => void;
}

const STORAGE_KEY = "trimitra_cart_v1";
const CART_EVENT = "trimitra-cart-change";
const EMPTY_ITEMS: CartItem[] = [];

let cachedRaw: string | null = null;
let cachedItems: CartItem[] = EMPTY_ITEMS;

function readCartSnapshot(): CartItem[] {
  if (typeof window === "undefined") return EMPTY_ITEMS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedItems;
    cachedRaw = raw;
    if (!raw) {
      cachedItems = EMPTY_ITEMS;
      return cachedItems;
    }
    const parsed = JSON.parse(raw);
    cachedItems = Array.isArray(parsed) ? (parsed as CartItem[]) : EMPTY_ITEMS;
    return cachedItems;
  } catch {
    return EMPTY_ITEMS;
  }
}

function writeCart(nextItems: CartItem[]) {
  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(nextItems);
    cachedRaw = serialized;
    cachedItems = nextItems;
    window.localStorage.setItem(STORAGE_KEY, serialized);
    window.dispatchEvent(new Event(CART_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

function subscribeCart(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(CART_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CART_EVENT, callback);
  };
}

function subscribeHydrated(): () => void {
  return () => {};
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const items = useSyncExternalStore(
    subscribeCart,
    readCartSnapshot,
    () => EMPTY_ITEMS
  );
  const hydrated = useSyncExternalStore(
    subscribeHydrated,
    () => true,
    () => false
  );
  const [drawerOpen, setDrawerOpen] = useState(false);

  const openDrawer = () => setDrawerOpen(true);
  const closeDrawer = () => setDrawerOpen(false);

  const addItem = (
    item: Omit<CartItem, "quantity">,
    qty = 1,
    openDrawerOnAdd = true
  ) => {
    const current = readCartSnapshot();
    const idx = current.findIndex(
      (p) => p.type === item.type && p.id === item.id
    );
    const maxAllowed = Math.max(1, item.max_stock);

    if (idx >= 0) {
      const next = [...current];
      const existing = next[idx];
      next[idx] = {
        ...item,
        quantity: Math.min(maxAllowed, existing.quantity + qty),
      };
      writeCart(next);
      if (openDrawerOnAdd) setDrawerOpen(true);
      return;
    }

    writeCart([
      ...current,
      {
        ...item,
        quantity: Math.min(maxAllowed, Math.max(1, qty)),
      },
    ]);
    if (openDrawerOnAdd) setDrawerOpen(true);
  };

  const updateQuantity = (
    type: "book" | "combo",
    id: string,
    quantity: number
  ) => {
    if (quantity <= 0) {
      removeItem(type, id);
      return;
    }
    const current = readCartSnapshot();
    writeCart(
      current.map((item) =>
        item.type === type && item.id === id
          ? {
              ...item,
              quantity: Math.min(Math.max(1, item.max_stock), quantity),
            }
          : item
      )
    );
  };

  const removeItem = useCallback((type: "book" | "combo", id: string) => {
    const current = readCartSnapshot();
    writeCart(
      current.filter((item) => !(item.type === type && item.id === id))
    );
  }, []);

  const reconcileItems = useCallback(
    (
      updates: Array<{
        type: "book" | "combo";
        id: string;
        available: boolean;
        price?: number;
        mrp?: number;
        weight_grams?: number;
        max_stock: number;
        title?: string;
        image_url?: string | null;
      }>
    ) => {
      const updateMap = new Map(
        updates.map((u) => [`${u.type}:${u.id}`, u])
      );
      const current = readCartSnapshot();
      let changed = false;
      const next = current.map((item) => {
        const u = updateMap.get(`${item.type}:${item.id}`);
        if (!u) return item;
        const nextPrice = u.price !== undefined ? u.price : item.price;
        const nextMrp = u.mrp !== undefined ? u.mrp : item.mrp;
        const nextWeight =
          u.weight_grams !== undefined ? u.weight_grams : item.weight_grams;
        const nextMaxStock = u.available ? u.max_stock : 0;
        const nextTitle = u.title || item.title;
        const nextImg = u.image_url !== undefined ? u.image_url : item.image_url;
        if (
          nextPrice !== item.price ||
          nextMrp !== item.mrp ||
          nextWeight !== item.weight_grams ||
          nextMaxStock !== item.max_stock ||
          nextTitle !== item.title ||
          nextImg !== item.image_url
        ) {
          changed = true;
          return {
            ...item,
            price: nextPrice,
            mrp: nextMrp,
            weight_grams: nextWeight,
            max_stock: nextMaxStock,
            title: nextTitle,
            image_url: nextImg,
          };
        }
        return item;
      });
      if (changed) {
        writeCart(next);
      }
    },
    []
  );

  const clearCart = useCallback(() => writeCart([]), []);

  const totalCount = items.reduce((acc, item) => acc + item.quantity, 0);
  const subtotal = items.reduce(
    (acc, item) => acc + item.price * item.quantity,
    0
  );
  const totalWeightGrams = items.reduce(
    (acc, item) => acc + item.weight_grams * item.quantity,
    0
  );

  return (
    <CartContext.Provider
      value={{
        items,
        totalCount,
        subtotal,
        totalWeightGrams,
        hydrated,
        drawerOpen,
        openDrawer,
        closeDrawer,
        addItem,
        updateQuantity,
        reconcileItems,
        removeItem,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return ctx;
}
