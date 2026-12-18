import React, { useEffect, useState } from 'react';
import type { AssetCategory, MarketInstrument } from '../types/trading';

interface AssetLogoProps {
  symbol: string;
  instrument?: Partial<MarketInstrument> | null;
  logoUrl?: string;
  category?: AssetCategory;
  baseCurrency?: string;
  quoteCurrency?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP: Record<NonNullable<AssetLogoProps['size']>, number> = {
  xs: 18,
  sm: 22,
  md: 28,
  lg: 36,
};

const KNOWN_QUOTES = ['USDT', 'USDC', 'BUSD', 'USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD', 'NZD', 'BTC', 'ETH'];
const FX_CODES = new Set([
  'USD',
  'EUR',
  'GBP',
  'JPY',
  'CHF',
  'CAD',
  'AUD',
  'NZD',
  'CNH',
  'CNY',
  'SEK',
  'NOK',
  'SGD',
  'HKD',
  'ZAR',
  'MXN',
  'TRY',
]);

function inferBaseQuote(
  rawSymbol: string,
  explicitBase?: string,
  explicitQuote?: string,
  category?: AssetCategory
): { clean: string; base: string; quote: string } {
  const clean = String(rawSymbol || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

  if (explicitBase && explicitQuote) {
    return {
      clean,
      base: explicitBase.trim().toUpperCase(),
      quote: explicitQuote.trim().toUpperCase(),
    };
  }

  if (clean === 'TNZDUSD') return { clean: 'NZDUSD', base: 'NZD', quote: 'USD' };
  if (clean === 'DXY' || clean === 'USOIL' || clean === 'WTI' || clean === 'BRENT' || clean === 'UKOIL') {
    return { clean, base: clean, quote: 'USD' };
  }
  if (clean === 'US100' || clean === 'NAS100' || clean === 'US30' || clean === 'SPX' || clean === 'US500' || clean === 'GER40') {
    return { clean, base: clean, quote: 'USD' };
  }

  if (clean.length === 6 && FX_CODES.has(clean.slice(0, 3)) && FX_CODES.has(clean.slice(3, 6))) {
    return { clean, base: clean.slice(0, 3), quote: clean.slice(3, 6) };
  }

  if (clean === 'XAUUSD' || clean === 'XAGUSD') {
    return { clean, base: clean.slice(0, 3), quote: 'USD' };
  }

  for (const q of KNOWN_QUOTES) {
    if (clean.length > q.length && clean.endsWith(q)) {
      const b = clean.slice(0, clean.length - q.length);
      if (b.length >= 2) {
        return { clean, base: b, quote: q };
      }
    }
  }

  if (category === 'FOREX' && clean.length === 6) {
    return { clean, base: clean.slice(0, 3), quote: clean.slice(3, 6) };
  }

  return { clean, base: clean || 'AH', quote: '' };
}

function renderCurrencyFlag(code: string, keyPrefix: string) {
  switch (code) {
    case 'USD':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect width="24" height="24" fill="#FFFFFF" />
          <rect y="0" width="24" height="3.5" fill="#B22234" />
          <rect y="6.8" width="24" height="3.5" fill="#B22234" />
          <rect y="13.6" width="24" height="3.5" fill="#B22234" />
          <rect y="20.4" width="24" height="3.6" fill="#B22234" />
          <rect width="12" height="13.6" fill="#3C3B6E" />
          <circle cx="3.5" cy="3.5" r="0.9" fill="#FFFFFF" />
          <circle cx="8" cy="3.5" r="0.9" fill="#FFFFFF" />
          <circle cx="5.7" cy="6.8" r="0.9" fill="#FFFFFF" />
          <circle cx="3.5" cy="10" r="0.9" fill="#FFFFFF" />
          <circle cx="8" cy="10" r="0.9" fill="#FFFFFF" />
        </svg>
      );
    case 'EUR':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect width="24" height="24" fill="#003399" />
          <circle cx="12" cy="5.5" r="1.1" fill="#FFCC00" />
          <circle cx="16.6" cy="7.4" r="1.1" fill="#FFCC00" />
          <circle cx="18.5" cy="12" r="1.1" fill="#FFCC00" />
          <circle cx="16.6" cy="16.6" r="1.1" fill="#FFCC00" />
          <circle cx="12" cy="18.5" r="1.1" fill="#FFCC00" />
          <circle cx="7.4" cy="16.6" r="1.1" fill="#FFCC00" />
          <circle cx="5.5" cy="12" r="1.1" fill="#FFCC00" />
          <circle cx="7.4" cy="7.4" r="1.1" fill="#FFCC00" />
        </svg>
      );
    case 'GBP':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect width="24" height="24" fill="#012169" />
          <path d="M0 0 L24 24 M24 0 L0 24" stroke="#FFFFFF" strokeWidth="4.2" />
          <path d="M0 0 L24 24 M24 0 L0 24" stroke="#C8102E" strokeWidth="2.1" />
          <path d="M12 0 V24 M0 12 H24" stroke="#FFFFFF" strokeWidth="6" />
          <path d="M12 0 V24 M0 12 H24" stroke="#C8102E" strokeWidth="3.4" />
        </svg>
      );
    case 'JPY':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect width="24" height="24" fill="#FFFFFF" />
          <circle cx="12" cy="12" r="6" fill="#BC002D" />
        </svg>
      );
    case 'CHF':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect width="24" height="24" fill="#D52B1E" />
          <rect x="9.8" y="4.5" width="4.4" height="15" fill="#FFFFFF" />
          <rect x="4.5" y="9.8" width="15" height="4.4" fill="#FFFFFF" />
        </svg>
      );
    case 'CAD':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect width="24" height="24" fill="#FFFFFF" />
          <rect width="6" height="24" fill="#FF0000" />
          <rect x="18" width="6" height="24" fill="#FF0000" />
          <path
            d="M12 5 L13.4 9 L16.5 8 L14.8 11.5 L16.5 13 L13 13.5 L13 18 H11 V13.5 L7.5 13 L9.2 11.5 L7.5 8 L10.6 9 Z"
            fill="#FF0000"
          />
        </svg>
      );
    case 'AUD':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect width="24" height="24" fill="#00008B" />
          <rect width="12" height="12" fill="#012169" />
          <path d="M0 0 L12 12 M12 0 L0 12" stroke="#FFFFFF" strokeWidth="2.2" />
          <path d="M6 0 V12 M0 6 H12" stroke="#FFFFFF" strokeWidth="3.2" />
          <path d="M6 0 V12 M0 6 H12" stroke="#C8102E" strokeWidth="1.6" />
          <circle cx="6" cy="17.5" r="2.2" fill="#FFFFFF" />
          <circle cx="17.5" cy="7" r="1.4" fill="#FFFFFF" />
          <circle cx="19" cy="13" r="1.3" fill="#FFFFFF" />
          <circle cx="15" cy="17" r="1.2" fill="#FFFFFF" />
        </svg>
      );
    case 'NZD':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect width="24" height="24" fill="#00247D" />
          <rect width="12" height="12" fill="#012169" />
          <path d="M0 0 L12 12 M12 0 L0 12" stroke="#FFFFFF" strokeWidth="2.2" />
          <path d="M6 0 V12 M0 6 H12" stroke="#FFFFFF" strokeWidth="3.2" />
          <path d="M6 0 V12 M0 6 H12" stroke="#C8102E" strokeWidth="1.6" />
          <circle cx="17.5" cy="6.5" r="1.6" fill="#CC142B" stroke="#FFFFFF" strokeWidth="0.6" />
          <circle cx="20.2" cy="11.5" r="1.5" fill="#CC142B" stroke="#FFFFFF" strokeWidth="0.6" />
          <circle cx="15" cy="12" r="1.5" fill="#CC142B" stroke="#FFFFFF" strokeWidth="0.6" />
          <circle cx="17.5" cy="17.5" r="1.7" fill="#CC142B" stroke="#FFFFFF" strokeWidth="0.6" />
        </svg>
      );
    case 'CNH':
    case 'CNY':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect width="24" height="24" fill="#DE2910" />
          <circle cx="7" cy="7.5" r="3" fill="#FFDE00" />
          <circle cx="12.5" cy="5" r="1" fill="#FFDE00" />
          <circle cx="14" cy="8" r="1" fill="#FFDE00" />
          <circle cx="12.5" cy="11" r="1" fill="#FFDE00" />
        </svg>
      );
    case 'SEK':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect width="24" height="24" fill="#006AA7" />
          <rect x="7" width="4" height="24" fill="#FECC00" />
          <rect y="10" width="24" height="4" fill="#FECC00" />
        </svg>
      );
    case 'NOK':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect width="24" height="24" fill="#BA0C2F" />
          <rect x="6.5" width="5" height="24" fill="#FFFFFF" />
          <rect y="9.5" width="24" height="5" fill="#FFFFFF" />
          <rect x="7.5" width="3" height="24" fill="#00205B" />
          <rect y="10.5" width="24" height="3" fill="#00205B" />
        </svg>
      );
    case 'SGD':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect width="24" height="12" fill="#EF3340" />
          <rect y="12" width="24" height="12" fill="#FFFFFF" />
          <circle cx="8" cy="6" r="3.2" fill="#FFFFFF" />
          <circle cx="9.2" cy="6" r="2.7" fill="#EF3340" />
        </svg>
      );
    case 'HKD':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect width="24" height="24" fill="#DE2910" />
          <circle cx="12" cy="12" r="4.5" fill="#FFFFFF" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full" key={keyPrefix}>
          <rect width="24" height="24" fill="#1E293B" />
          <text
            x="12"
            y="15"
            textAnchor="middle"
            fill="#F5D76E"
            fontSize="8.5"
            fontWeight="700"
            fontFamily="monospace"
          >
            {code.slice(0, 3)}
          </text>
        </svg>
      );
  }
}

