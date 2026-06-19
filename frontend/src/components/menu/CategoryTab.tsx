import React from 'react';
import clsx from 'clsx';

interface Props {
  label:    string;
  isActive: boolean;
  onClick:  () => void;
}

export default function CategoryTab({ label, isActive, onClick }: Props) {
  return (
    <button
      onClick={onClick}
      className={clsx(
        'flex-shrink-0 px-5 py-2 rounded-full text-base font-medium transition-colors min-h-[48px] whitespace-nowrap',
        isActive
          ? 'bg-brand-500 text-white shadow-sm'
          : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600',
      )}
      aria-pressed={isActive}
    >
      {label}
    </button>
  );
}
