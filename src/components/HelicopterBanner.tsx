export function HelicopterBanner() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-16 sm:top-20 z-40 overflow-hidden h-24 sm:h-28 select-none"
    >
      <div className="animate-helicopter-fly inline-flex items-center">
        {/* Helicopter flying left */}
        <div className="animate-helicopter-bob relative shrink-0">
          <svg
            viewBox="0 0 140 72"
            className="h-12 w-24 sm:h-14 sm:w-28 drop-shadow-[0_6px_14px_rgba(34,211,238,0.28)]"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            {/* Top Rotor Mast */}
            <rect x="52" y="13" width="4" height="10" rx="1.5" fill="#94A3B8" />
            {/* Spinning Main Rotor Blades */}
            <g className="animate-rotor-blade">
              <rect x="6" y="10" width="96" height="3.5" rx="1.75" fill="#22D3EE" />
              <rect x="14" y="10.8" width="80" height="1.8" rx="0.9" fill="#E0F2FE" />
            </g>
            <circle cx="54" cy="11.8" r="3.2" fill="#E5E7EB" />

            {/* Tail Boom */}
            <path
              d="M78 33 L126 28 L128 33 L78 41 Z"
              fill="#0B3D91"
              stroke="#22D3EE"
              strokeWidth="1.2"
            />
            {/* Tail Fin */}
            <path
              d="M121 20 L132 20 L129 33 L119 31 Z"
              fill="#1E40AF"
              stroke="#22D3EE"
              strokeWidth="1.2"
            />
            {/* Spinning Tail Rotor */}
            <g className="animate-tail-rotor">
              <rect x="126.5" y="16" width="2.4" height="18" rx="1.2" fill="#22D3EE" />
              <rect x="118.5" y="23.8" width="18" height="2.4" rx="1.2" fill="#22D3EE" />
            </g>
            <circle cx="127.7" cy="25" r="2.2" fill="#F8FAFC" />

            {/* Landing Skids */}
            <path
              d="M36 53 L32 61 M68 53 L71 61 M22 61 L80 61 C83 61 85 59 86 57"
              stroke="#94A3B8"
              strokeWidth="2.6"
              strokeLinecap="round"
            />

            {/* Main Fuselage */}
            <path
              d="M16 39 C16 28 28 22 48 22 L66 22 C76 22 83 28 83 38 C83 47 75 53 63 53 L34 53 C22 53 16 47 16 39 Z"
              fill="#0B3D91"
              stroke="#38BDF8"
              strokeWidth="1.6"
            />

            {/* Cockpit Glass */}
            <path
              d="M19 38 C19 30 27 25 40 25 L46 25 L46 40 L21 40 C20 40 19 39 19 38 Z"
              fill="#22D3EE"
              fillOpacity="0.82"
            />
            <path
              d="M23 35 C24 31 28 28 35 27"
              stroke="#FFFFFF"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeOpacity="0.7"
            />

            {/* Side Window & Accent Stripe */}
            <rect x="51" y="27" width="13" height="10" rx="2.5" fill="#38BDF8" fillOpacity="0.55" />
            <path d="M22 44 L78 44" stroke="#A855F7" strokeWidth="2.2" strokeLinecap="round" />

            {/* Navigation Beacon Light */}
            <circle cx="20" cy="48" r="2.2" fill="#10B981" />
          </svg>
        </div>

        {/* Tow Rope connecting Helicopter Tail to Trailing Poster */}
        <svg
          viewBox="0 0 46 24"
          className="h-5 w-8 sm:w-11 -ml-2 -mr-1 shrink-0"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M0 10 Q 22 18 46 12"
            stroke="#94A3B8"
            strokeWidth="1.6"
            strokeDasharray="3 2"
            strokeLinecap="round"
          />
          <circle cx="44" cy="12" r="2" fill="#22D3EE" />
        </svg>

        {/* Trailing Fluttering Poster */}
        <div className="animate-poster-flutter relative flex items-center rounded-lg border border-[#22D3EE]/70 bg-gradient-to-r from-[#0B3D91] via-[#134db3] to-[#0D1525] px-3.5 py-1.5 sm:px-4 sm:py-2 shadow-[0_0_18px_rgba(34,211,238,0.35)]">
          <span className="mr-2 h-2 w-2 rounded-full bg-[#22D3EE] shrink-0" />
          <span className="font-bengali text-xs sm:text-sm font-bold tracking-wide text-white whitespace-nowrap drop-shadow-sm">
            নকল আর হবে না😁
          </span>
          {/* Subtle pennant notches on right edge */}
          <span className="ml-2 h-2 w-2 rounded-full bg-[#A855F7] shrink-0" />
        </div>
      </div>
    </div>
  );
}