function renderCryptoOrCommoditySvg(base: string, clean: string): React.ReactNode | null {
  const key = base || clean;
  switch (key) {
    case 'BTC':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full">
          <circle cx="16" cy="16" r="16" fill="#F7931A" />
          <path
            d="M21.4 14.1c.3-2-1.2-3.1-3.3-3.8l.7-2.7-1.7-.4-.7 2.6c-.4-.1-.9-.2-1.4-.3l.7-2.7-1.7-.4-.7 2.7c-.4-.1-.7-.2-1.1-.3l-2.3-.6-.4 1.8s1.2.3 1.2.3c.7.2.8.6.8 1l-.8 3.2c.1 0 .1 0 .2.1h-.2l-1.1 4.5c-.1.2-.3.5-.8.4 0 0-1.2-.3-1.2-.3l-.8 1.9 2.2.5c.4.1.8.2 1.2.3l-.7 2.8 1.7.4.7-2.7c.5.1.9.2 1.4.3l-.7 2.7 1.7.4.7-2.8c2.9.5 5.1.3 6-2.3.7-2.1 0-3.3-1.5-4.1 1.1-.2 1.9-1 2.1-2.5zm-3.8 5.3c-.5 2.1-4 1-5.1.7l.9-3.7c1.1.3 4.8.8 4.2 3zm.5-5.3c-.5 1.9-3.4.9-4.3.7l.8-3.3c1 .2 4 .7 3.5 2.6z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case 'ETH':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full">
          <circle cx="16" cy="16" r="16" fill="#627EEA" />
          <polygon points="16,5 16,13.2 22.8,16.2" fill="#C1CCF7" />
          <polygon points="16,5 9.2,16.2 16,13.2" fill="#FFFFFF" />
          <polygon points="16,21.5 16,27 22.8,17.5" fill="#C1CCF7" />
          <polygon points="16,27 16,21.5 9.2,17.5" fill="#FFFFFF" />
          <polygon points="16,19.9 22.8,16.2 16,13.2" fill="#8EA3F0" />
          <polygon points="9.2,16.2 16,19.9 16,13.2" fill="#DCE3FA" />
        </svg>
      );
    case 'SOL':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full">
          <circle cx="16" cy="16" r="16" fill="#0B0F19" />
          <path d="M9.5 20.3c.2-.2.5-.3.8-.3h13.5c.4 0 .6.5.3.8l-2.4 2.4c-.2.2-.5.3-.8.3H7.4c-.4 0-.6-.5-.3-.8l2.4-2.4z" fill="#14F195" />
          <path d="M9.5 8.8c.2-.2.5-.3.8-.3h13.5c.4 0 .6.5.3.8l-2.4 2.4c-.2.2-.5.3-.8.3H7.4c-.4 0-.6-.5-.3-.8l2.4-2.4z" fill="#9945FF" />
          <path d="M21.7 14.5c-.2-.2-.5-.3-.8-.3H7.4c-.4 0-.6.5-.3.8l2.4 2.4c.2.2.5.3.8.3h13.5c.4 0 .6-.5.3-.8l-2.4-2.4z" fill="#00D1FF" />
        </svg>
      );
    case 'TON':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full">
          <circle cx="16" cy="16" r="16" fill="#0098EA" />
          <path
            d="M10.4 10h11.2c1.4 0 2.3 1.5 1.6 2.8L16.9 24a1 1 0 0 1-1.8 0L8.8 12.8C8.1 11.5 9 10 10.4 10Zm4.7 2.2h-3.9l3.9 7.1v-7.1Zm1.8 0v7.1l3.9-7.1h-3.9Z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case 'BNB':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full">
          <circle cx="16" cy="16" r="16" fill="#F3BA2F" />
          <path
            d="M16 7.5l3.2 3.2-5.4 5.4-3.2-3.2L16 7.5zm0 17l-3.2-3.2 5.4-5.4 3.2 3.2L16 24.5zm-8.5-8.5l2.6-2.6 2.6 2.6-2.6 2.6L7.5 16zm17 0l-2.6 2.6-2.6-2.6 2.6-2.6 2.6 2.6zM16 13.7l2.3 2.3-2.3 2.3-2.3-2.3L16 13.7z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case 'XRP':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full">
          <circle cx="16" cy="16" r="16" fill="#18202B" />
          <path
            d="M22.8 9h2.6l-5.7 5.6a5.2 5.2 0 0 1-7.4 0L6.6 9h2.6l4.4 4.3a3.4 3.4 0 0 0 4.8 0L22.8 9ZM9.2 23H6.6l5.7-5.6a5.2 5.2 0 0 1 7.4 0l5.7 5.6h-2.6l-4.4-4.3a3.4 3.4 0 0 0-4.8 0L9.2 23Z"
            fill="#38BDF8"
          />
        </svg>
      );
    case 'DOGE':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full">
          <circle cx="16" cy="16" r="16" fill="#C2A633" />
          <path
            d="M12.2 9.5h4.7c4.1 0 6.8 2.5 6.8 6.5s-2.7 6.5-6.8 6.5h-4.7V9.5Zm2.8 2.4v8.2h1.8c2.4 0 3.9-1.6 3.9-4.1s-1.5-4.1-3.9-4.1H15Zm-5 3.1h6.8v2H10v-2Z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case 'ADA':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full">
          <circle cx="16" cy="16" r="16" fill="#0033AD" />
          <circle cx="16" cy="16" r="2.2" fill="#FFFFFF" />
          <circle cx="16" cy="10.2" r="1.4" fill="#FFFFFF" />
          <circle cx="16" cy="21.8" r="1.4" fill="#FFFFFF" />
          <circle cx="11" cy="13.1" r="1.4" fill="#FFFFFF" />
          <circle cx="21" cy="13.1" r="1.4" fill="#FFFFFF" />
          <circle cx="11" cy="18.9" r="1.4" fill="#FFFFFF" />
          <circle cx="21" cy="18.9" r="1.4" fill="#FFFFFF" />
          <circle cx="16" cy="6.6" r="0.9" fill="#93C5FD" />
          <circle cx="16" cy="25.4" r="0.9" fill="#93C5FD" />
          <circle cx="7.8" cy="11.3" r="0.9" fill="#93C5FD" />
          <circle cx="24.2" cy="11.3" r="0.9" fill="#93C5FD" />
          <circle cx="7.8" cy="20.7" r="0.9" fill="#93C5FD" />
          <circle cx="24.2" cy="20.7" r="0.9" fill="#93C5FD" />
        </svg>
      );
    case 'TRX':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full">
          <circle cx="16" cy="16" r="16" fill="#EB0029" />
          <polygon points="8.5,9.5 23.5,12.2 14.5,24" fill="none" stroke="#FFFFFF" strokeWidth="1.9" strokeLinejoin="round" />
          <path d="M8.5 9.5 L16 14.6 L23.5 12.2 M16 14.6 L14.5 24" stroke="#FFFFFF" strokeWidth="1.6" />
        </svg>
      );
    case 'AVAX':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full">
          <circle cx="16" cy="16" r="16" fill="#E84142" />
          <path
            d="M16 7.8 L10.2 18.8 C9.7 19.7 10.3 20.8 11.3 20.8 H14 C14.6 20.8 15.1 20.5 15.4 19.9 L18.3 14.2 L16 7.8 Z M20.3 16.5 L18.3 20.2 C18 20.6 18.3 21.2 18.8 21.2 H22.4 C23 21.2 23.4 20.5 23.1 20 L21.3 16.5 C21.1 16.1 20.5 16.1 20.3 16.5 Z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case 'DOT':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full">
          <circle cx="16" cy="16" r="16" fill="#E6007A" />
          <ellipse cx="16" cy="8.2" rx="3.1" ry="1.9" fill="#FFFFFF" />
          <ellipse cx="16" cy="23.8" rx="3.1" ry="1.9" fill="#FFFFFF" />
          <ellipse cx="9.2" cy="12.1" rx="3.1" ry="1.9" transform="rotate(-60 9.2 12.1)" fill="#FFFFFF" />
          <ellipse cx="22.8" cy="19.9" rx="3.1" ry="1.9" transform="rotate(-60 22.8 19.9)" fill="#FFFFFF" />
          <ellipse cx="9.2" cy="19.9" rx="3.1" ry="1.9" transform="rotate(60 9.2 19.9)" fill="#FFFFFF" />
          <ellipse cx="22.8" cy="12.1" rx="3.1" ry="1.9" transform="rotate(60 22.8 12.1)" fill="#FFFFFF" />
        </svg>
      );
    case 'LINK':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full">
          <circle cx="16" cy="16" r="16" fill="#2A5ADA" />
          <polygon points="16,6.8 24,11.4 24,20.6 16,25.2 8,20.6 8,11.4" fill="none" stroke="#FFFFFF" strokeWidth="2.8" />
        </svg>
      );
    case 'LTC':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full">
          <circle cx="16" cy="16" r="16" fill="#345D9D" />
          <path d="M14.2 8.5h3.2l-1.5 5.4 2.8-1-.6 2.3-2.8 1-.9 3.2h6.8l-.8 2.8H10.6l1.7-6.1-2 .7.6-2.3 2-.7 1.3-5.3Z" fill="#FFFFFF" />
        </svg>
      );
    case 'BCH':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full">
          <circle cx="16" cy="16" r="16" fill="#0AC18E" />
          <g transform="rotate(-14 16 16)">
            <path
              d="M19.8 14.3c.3-1.8-1.1-2.8-3-3.4l.6-2.4-1.5-.4-.6 2.3-1.3-.3.6-2.4-1.5-.4-.6 2.4-2.1-.5-.4 1.6 1.1.3c.6.2.7.5.6.9l-.7 2.8-.9 3.9c-.1.2-.3.5-.7.4l-1.1-.3-.7 1.7 2 .5 1.1.3-.6 2.4 1.5.4.6-2.4 1.3.3-.6 2.4 1.5.4.6-2.4c2.6.5 4.5.3 5.3-2 .6-1.9 0-3-1.3-3.7 1-.2 1.7-.9 1.9-2.2Zm-3.4 4.6c-.4 1.9-3.5.9-4.5.6l.8-3.3c1 .3 4.2.7 3.7 2.7Zm.4-4.7c-.4 1.7-3 .8-3.8.6l.7-3c.9.2 3.5.6 3.1 2.4Z"
              fill="#FFFFFF"
            />
          </g>
        </svg>
      );
    case 'SUI':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full">
          <circle cx="16" cy="16" r="16" fill="#4DA2FF" />
          <path
            d="M16 6.5 C16 6.5 22.5 13.7 22.5 18.6 C22.5 22.4 19.6 25.5 16 25.5 C12.4 25.5 9.5 22.4 9.5 18.6 C9.5 13.7 16 6.5 16 6.5 Z"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.4"
          />
          <path d="M12.5 17.5 Q16 20 19.5 16.5" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'PEPE':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full">
          <circle cx="16" cy="16" r="16" fill="#2E8B3D" />
          <circle cx="12.5" cy="13.5" r="2.6" fill="#FFFFFF" />
          <circle cx="19.5" cy="13.5" r="2.6" fill="#FFFFFF" />
          <circle cx="12.5" cy="13.5" r="1.2" fill="#0F172A" />
          <circle cx="19.5" cy="13.5" r="1.2" fill="#0F172A" />
          <path d="M10.5 19.5 Q16 22.5 21.5 19.5" stroke="#FF6B6B" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'NEAR':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full">
          <circle cx="16" cy="16" r="16" fill="#0B1215" />
          <path
            d="M10 22V10l6.2 8.2L22 10v12"
            fill="none"
            stroke="#00EC97"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'UNI':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full">
          <circle cx="16" cy="16" r="16" fill="#FF007A" />
          <path d="M10 20c1.5-5.2 5-8.5 10.5-9.5-2.5 2.5-3.2 4.5-2.2 7.5 1.1 1.2 2.2 2.2 2.2 3.8H11.5L10 20Z" fill="#FFFFFF" />
        </svg>
      );
    case 'AAVE':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full">
          <circle cx="16" cy="16" r="16" fill="#8E44AD" />
          <path d="M10.5 23 L16 9 L21.5 23 M12.2 18 H19.8" fill="none" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'HYPE':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full">
          <circle cx="16" cy="16" r="16" fill="#0A2A28" />
          <path d="M10.5 10v12M21.5 10v12M10.5 16h11" stroke="#50E3C2" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );
    case 'ZEC':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full">
          <circle cx="16" cy="16" r="16" fill="#F4B728" />
          <path d="M11 11h10l-10 10h10M16 7.5v3.5M16 21v3.5" fill="none" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'XAU':
    case 'XAUUSD':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full">
          <circle cx="16" cy="16" r="16" fill="#1C1506" />
          <circle cx="16" cy="16" r="14.5" fill="none" stroke="#D4AF37" strokeWidth="1.5" />
          <polygon points="10.5,11.5 21.5,11.5 24,20.5 8,20.5" fill="#F5D76E" stroke="#B4860B" strokeWidth="1" />
          <text x="16" y="18.2" textAnchor="middle" fill="#422006" fontSize="6.5" fontWeight="800" fontFamily="monospace">
            GOLD
          </text>
        </svg>
      );
    case 'XAG':
    case 'XAGUSD':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full">
          <circle cx="16" cy="16" r="16" fill="#1F2937" />
          <circle cx="16" cy="16" r="14.5" fill="none" stroke="#CBD5E1" strokeWidth="1.5" />
          <polygon points="10.5,11.5 21.5,11.5 24,20.5 8,20.5" fill="#E2E8F0" stroke="#64748B" strokeWidth="1" />
          <text x="16" y="18.2" textAnchor="middle" fill="#0F172A" fontSize="6.5" fontWeight="800" fontFamily="monospace">
            XAG
          </text>
        </svg>
      );
    case 'USOIL':
    case 'WTI':
    case 'BRENT':
    case 'UKOIL':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full">
          <circle cx="16" cy="16" r="16" fill="#111827" />
          <circle cx="16" cy="16" r="14.5" fill="none" stroke="#F59E0B" strokeWidth="1.4" />
          <path d="M16 7.5 C16 7.5 22 14.5 22 18.8 A6 6 0 1 1 10 18.8 C10 14.5 16 7.5 16 7.5 Z" fill="#F59E0B" />
        </svg>
      );
    case 'DXY':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full">
          <circle cx="16" cy="16" r="16" fill="#1E3A8A" />
          <circle cx="16" cy="16" r="14.5" fill="none" stroke="#60A5FA" strokeWidth="1.4" />
          <text x="16" y="19.5" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="800" fontFamily="monospace">
            DXY
          </text>
        </svg>
      );
    case 'US100':
    case 'NAS100':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full">
          <circle cx="16" cy="16" r="16" fill="#0F172A" />
          <circle cx="16" cy="16" r="14.5" fill="none" stroke="#38BDF8" strokeWidth="1.4" />
          <path d="M7.5 20.5 L12.5 14.5 L16.5 17.5 L24 9.5" fill="none" stroke="#38BDF8" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="24" cy="9.5" r="1.8" fill="#00D68F" />
        </svg>
      );
    case 'US30':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full">
          <circle cx="16" cy="16" r="16" fill="#172554" />
          <circle cx="16" cy="16" r="14.5" fill="none" stroke="#FBBF24" strokeWidth="1.4" />
          <text x="16" y="19" textAnchor="middle" fill="#FDE68A" fontSize="9.5" fontWeight="800" fontFamily="monospace">
            U30
          </text>
        </svg>
      );
    case 'SPX':
    case 'US500':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full">
          <circle cx="16" cy="16" r="16" fill="#064E3B" />
          <circle cx="16" cy="16" r="14.5" fill="none" stroke="#34D399" strokeWidth="1.4" />
          <text x="16" y="19" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontWeight="800" fontFamily="monospace">
            500
          </text>
        </svg>
      );
    default:
      return null;
  }
}

