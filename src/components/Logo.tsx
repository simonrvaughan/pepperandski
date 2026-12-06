/** PepperandSki mark: two peaks with a snow cap and a warm "pepper" sun. */
export default function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="logo-mark">
      <circle cx="36" cy="12" r="6" fill="var(--warm)" />
      <path d="M3 42 L18 15 L26 28 L31 20 L45 42 Z" fill="var(--alpine)" />
      <path d="M18 15 L22.5 23 L18.5 21 L14.5 23.5 Z" fill="#fff" />
      <path d="M31 20 L34.5 26 L31 24.5 L28 26.5 Z" fill="#fff" />
      <path d="M6 44 L42 38" stroke="var(--forest)" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}
