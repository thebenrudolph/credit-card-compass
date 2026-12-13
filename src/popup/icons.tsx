/** Icon sprite (24px stroke icons drawn for this project) and the logo. Rendered once in App. */
export function Sprite() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
      <symbol id="logo" viewBox="0 0 48 48">
        <path d="M32.6 13.4A15 15 0 1 0 32.6 34.6" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="butt" />
        <path d="M27.5 16.5 24.6 26.6 16.5 31.5 19.4 21.4Z" fill="var(--green)" />
        <path d="M34.8 20.8A5 5 0 0 1 34.8 27.2M37.1 18.9A8 8 0 0 1 37.1 29.1M39.4 16.9A11 11 0 0 1 39.4 31.1" fill="none" stroke="var(--green)" strokeWidth="1.8" strokeLinecap="round" />
      </symbol>
      <symbol id="i-cart" viewBox="0 0 24 24"><path d="M3 4h2l2.4 11h10.2L20 8H6.2" /><circle cx="9" cy="19.5" r="1.3" /><circle cx="17" cy="19.5" r="1.3" /></symbol>
      <symbol id="i-fork" viewBox="0 0 24 24"><path d="M7 3v8a2 2 0 0 0 2 2v8M5 3v5M9 3v5M17 21V3c-2 1.5-3 4-3 7v3h3" /></symbol>
      <symbol id="i-fuel" viewBox="0 0 24 24"><path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10M14 8l3 3v6a1.5 1.5 0 0 0 3 0V8l-3-3" /></symbol>
      <symbol id="i-train" viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="14" rx="3" /><path d="M5 11h14M9 21l-2-4M15 21l2-4" /><circle cx="9" cy="14" r=".6" /><circle cx="15" cy="14" r=".6" /></symbol>
      <symbol id="i-plane" viewBox="0 0 24 24"><path d="M10.5 13.5 4 12l-1 1.5 5 3 1.5 4.5 1.5-1-.5-4.5 4-4 4.5 6 1.5-1-2.5-8 3-3a1.8 1.8 0 0 0-2.5-2.5l-3 3-8-2.5-1 1.5 6 4.5Z" /></symbol>
      <symbol id="i-play" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="13" rx="2" /><path d="m10 9 5 2.5-5 2.5ZM8 21h8" /></symbol>
      <symbol id="i-pill" viewBox="0 0 24 24"><rect x="3" y="9" width="18" height="7" rx="3.5" transform="rotate(-45 12 12.5)" /><path d="m9.5 10 5 5" /></symbol>
      <symbol id="i-ticket" viewBox="0 0 24 24"><path d="M3 8a2 2 0 0 0 0 4v0a2 2 0 0 0 0 4v2h18v-2a2 2 0 0 1 0-4 2 2 0 0 1 0-4V6H3Z" transform="translate(0 -1)" /><path d="M14 5v12" strokeDasharray="2 2" /></symbol>
      <symbol id="i-receipt" viewBox="0 0 24 24"><path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2ZM9 8h6M9 12h6M9 16h3" /></symbol>
      <symbol id="i-hammer" viewBox="0 0 24 24"><path d="m14 4 6 6-2 2-6-6ZM12 6 4 14a2 2 0 0 0 3 3l8-8" /></symbol>
      <symbol id="i-globe" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9S9.5 5.5 12 3Z" /></symbol>
      <symbol id="i-bag" viewBox="0 0 24 24"><path d="M5 8h14l-1 13H6ZM9 8V6a3 3 0 0 1 6 0v2" /></symbol>
      <symbol id="i-store" viewBox="0 0 24 24"><path d="M4 10v10h16V10M3 10l2-6h14l2 6ZM10 20v-5h4v5" /></symbol>
      <symbol id="i-glass" viewBox="0 0 24 24"><path d="M8 3h8l-.8 6a3.2 3.2 0 0 1-6.4 0ZM12 12.5V20M8 21h8" /></symbol>
      <symbol id="i-box" viewBox="0 0 24 24"><path d="m3 8 9-5 9 5v8l-9 5-9-5ZM3 8l9 5 9-5M12 13v8" /></symbol>
      <symbol id="i-gear" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3" /><path d="M12 2.5v3M12 18.5v3M4.2 6.5l2.6 1.5M17.2 16l2.6 1.5M4.2 17.5 6.8 16M17.2 8l2.6-1.5" /><circle cx="12" cy="12" r="7" /></symbol>
      <symbol id="i-wallet" viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h12v4M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2Z" /><circle cx="16" cy="14.5" r="1" /></symbol>
      <symbol id="i-check" viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5" /></symbol>
      <symbol id="i-back" viewBox="0 0 24 24"><path d="m14.5 5-7 7 7 7" /></symbol>
      <symbol id="i-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></symbol>
      <symbol id="i-star" viewBox="0 0 24 24"><path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8Z" /></symbol>
      <symbol id="i-shield" viewBox="0 0 24 24"><path d="M12 3 5 6v5.5c0 4.2 3 8 7 9.5 4-1.5 7-5.3 7-9.5V6Z" /><path d="m9 12 2.2 2.2L15.5 10" /></symbol>
      <symbol id="i-lock" viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></symbol>
      <symbol id="i-device" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></symbol>
      <symbol id="i-edit" viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16Z" /></symbol>
    </svg>
  );
}

export function Icon({ name, className }: { name: string; className?: string }) {
  return <svg className={className} aria-hidden="true"><use href={`#i-${name}`} /></svg>;
}

export function Logo({ className }: { className?: string }) {
  return <svg className={className} aria-hidden="true"><use href="#logo" /></svg>;
}
