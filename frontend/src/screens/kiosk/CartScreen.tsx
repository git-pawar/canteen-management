import React from 'react';
import { useNavigate } from 'react-router-dom';
import CartDrawer from '../../components/cart/CartDrawer';

// Standalone cart screen (deep-link access)
export default function CartScreen() {
  const navigate = useNavigate();
  return (
    <CartDrawer
      open={true}
      onClose={() => navigate(-1)}
      onCheckout={() => navigate('/checkout')}
    />
  );
}
