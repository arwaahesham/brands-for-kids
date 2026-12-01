import { Navigate, useLocation } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { LoadingSpinner } from '../ui/LoadingSpinner'

export function ProtectedRoute({ children, permission, adminOnly = false }) {
  const { user, profile, loading, isAdmin, isActive, hasPermission, signOut } = useAuth()
  const location = useLocation()

  if (loading) {
    return <LoadingSpinner fullScreen label="Verifying your session..." />
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  if (profile && !isActive) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#111111] p-6">
        <div className="max-w-md rounded-2xl border border-red-500/30 bg-[#1C1C1C] p-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-red-500/15 text-red-400">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-white">Account Deactivated</h1>
          <p className="mt-2 text-sm text-neutral-400">
            Your staff account has been deactivated by an administrator. Please contact your store admin to restore access.
          </p>
          <button
            type="button"
            onClick={signOut}
            className="mt-6 rounded-xl bg-[#FFD600] px-5 py-2.5 text-sm font-semibold text-[#111111] transition-colors hover:bg-[#e6c000]"
          >
            Sign Out
          </button>
        </div>
      </div>
    )
  }

  if (adminOnly && !isAdmin) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-8 text-center">
          <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-orange-400" />
          <h2 className="text-lg font-semibold text-white">Admin Access Required</h2>
          <p className="mt-1.5 text-sm text-neutral-400">
            Only administrators can access this section.
          </p>
        </div>
      </div>
    )
  }

  if (permission && !hasPermission(permission)) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-8 text-center">
          <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-orange-400" />
          <h2 className="text-lg font-semibold text-white">Restricted Feature</h2>
          <p className="mt-1.5 text-sm text-neutral-400">
            You do not have permission to view or manage this area. Ask an administrator to update your moderator permissions in Settings.
          </p>
        </div>
      </div>
    )
  }

  return children
}

