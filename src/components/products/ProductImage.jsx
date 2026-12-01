import { useEffect, useState } from 'react'
import { Package } from 'lucide-react'
import { resolveProductImageUrl } from '../../services/productsService'

export function ProductImage({
  src,
  alt = 'Product',
  className = 'h-full w-full object-cover',
  iconClassName = 'h-5 w-5',
}) {
  const resolvedSrc = resolveProductImageUrl(src)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setFailed(false)
  }, [resolvedSrc])

  if (!resolvedSrc || failed) {
    return (
      <div className="flex h-full w-full items-center justify-center text-neutral-600">
        <Package className={iconClassName} />
      </div>
    )
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      className={className}
      onError={() => setFailed(true)}
    />
  )
}
