import React from 'react';
import { Dialog, Transition } from '@headlessui/react';
import { XMarkIcon, TrashIcon } from '@heroicons/react/24/outline';
import { MinusIcon, PlusIcon } from '@heroicons/react/24/solid';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { updateQty, removeItem, selectCartSubtotal, selectCartCount } from '../../store/slices/cartSlice';

interface Props {
  open:       boolean;
  onClose:    () => void;
  onCheckout: () => void;
}

export default function CartDrawer({ open, onClose, onCheckout }: Props) {
  const dispatch = useAppDispatch();
  const { items } = useAppSelector((s) => s.cart);
  const subtotal = selectCartSubtotal(items);
  const count    = selectCartCount(items);

  return (
    <Transition appear show={open} as={React.Fragment}>
      <Dialog as="div" className="relative z-50" onClose={onClose}>
        {/* Backdrop */}
        <Transition.Child
          as={React.Fragment}
          enter="ease-out duration-200" enterFrom="opacity-0" enterTo="opacity-100"
          leave="ease-in duration-150"  leaveFrom="opacity-100" leaveTo="opacity-0"
        >
          <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" aria-hidden="true" />
        </Transition.Child>

        {/* Drawer */}
        <Transition.Child
          as={React.Fragment}
          enter="transition ease-out duration-300" enterFrom="translate-y-full" enterTo="translate-y-0"
          leave="transition ease-in duration-200"  leaveFrom="translate-y-0"    leaveTo="translate-y-full"
        >
          <div className="fixed inset-x-0 bottom-0 z-50 max-w-[1080px] mx-auto">
            <Dialog.Panel className="bg-white dark:bg-gray-800 rounded-t-3xl shadow-2xl max-h-[80vh] flex flex-col">

              {/* Handle */}
              <div className="flex justify-center pt-3 pb-1">
                <div className="w-12 h-1.5 bg-gray-300 dark:bg-gray-600 rounded-full" />
              </div>

              {/* Header */}
              <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100 dark:border-gray-700">
                <Dialog.Title className="text-2xl font-bold text-gray-900 dark:text-white">
                  Your Cart ({count} {count === 1 ? 'item' : 'items'})
                </Dialog.Title>
                <button onClick={onClose} className="p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-700 min-h-[48px] min-w-[48px]" aria-label="Close cart">
                  <XMarkIcon className="w-6 h-6 text-gray-500" aria-hidden="true" />
                </button>
              </div>

              {/* Items */}
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                {items.length === 0 ? (
                  <p className="text-center text-gray-500 text-xl py-12">Your cart is empty</p>
                ) : (
                  items.map((item) => (
                    <div key={item.itemId} className="flex items-center gap-4">
                      <div className="flex-1">
                        <p className="font-semibold text-lg text-gray-900 dark:text-white">{item.itemName}</p>
                        <p className="text-gray-400 text-sm">{item.unit} · ₹{Number(item.unitPrice).toFixed(2)} each</p>
                      </div>
                      {/* Qty controls */}
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => dispatch(updateQty({ itemId: item.itemId, quantity: item.quantity - 1 }))}
                          className="w-10 h-10 bg-gray-100 dark:bg-gray-700 rounded-lg flex items-center justify-center"
                          aria-label={`Decrease ${item.itemName} quantity`}
                        >
                          <MinusIcon className="w-5 h-5" aria-hidden="true" />
                        </button>
                        <span className="w-8 text-center font-bold text-xl" aria-label={`Quantity: ${item.quantity}`}>{item.quantity}</span>
                        <button
                          onClick={() => dispatch(updateQty({ itemId: item.itemId, quantity: item.quantity + 1 }))}
                          className="w-10 h-10 bg-brand-500 rounded-lg flex items-center justify-center text-white"
                          aria-label={`Increase ${item.itemName} quantity`}
                        >
                          <PlusIcon className="w-5 h-5" aria-hidden="true" />
                        </button>
                      </div>
                      <p className="w-20 text-right font-bold text-xl text-gray-900 dark:text-white">
                        ₹{(item.unitPrice * item.quantity).toFixed(2)}
                      </p>
                      <button
                        onClick={() => dispatch(removeItem(item.itemId))}
                        className="p-2 text-red-400 hover:text-red-600"
                        aria-label={`Remove ${item.itemName} from cart`}
                      >
                        <TrashIcon className="w-5 h-5" aria-hidden="true" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              {/* Footer */}
              {items.length > 0 && (
                <div className="px-5 py-4 border-t border-gray-100 dark:border-gray-700 space-y-3">
                  <div className="flex justify-between text-xl font-bold text-gray-900 dark:text-white">
                    <span>Subtotal</span>
                    <span>₹{subtotal.toFixed(2)}</span>
                  </div>
                  <button onClick={onCheckout} className="btn-primary w-full" aria-label="Proceed to checkout">
                    Proceed to Checkout
                  </button>
                </div>
              )}
            </Dialog.Panel>
          </div>
        </Transition.Child>
      </Dialog>
    </Transition>
  );
}
