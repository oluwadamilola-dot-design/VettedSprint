import { useState } from 'react';
import { Link } from 'react-router-dom';
import logoImg from '../assets/logo.png';

interface BrandLogoProps {
  to?: string;
  className?: string;
}

export function BrandLogo({
  to = '/',
  className = 'h-10 w-auto max-w-[290px] sm:h-11 sm:max-w-[360px]',
}: BrandLogoProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <Link
      to={to}
      className="inline-flex min-w-0 max-w-full shrink items-center gap-2.5 overflow-hidden"
    >
      {!imgError ? (
        <img
          src={logoImg}
          alt="VettedSprint"
          decoding="sync"
          onError={() => setImgError(true)}
          className={`min-w-0 shrink object-contain object-left ${className}`}
        />
      ) : (
        <>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0B7B71] text-white">
            <svg
              viewBox="0 0 24 24"
              fill="currentColor"
              className="h-5 w-5"
              aria-hidden="true"
            >
              <path d="M13 2 4.5 13.5H11L10 22l9.5-11.5H13L13 2Z" />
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