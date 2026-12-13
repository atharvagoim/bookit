import { Link } from 'react-router';

/** The supplied Bookit artwork, scaled down for the web and trimmed of its empty border. */
export function LogoImage({ alt, className }: { alt: string; className: string }) {
  return (
    <img
      src="/bookit-logo.webp"
      alt={alt}
      width={600}
      height={180}
      className={`w-auto ${className}`}
    />
  );
}

export function Logo() {
  return (
    <Link to="/" aria-label="Bookit home" className="flex items-center">
      <LogoImage alt="" className="h-9" />
    </Link>
  );
}
