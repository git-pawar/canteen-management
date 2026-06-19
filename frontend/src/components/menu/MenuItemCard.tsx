import React from 'react';
import { PlusIcon } from '@heroicons/react/24/solid';
import clsx from 'clsx';
import type { MenuItem } from '../../store/slices/menuSlice';

const DIETARY_LABEL: Record<string, string> = {
  veg:          'Veg',
  non_veg:      'Non-Veg',
  vegan:        'Vegan',
  contains_egg: 'Contains Egg',
};

const DIETARY_CLASS: Record<string, string> = {
  veg:          'badge-veg',
  non_veg:      'badge-non-veg',
  vegan:        'badge-vegan',
  contains_egg: 'badge-egg',
};

interface Props {
  item: MenuItem;
  onAdd: () => void;
}

export default function MenuItemCard({ item, onAdd }: Props) {
  const isAvailable = item.status === 'available';

  return (
    <article
      className={clsx(
        'card flex flex-col gap-3 relative overflow-hidden',
        !isAvailable && 'opacity-50 pointer-events-none',
      )}
      aria-label={`${item.name}, ₹${item.currentPrice}${!isAvailable ? ', out of stock' : ''}`}
    >
      {/* Image */}
      <div className="aspect-square rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-700">
        {item.imageUrl ? (
          <img
            src={item.imageUrl}
            alt={item.name}
            className="w-full h-full object-cover"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-4xl" aria-hidden="true">
            🍽️
          </div>
        )}
      </div>

      {/* Out of stock overlay */}
      {item.status === 'out_of_stock' && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-900/40 rounded-2xl">
          <span className="bg-gray-800 text-white px-3 py-1 rounded-lg text-base font-semibold">
            Out of Stock
          </span>
        </div>
      )}

      {/* Details */}
      <div className="flex flex-col gap-1 flex-1">
        {/* Dietary badge */}
        <span className={clsx('text-xs px-2 py-0.5 rounded-full font-medium self-start', DIETARY_CLASS[item.dietaryType])}>
          {DIETARY_LABEL[item.dietaryType]}
        </span>

        <h3 className="font-semibold text-base text-gray-900 dark:text-white leading-tight line-clamp-2">
          {item.name}
        </h3>

        {item.allergens?.length > 0 && (
          <p className="text-xs text-orange-600 dark:text-orange-400">
            Contains: {item.allergens.join(', ')}
          </p>
        )}

        {/* Price + Add button */}
        <div className="flex items-center justify-between mt-auto pt-2">
          <span className="text-xl font-bold text-gray-900 dark:text-white">
            ₹{Number(item.currentPrice).toFixed(2)}
          </span>
          <button
            onClick={onAdd}
            disabled={!isAvailable}
            className="w-12 h-12 bg-brand-500 hover:bg-brand-600 active:bg-brand-700 rounded-xl flex items-center justify-center text-white shadow-sm transition-colors"
            aria-label={`Add ${item.name} to cart`}
          >
            <PlusIcon className="w-6 h-6" aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}
