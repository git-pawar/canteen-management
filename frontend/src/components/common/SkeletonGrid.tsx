import React from 'react';

export default function SkeletonGrid({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-4" aria-hidden="true" aria-label="Loading menu items">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="card space-y-3">
          <div className="skeleton aspect-square rounded-xl" />
          <div className="skeleton h-4 w-3/4 rounded" />
          <div className="skeleton h-4 w-1/2 rounded" />
          <div className="flex justify-between items-center">
            <div className="skeleton h-6 w-16 rounded" />
            <div className="skeleton w-12 h-12 rounded-xl" />
          </div>
        </div>
      ))}
    </div>
  );
}
