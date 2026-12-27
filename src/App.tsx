import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { AuthModal } from './components/AuthModal.tsx';
import { Navbar } from './components/Navbar.tsx';
import { apiFetch, getInMemoryToken } from './lib/api.ts';
import { auth } from './lib/firebase.ts';
import { DeveloperMcpPage } from './pages/DeveloperMcpPage.tsx';
import { GeniePage } from './pages/GeniePage.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { OrdersPage } from './pages/OrdersPage.tsx';
import { ProfilePage } from './pages/ProfilePage.tsx';
import { RestaurantDetailPage } from './pages/RestaurantDetailPage.tsx';
import { RestaurantsPage } from './pages/RestaurantsPage.tsx';
import type { AppRoute, CartState, OrderRecord, UserProfile } from './types.ts';

export default function App() {
  const [route, setRoute] = useState<AppRoute>('landing');
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string>('R001');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [cart, setCart] = useState<CartState | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);

  const loadCart = async () => {
    try {
      const c = await apiFetch<CartState>('/api/cart', {}, { requireAuth: true });
      setCart(c);
    } catch {
      // ignore if signed out
    }
  };

  // Restore Firebase Google session automatically if present
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser && !getInMemoryToken()) {
        try {
          const me = await apiFetch<{ user: UserProfile }>('/api/auth/me', {}, { requireAuth: true });
          setUser(me.user);
          await loadCart();
        } catch {
          // ignore
        }
      }
    });
    return () => unsub();
  }, []);

  const handleAuthenticated = async (authedUser: UserProfile) => {
    setUser(authedUser);
    await loadCart();
    if (pendingPrompt) {
      setRoute('genie');
    }
  };

  const handleOpenAuth = (mode: 'login' | 'register' = 'login') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  };

  const handleStartPrompt = (prompt: string) => {
    setPendingPrompt(prompt);
    if (!user) {
      handleOpenAuth('register');
      return;
    }
    setRoute('genie');
  };

  const handleOrderPlaced = (order: OrderRecord) => {
    setSelectedOrderId(order.id);
    setRoute('orders');
  };

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      <Navbar
        route={route}
        onNavigate={(next) => setRoute(next)}
        user={user}
        cartCount={cart?.itemCount ?? 0}
        onOpenAuth={handleOpenAuth}
      />

      <main className="flex-1">
        {route === 'landing' && (
          <LandingPage
            user={user}
            onNavigate={setRoute}
            onOpenAuth={handleOpenAuth}
            onStartPrompt={handleStartPrompt}
          />
        )}

        {route === 'genie' && (
          <GeniePage
            user={user}
            cart={cart}
            initialPrompt={pendingPrompt}
            onClearInitialPrompt={() => setPendingPrompt(null)}
            onCartUpdated={setCart}
            onOrderPlaced={handleOrderPlaced}
            onRequireAuth={() => handleOpenAuth('login')}
          />
        )}

        {route === 'restaurants' && (
          <RestaurantsPage
            user={user}
            onSelectRestaurant={(id) => {
              setSelectedRestaurantId(id);
              setRoute('restaurant-detail');
            }}
          />
        )}

        {route === 'restaurant-detail' && (
          <RestaurantDetailPage
            restaurantId={selectedRestaurantId}
            user={user}
            onBack={() => setRoute('restaurants')}
            onCartUpdated={setCart}
            onRequireAuth={() => handleOpenAuth('login')}
            onGoToCart={() => setRoute('genie')}
          />
        )}

        {route === 'orders' && (
          <OrdersPage
            user={user}
            initialOrderId={selectedOrderId}
            onRequireAuth={() => handleOpenAuth('login')}
          />
        )}

        {route === 'profile' && (
          <ProfilePage
            user={user}
            onUserUpdated={(updated) => {
              setUser(updated);
              loadCart();
            }}
            onLoggedOut={() => {
              setUser(null);
              setCart(null);
              setRoute('landing');
            }}
            onRequireAuth={() => handleOpenAuth('login')}
          />
        )}

        {route === 'developer' && (
          <DeveloperMcpPage
            user={user}
            onRequireAuth={() => handleOpenAuth('login')}
          />
        )}
      </main>

      <AuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />
    </div>
  );
}
