import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { ToastProvider } from './context/ToastContext'
import { LanguageProvider } from './context/LanguageContext'
import { ProtectedRoute } from './components/auth/ProtectedRoute'
import { AppLayout } from './components/layout/AppLayout'
import { LoginPage } from './pages/LoginPage'
import { SetPasswordPage } from './pages/SetPasswordPage'
import { DashboardPage } from './pages/DashboardPage'
import { ProductsPage } from './pages/ProductsPage'
import { AddProductPage } from './pages/AddProductPage'
import { ProductDetailPage } from './pages/ProductDetailPage'
import { InventoryPage } from './pages/InventoryPage'
import { OrdersPage } from './pages/OrdersPage'
import { CreateOrderPage } from './pages/CreateOrderPage'
import { OrderDetailPage } from './pages/OrderDetailPage'
import { CustomersPage } from './pages/CustomersPage'
import { CustomerDetailPage } from './pages/CustomerDetailPage'
import { ReportsPage } from './pages/ReportsPage'
import { SettingsPage } from './pages/SettingsPage'

export default function App() {
  return (
    <LanguageProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/set-password" element={<SetPasswordPage />} />

              <Route
                element={
                  <ProtectedRoute>
                    <AppLayout />
                  </ProtectedRoute>
                }
              >
                <Route path="/" element={<Navigate to="/dashboard" replace />} />
                <Route path="/dashboard" element={<DashboardPage />} />

                <Route path="/products" element={<ProductsPage />} />
                <Route
                  path="/products/add"
                  element={
                    <ProtectedRoute permission="manage_products">
                      <AddProductPage />
                    </ProtectedRoute>
                  }
                />
                <Route path="/products/:id" element={<ProductDetailPage />} />

                <Route path="/inventory" element={<InventoryPage />} />

                <Route path="/orders" element={<OrdersPage />} />
                <Route
                  path="/orders/create"
                  element={
                    <ProtectedRoute permission="manage_orders">
                      <CreateOrderPage />
                    </ProtectedRoute>
                  }
                />
                <Route path="/orders/:id" element={<OrderDetailPage />} />

                <Route path="/customers" element={<CustomersPage />} />
                <Route path="/customers/:id" element={<CustomerDetailPage />} />

                <Route
                  path="/reports"
                  element={
                    <ProtectedRoute permission="view_reports">
                      <ReportsPage />
                    </ProtectedRoute>
                  }
                />
                <Route path="/settings" element={<SettingsPage />} />
              </Route>

              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </LanguageProvider>
  )
}
