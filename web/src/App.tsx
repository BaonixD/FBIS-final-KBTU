import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Toaster } from 'sonner'
import { Layout } from './components/Layout'
import { ShopLayout } from './components/ShopLayout'
import { canSee, useAuth } from './lib/auth'
import AssistantPage from './pages/Assistant'
import CustomerPage from './pages/Customer'
import CustomersPage from './pages/Customers'
import DashboardPage from './pages/Dashboard'
import ForecastPage from './pages/Forecast'
import ImportPage from './pages/Import'
import LoginPage from './pages/Login'
import OrderPage from './pages/Order'
import OrdersPage from './pages/Orders'
import ProductPage from './pages/Product'
import ProductsPage from './pages/Products'
import QueuePage from './pages/Queue'
import ReorderPage from './pages/Reorder'
import SqlPage from './pages/Sql'
import AccountPage from './pages/shop/Account'
import CartPage from './pages/shop/Cart'
import CatalogPage from './pages/shop/Catalog'
import MyOrdersPage from './pages/shop/MyOrders'
import ShopProductPage from './pages/shop/ShopProduct'
import SuppliersPage from './pages/Suppliers'

export default function App() {
  const loc = useLocation()
  const { user } = useAuth()
  if (user === undefined) return null // checking the session cookie
  if (user === null) return <LoginPage />
  if (user.role === 'customer')
    return (
      <ShopLayout>
        <Routes location={loc}>
          <Route path="/shop" element={<CatalogPage />} />
          <Route path="/shop/:sku" element={<ShopProductPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/my-orders" element={<MyOrdersPage />} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="*" element={<Navigate to="/shop" replace />} />
        </Routes>
      </ShopLayout>
    )
  // staff open the operational pages only; the manager sees everything
  if (!canSee(user.role, loc.pathname)) return <Navigate to="/queue" replace />
  return (
    <Layout>
      <Toaster position={window.innerWidth < 640 ? 'top-center' : 'top-right'} toastOptions={{ className: '!rounded-xl !border-zinc-200 !font-sans' }} />
      <Routes location={loc}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/import" element={<ImportPage />} />
        <Route path="/queue" element={<QueuePage />} />
        <Route path="/products" element={<ProductsPage />} />
        <Route path="/products/:sku" element={<ProductPage />} />
        <Route path="/orders" element={<OrdersPage />} />
        <Route path="/orders/:id" element={<OrderPage />} />
        <Route path="/suppliers" element={<SuppliersPage />} />
        <Route path="/suppliers/:id" element={<SuppliersPage />} />
        <Route path="/reorder" element={<ReorderPage />} />
        <Route path="/forecast" element={<ForecastPage />} />
        <Route path="/assistant" element={<AssistantPage />} />
        <Route path="/sql" element={<SqlPage />} />
        <Route path="/customers" element={<CustomersPage />} />
        <Route path="/customers/:id" element={<CustomerPage />} />
      </Routes>
    </Layout>
  )
}
