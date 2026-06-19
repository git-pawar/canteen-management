import React from 'react';

export default function FullPageSpinner() {
  return (
    <div className="fixed inset-0 flex items-center justify-center bg-white dark:bg-gray-900 z-50" role="status" aria-label="Loading">
      <div className="w-16 h-16 border-4 border-brand-200 border-t-brand-500 rounded-full animate-spin" aria-hidden="true" />
    </div>
  );
}
