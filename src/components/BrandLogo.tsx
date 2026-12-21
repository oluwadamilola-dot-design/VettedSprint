import { useState } from 'react';
import { Link } from 'react-router-dom';
import logoImg from '../assets/logo.png';

interface BrandLogoProps {
  to?: string;
  className?: string;
  linkClassName?: string;
  compact?: boolean;
}

export function BrandLogo({
  to = '/',
  className = 'h-11 w-auto max-w-[260px] sm:h-12 sm:max-w-[360px]',
  linkClassName = '',
  compact = false,
}: BrandLogoProps) {
  const [imgError, setImgError] = useState(false);
  const showFallback = compact || imgError;

  return (
    <Link
      to={to}
      className={`inline-flex shrink-0 items-center gap-2.5 ${linkClassName}`}
    >
      {!showFallback ? (
        <img
          src={logoImg}
          alt="VettedSprint"
          decoding="sync"
          onError={() => setImgError(true)}
          className={`block shrink-0 object-contain object-left ${className}`}
        />
      ) : (
        <>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0B7B71]">
            <svg
              viewBox="0 0 24 24"
              width="24"
              height="24"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-6 w-6"
              aria-hidden="true"
            >
              <path d="M13.2 3.2 5.4 13.1h5.8l-.8 7.7 8.2-9.9h-5.8l.4-7.7Z" />
              <path
                d="M11.8 11.4v3.4"
                stroke="#0B7B71"
                strokeWidth="1.4"
              />
            </svg>
          </span>
          <span className="truncate text-xl font-bold tracking-tight text-[#0F172A]">
            VettedSprint
          </span>
        </>
      )}
    </Link>
  );
}

export default BrandLogo;