/** The two marks used on the lesson finish. Flat, two-tone, in the app's own colours. */
export function FlameMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <linearGradient id="finish-flame" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e98a6e" />
          <stop offset="1" stopColor="#b9563e" />
        </linearGradient>
      </defs>
      <path d="M12 1.6c1.1 4.2 5.4 5.9 5.4 11.7a5.4 5.4 0 0 1-10.8 0c0-2.2 1.1-3.8 2.2-4.9 0 2.2 1.1 3.3 2.2 3.3 0-4.3-1.1-6.5 1-10.1z" fill="url(#finish-flame)" />
      <path d="M12 22.4a3.2 3.2 0 0 1-3.2-3.2c0-1.9 1.6-3 3.2-5.4 1.6 2.4 3.2 3.5 3.2 5.4a3.2 3.2 0 0 1-3.2 3.2z" fill="#fbd9cd" />
    </svg>
  );
}

export function ClockMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="13" r="8.2" fill="#eef3ef" stroke="#46624f" strokeWidth="1.7" />
      <path d="M12 8.6V13l3 1.9" stroke="#46624f" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M9.5 2.8h5M12 2.8v2" stroke="#46624f" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}
