import { Link } from 'react-router';

/** The supplied Bookit artwork, unaltered apart from being scaled down for the web. */
export function LogoImage({ alt, className }: { alt: string; className: string }) {
  return (
    <img
      src="/bookit-logo.png"
      alt={alt}
      width={800}
      height={267}
      className={`w-auto ${className}`}
    />
  );
}

export function Logo() {
  return (
    <Link to="/" aria-label="Bookit home" className="flex items-center">
      <LogoImage alt="" className="h-12" />
    </Link>
  );
}