export default function AssetLogo({
  symbol,
  instrument,
  logoUrl,
  category,
  baseCurrency,
  quoteCurrency,
  size = 'sm',
  className = '',
}: AssetLogoProps) {
  const effectiveLogoUrl = logoUrl ?? instrument?.logoUrl;
  const effectiveCategory = category ?? instrument?.category;
  const effectiveBase = baseCurrency ?? instrument?.baseCurrency;
  const effectiveQuote = quoteCurrency ?? instrument?.quoteCurrency;
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [effectiveLogoUrl, symbol]);

  const px = SIZE_MAP[size];
  const { clean, base, quote } = inferBaseQuote(
    symbol,
    effectiveBase,
    effectiveQuote,
    effectiveCategory
  );

  // 1. Admin custom uploaded logoUrl takes highest priority
  if (effectiveLogoUrl && !imgFailed) {
    return (
      <span
        style={{ width: px, height: px }}
        className={`inline-flex items-center justify-center rounded-full overflow-hidden border border-[#302719] bg-[#111111] shrink-0 ${className}`}
      >
        <img
          src={effectiveLogoUrl}
          alt={clean || symbol}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      </span>
    );
  }

  // 2. Built-in SVG icon for Metals, Indices, Commodities & Crypto
  const svgIcon = renderCryptoOrCommoditySvg(base, clean);
  if (svgIcon) {
    return (
      <span
        style={{ width: px, height: px }}
        className={`inline-flex items-center justify-center rounded-full overflow-hidden border border-[#302719]/70 shrink-0 shadow-xs ${className}`}
        title={clean}
      >
        {svgIcon}
      </span>
    );
  }

  // 3. Forex dual overlapping currency flags (or single currency if quote absent)
  const isForexLike =
    effectiveCategory === 'FOREX' ||
    (FX_CODES.has(base) && FX_CODES.has(quote));
  if (isForexLike && base && quote) {
    const subSize = Math.max(12, Math.round(px * 0.7));
    const width = Math.round(px * 1.32);
    return (
      <span
        style={{ width, height: px }}
        className={`relative inline-flex items-center shrink-0 ${className}`}
        title={`${base}/${quote}`}
      >
        <span
          style={{ width: subSize, height: subSize }}
          className="absolute left-0 top-1/2 -translate-y-1/2 rounded-full overflow-hidden border border-[#302719] bg-[#0D0D0D] z-10 shadow-xs"
        >
          {renderCurrencyFlag(base, `${clean}-b`)}
        </span>
        <span
          style={{ width: subSize, height: subSize }}
          className="absolute right-0 top-1/2 -translate-y-1/2 rounded-full overflow-hidden border border-[#302719] bg-[#0D0D0D] z-20 shadow-xs"
        >
          {renderCurrencyFlag(quote, `${clean}-q`)}
        </span>
      </span>
    );
  }

  // 4. Clean monogram category fallback
  const badgeColor =
    effectiveCategory === 'GOLD'
      ? 'bg-[#2A2008] text-[#F5D76E] border-[#D4AF37]'
      : effectiveCategory === 'INDEX'
      ? 'bg-[#0F1E3A] text-[#60A5FA] border-[#3B82F6]/60'
      : effectiveCategory === 'FOREX'
      ? 'bg-[#0B2219] text-[#00D68F] border-[#00D68F]/50'
      : 'bg-[#1D160B] text-[#F5D76E] border-[#D4AF37]/50';

  const initials = (base || clean || 'AH').slice(0, 3);
  return (
    <span
      style={{ width: px, height: px }}
      className={`inline-flex items-center justify-center rounded-full border font-mono font-bold text-[9px] tracking-tighter shrink-0 ${badgeColor} ${className}`}
      title={clean}
    >
      {initials}
    </span>
  );
}
