import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { fetchMenu, setActiveCategory, setSearchQuery, type MenuItem } from '../../store/slices/menuSlice';
import { addItem, selectCartCount } from '../../store/slices/cartSlice';
import { touchSession } from '../../store/slices/sessionSlice';
import MenuItemCard from '../../components/menu/MenuItemCard';
import CategoryTab from '../../components/menu/CategoryTab';
import CartDrawer from '../../components/cart/CartDrawer';
import SkeletonGrid from '../../components/common/SkeletonGrid';
import { MagnifyingGlassIcon, ShoppingCartIcon } from '@heroicons/react/24/outline';

export default function MenuScreen() {
  const dispatch  = useAppDispatch();
  const navigate  = useNavigate();
  const [showCart, setShowCart] = useState(false);

  const { categories, activeCategoryId, searchQuery, loading } = useAppSelector((s) => s.menu);
  const { items: cartItems } = useAppSelector((s) => s.cart);
  const session = useAppSelector((s) => s.session);
  const cartCount = selectCartCount(cartItems);

  useEffect(() => {
    dispatch(fetchMenu());
  }, [dispatch]);

  // Touch activity tracking for auto-logout
  const handleTouch = () => dispatch(touchSession());

  const activeCategory = categories.find((c) => c.id === activeCategoryId);

  const filteredItems = (activeCategory?.items ?? []).filter((item) => {
    if (item.status === 'discontinued') return false;
    if (!searchQuery) return true;
    return item.name.toLowerCase().includes(searchQuery.toLowerCase());
  });

  function handleAddToCart(item: MenuItem) {
    dispatch(addItem({
      itemId:      item.id,
      itemName:    item.name,
      unit:        item.unit ?? '1 Portion',
      unitPrice:   Number(item.currentPrice),
      quantity:    1,
      imageUrl:    item.imageUrl,
      dietaryType: item.dietaryType,
    }));
    dispatch(touchSession());
  }

  return (
    <div className="kiosk-root flex flex-col h-screen bg-gray-50 dark:bg-gray-900" onPointerDown={handleTouch}>

      {/* Header */}
      <header className="bg-white dark:bg-gray-800 shadow-sm px-4 pt-safe-top">
        <div className="flex items-center justify-between py-3">
          <div>
            <p className="text-sm text-gray-500 dark:text-gray-400">Welcome back,</p>
            <p className="text-xl font-bold text-gray-900 dark:text-white truncate max-w-[200px]">
              {session.employeeName ?? 'Guest'}
            </p>
          </div>
          {session.walletBalance > 0 && (
            <div className="text-right">
              <p className="text-sm text-gray-500">Wallet</p>
              <p className="text-xl font-bold text-brand-600">₹{session.walletBalance.toFixed(2)}</p>
            </div>
          )}
          {/* Cart FAB */}
          <button
            onClick={() => setShowCart(true)}
            className="relative ml-4 w-14 h-14 bg-brand-500 rounded-full flex items-center justify-center shadow-lg text-white"
            aria-label={`View cart with ${cartCount} items`}
          >
            <ShoppingCartIcon className="w-7 h-7" />
            {cartCount > 0 && (
              <span className="absolute -top-1 -right-1 bg-red-500 text-white text-sm w-6 h-6 rounded-full flex items-center justify-center font-bold">
                {cartCount}
              </span>
            )}
          </button>
        </div>

        {/* Search */}
        <div className="relative pb-3">
          <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" aria-hidden="true" />
          <input
            type="search"
            placeholder="Search menu..."
            value={searchQuery}
            onChange={(e) => dispatch(setSearchQuery(e.target.value))}
            className="w-full pl-10 pr-4 py-3 rounded-xl bg-gray-100 dark:bg-gray-700 text-base border-none outline-none focus:ring-2 focus:ring-brand-500"
            aria-label="Search menu items"
          />
        </div>

        {/* Category tabs */}
        <nav className="flex gap-2 overflow-x-auto pb-3 scrollbar-hide" aria-label="Menu categories">
          {categories.map((cat) => (
            <CategoryTab
              key={cat.id}
              label={cat.name}
              isActive={cat.id === activeCategoryId}
              onClick={() => { dispatch(setActiveCategory(cat.id)); dispatch(touchSession()); }}
            />
          ))}
        </nav>
      </header>

      {/* Items grid */}
      <main className="flex-1 overflow-y-auto p-4" aria-live="polite" aria-label="Menu items">
        {loading ? (
          <SkeletonGrid count={6} />
        ) : filteredItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-gray-400">
            <p className="text-2xl">No items found</p>
            <p className="text-lg mt-2">Try a different category or search</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4">
            <AnimatePresence>
              {filteredItems.map((item) => (
                <motion.div
                  key={item.id}
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                >
                  <MenuItemCard item={item} onAdd={() => handleAddToCart(item)} />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </main>

      {/* Cart Drawer */}
      <CartDrawer
        open={showCart}
        onClose={() => setShowCart(false)}
        onCheckout={() => { setShowCart(false); navigate('/checkout'); }}
      />
    </div>
  );
}
