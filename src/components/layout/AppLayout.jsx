import { useState } from 'react'
import { NavLink, Outlet, Link, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  Boxes,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Plus,
  Settings,
  ShoppingBag,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/LanguageContext'
import { BrandLogo } from '../ui/BrandLogo'

const NAV_ITEMS = [
  { to: '/dashboard', labelKey: 'nav.dashboard', icon: LayoutDashboard },
  { to: '/products', labelKey: 'nav.products', icon: Package },
  { to: '/inventory', labelKey: 'nav.inventory', icon: Boxes },
  { to: '/orders', labelKey: 'nav.orders', icon: ShoppingBag },
  { to: '/customers', labelKey: 'nav.customers', icon: Users },
  { to: '/reports', labelKey: 'nav.reports', icon: BarChart3, permission: 'view_reports' },
  { to: '/settings', labelKey: 'nav.settings', icon: Settings },
]

export function AppLayout() {
  const { profile, settings, isAdmin, hasPermission, signOut } = useAuth()
  const { language, setLanguage, t } = useLanguage()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const navigate = useNavigate()

  const handleLogout = async () => {
    await signOut()
    navigate('/login')
  }

  const visibleNavItems = NAV_ITEMS.filter(
    (item) => !item.permission || hasPermission(item.permission)
  )

  const SidebarContent = ({ onNavigate }) => (
    <div className="flex h-full flex-col bg-[#111111] border-e border-neutral-800/80">
      {/* Brand Header */}
      <div className="flex h-16 items-center gap-3 border-b border-neutral-800/80 px-4">
        <BrandLogo size="sm" />
        <div className="min-w-0">
          <p className="truncate text-sm font-bold tracking-tight text-white">
            {settings?.brand_name || t('brand.name')}
          </p>
          <p className="text-[11px] font-medium text-[#FFD600]">{t('brand.subtitle')}</p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {visibleNavItems.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={onNavigate}
              className={({ isActive }) =>
                `group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-150 ${isActive
                  ? 'bg-[#FFD600]/12 text-[#FFD600] border border-[#FFD600]/25'
                  : 'text-neutral-400 border border-transparent hover:bg-[#1C1C1C] hover:text-white'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={`h-4.5 w-4.5 shrink-0 transition-colors ${isActive ? 'text-[#FFD600]' : 'text-neutral-500 group-hover:text-neutral-200'
                      }`}
                  />
                  <span>{t(item.labelKey)}</span>
                </>
              )}
            </NavLink>
          )
        })}
      </nav>

      {/* User Footer */}
      <div className="border-t border-neutral-800/80 p-3">
        <div className="rounded-xl bg-[#1C1C1C] p-3 border border-neutral-800">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">
                {profile?.full_name || t('nav.team')}
              </p>
              <p className="truncate text-xs text-neutral-400" dir="ltr">
                {profile?.email}
              </p>
            </div>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${isAdmin
                ? 'bg-[#FFD600]/15 text-[#FFD600] border border-[#FFD600]/30'
                : 'bg-neutral-800 text-neutral-300 border border-neutral-700'
                }`}
            >
              {profile?.role ? t(`common.${profile.role}`) : t('common.moderator')}
            </span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-neutral-700/80 bg-[#111111] px-3 py-1.5 text-xs font-medium text-neutral-300 transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400"
          >
            <LogOut className="h-3.5 w-3.5 rtl:rotate-180" />
            {t('nav.signOut')}
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-[#111111] text-white">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block no-print">
        <div className="fixed inset-y-0 start-0 w-64">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="relative z-10 w-68 max-w-[85vw]">
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="absolute end-3 top-4 rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-800 hover:text-white"
              aria-label={t('nav.closeNav')}
            >
              <X className="h-5 w-5" />
            </button>
            <SidebarContent onNavigate={() => setSidebarOpen(false)} />
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-neutral-800/80 bg-[#111111]/95 px-4 backdrop-blur-md sm:px-6 no-print">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-xl border border-neutral-800 bg-[#1C1C1C] p-2 text-neutral-300 hover:text-white lg:hidden"
              aria-label={t('nav.openNav')}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:block">
              <p className="text-xs font-medium text-neutral-400">
                {t('nav.welcomeBack')}{' '}
                <span className="text-white">{profile?.full_name || t('nav.team')}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setLanguage(language === 'ar' ? 'en' : 'ar')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-700 bg-[#1C1C1C] px-3 py-2 text-xs font-semibold text-neutral-200 transition-colors hover:border-[#FFD600]/60 hover:text-[#FFD600]"
              title={language === 'ar' ? 'Switch to English' : 'التبديل إلى العربية'}
            >
              <Globe className="h-3.5 w-3.5 text-[#FFD600]" />
              <span>{language === 'ar' ? 'EN' : 'العربية'}</span>
            </button>
            {hasPermission('manage_products') && (
              <Link
                to="/products/add"
                className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-700 bg-[#1C1C1C] px-3 py-2 text-xs font-semibold text-white transition-colors hover:border-[#FFD600]/50 hover:text-[#FFD600]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t('nav.addProduct')}</span>
                <span className="sm:hidden">{t('nav.productShort')}</span>
              </Link>
            )}
            {hasPermission('manage_orders') && (
              <Link
                to="/orders/create"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFD600] px-3.5 py-2 text-xs font-bold text-[#111111] transition-colors hover:bg-[#e6c000]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t('nav.createOrder')}</span>
              </Link>
            )}
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl animate-fade-in">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
