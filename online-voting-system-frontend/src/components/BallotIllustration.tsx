export function SidebarBallotLogo() {
  return (
    <svg
      width="48"
      height="48"
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Ballot paper */}
      <g transform="rotate(14 34 18)">
        <rect x="24" y="6" width="22" height="24" rx="3" fill="#FFFFFF" stroke="#2563EB" strokeWidth="2.5" />
        <path
          d="M30 16.5L33.5 20L40.5 13"
          stroke="#2563EB"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      {/* Box top face */}
      <path d="M12 28L24 21H52L42 28H12Z" fill="#60A5FA" />
      {/* Slot */}
      <rect x="22" y="23.5" width="20" height="3" rx="1.5" fill="#1D4ED8" />
      {/* Box front face */}
      <rect x="12" y="28" width="30" height="24" rx="4" fill="#2563EB" />
      {/* Box side face */}
      <path d="M42 28L52 21V45L42 52V28Z" fill="#1D4ED8" />
    </svg>
  )
}

export function ElectionCardIllustration() {
  return (
    <div className="w-full h-full min-h-[150px] rounded-2xl bg-[#8F85F3] flex items-center justify-center p-5 relative overflow-hidden select-none">
      <div className="absolute -top-6 -right-6 w-24 h-24 rounded-full bg-white/10" />
      <div className="absolute -bottom-8 -left-6 w-28 h-28 rounded-full bg-white/10" />
      <svg
        width="108"
        height="108"
        viewBox="0 0 120 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        {/* Ballot slip */}
        <g transform="rotate(16 64 26)">
          <rect x="46" y="8" width="34" height="36" rx="4" fill="#FFFFFF" />
          <path
            d="M55 24L60.5 29.5L71.5 18.5"
            stroke="#5B5CE6"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
        {/* Box top */}
        <path d="M20 46L38 35H98L80 46H20Z" fill="#EFEFFE" />
        {/* Slot */}
        <rect x="40" y="39" width="38" height="4.5" rx="2.25" fill="#6D63E8" />
        {/* Box front */}
        <rect x="20" y="46" width="60" height="48" rx="6" fill="#FFFFFF" />
        {/* Box side */}
        <path d="M80 46L98 35V83L80 94V46Z" fill="#DCD9FB" />
        {/* VOTE badge */}
        <text
          x="50"
          y="76"
          textAnchor="middle"
          fill="#5B5CE6"
          fontSize="15"
          fontWeight="800"
          fontFamily="Inter, system-ui, sans-serif"
          letterSpacing="0.8"
        >
          VOTE
        </text>
      </svg>
    </div>
  )
}
