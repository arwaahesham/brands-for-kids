export function BrandLogo({ size = 'md', className = '' }) {
  const sizeClasses = {
    sm: 'h-10 w-10 rounded-xl p-1',
    md: 'h-12 w-12 rounded-2xl p-1',
    lg: 'h-20 w-20 rounded-3xl p-1.5',
    xl: 'h-24 w-24 rounded-3xl p-2',
  }

  return (
    <div
      className={`inline-flex shrink-0 items-center justify-center bg-white shadow-md ring-2 ring-[#FFD600]/60 ${
        sizeClasses[size] || sizeClasses.md
      } ${className}`}
    >
      <img
        src="/logo.png"
        alt="Brands for Kids"
        className="h-full w-full object-contain"
      />
    </div>
  )
}

