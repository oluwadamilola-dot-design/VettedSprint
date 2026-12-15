import { useState } from 'react';
import { Link } from 'react-router-dom';
import logoImg from '../assets/logo.png';

interface BrandLogoProps {
  to?: string;
  className?: string;
}

export function BrandLogo({ to = '/', className = 'h-8 w-auto' }: BrandLogoProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <Link to={to} className="inline-flex shrink-0 items-center gap-2">
      {!imgError ? (
        <img
          src={logoImg}
          alt="VettedSprint"
          decoding="sync"
          onError={() => setImgError(true)}
          className={`shrink-0 object-contain ${className}`}
        />
      ) : (
        <>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0B7B71] text-white">
            <svg
              viewBox="0 0 24 24"
              fill="currentColor"
              className="h-4 w-4"
              aria-hidden="true"
            >
              <path d="M13 2 4.5 13.5H11L10 22l9.5-11.5H13L13 2Z" />
            </svg>
          </span>
          <span className="text-base font-bold tracking-tight text-[#0F172A]">
            VettedSprint
          </span>
        </>
      )}
    </Link>
  );
}
