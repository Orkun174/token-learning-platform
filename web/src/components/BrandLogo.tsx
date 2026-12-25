interface BrandLogoProps {
  compact?: boolean
}

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <div className="paresedu-logo" aria-label="paresedu — Teach. Earn. Learn.">
      <img
        className="paresedu-mark"
        src="/paresedu-logo.jpg?v=2"
        alt="paresedu logo"
        width={42}
        height={42}
      />
      <div className="paresedu-wordmark-wrap">
        <h1 className="paresedu-wordmark">
          <span className="brand-navy">pares</span>
          <span className="brand-orange">edu</span>
        </h1>
        {!compact ? <span className="paresedu-tagline">Teach. Earn. Learn.</span> : null}
      </div>
    </div>
  )
}
