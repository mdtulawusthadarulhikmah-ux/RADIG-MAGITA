export function AnimatedSantriHero() {
  return (
    <section
      aria-label="RADIG-MADITA"
      className="relative overflow-hidden rounded-3xl border border-[#E8C55A]/45 bg-gradient-to-br from-[#04291A] via-[#0B5D3B] to-[#107E56] px-4 py-6 text-white shadow-[0_22px_50px_-14px_rgba(6,56,36,0.45)] sm:px-8 sm:py-8"
    >
      {/* Lapisan cahaya aurora zamrud & emas mewah */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full bg-[#E8C55A]/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-[#34D399]/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -bottom-20 h-64 w-64 rounded-full bg-[#F5DC8E]/15 blur-3xl"
      />
      {/* Garis kilau emas atas */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-transparent via-[#F5DC8E] to-transparent opacity-80"
      />

      {/* Judul Besar & Mewah di Atas Gambar */}
      <div className="relative text-center">
        <h1 className="bg-gradient-to-b from-[#FFF6D6] via-[#F4D06F] to-[#C8961E] bg-clip-text text-3xl font-black tracking-[0.14em] text-transparent drop-shadow-[0_4px_14px_rgba(201,162,39,0.32)] sm:text-5xl">
          RADIG-MADITA
        </h1>
        <p className="mt-1.5 text-[11px] font-bold tracking-[0.2em] text-emerald-50/95 sm:text-sm">
          RAPORT DIGITAL MADRASAH DINIYYAH TAKMILIYYAH
        </p>
        <div className="mx-auto mt-3 flex items-center justify-center gap-2.5">
          <span className="h-px w-16 bg-gradient-to-r from-transparent to-[#E8C55A]/80 sm:w-24" />
          <span className="h-2 w-2 rotate-45 rounded-[2px] bg-[#F5DC8E] shadow-[0_0_8px_#F5DC8E]" />
          <span className="h-px w-16 bg-gradient-to-l from-transparent to-[#E8C55A]/80 sm:w-24" />
        </div>
      </div>

      {/* Tengah Besar & Jelas: Kartun Santri Animasi (Bersih tanpa kata-kata di samping atau bawah) */}
      <div className="relative mx-auto mt-5 w-full max-w-[440px]">
        <svg
          viewBox="0 0 460 265"
          className="h-auto w-full drop-shadow-lg select-none"
          role="img"
          aria-label="Animasi kartun santri RADIG-MADITA"
        >
          <defs>
            <linearGradient id="skyDome" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1FA971" stopOpacity="0.46" />
              <stop offset="55%" stopColor="#0D6A44" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#042618" stopOpacity="0.28" />
            </linearGradient>
            <linearGradient id="goldBook" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FCE99F" />
              <stop offset="100%" stopColor="#C9A227" />
            </linearGradient>
            <linearGradient id="hijabGreen" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1BA06A" />
              <stop offset="100%" stopColor="#0B5D3B" />
            </linearGradient>
          </defs>

          <rect
            x="16"
            y="8"
            width="428"
            height="248"
            rx="30"
            fill="url(#skyDome)"
            stroke="#F5DC8E"
            strokeOpacity="0.4"
            strokeWidth="1.6"
          />

          {/* Awan Bergerak Pelan */}
          <g className="anim-cloud-drift" opacity="0.24">
            <path
              d="M52 54 C52 43 65 38 74 44 C80 33 98 35 102 46 C112 46 118 55 113 63 L55 63 C48 63 48 56 52 54 Z"
              fill="#FFFFFF"
            />
            <path
              d="M344 48 C344 38 356 34 364 39 C370 29 387 31 391 41 C400 41 405 49 401 56 L347 56 C341 56 341 50 344 48 Z"
              fill="#FFFFFF"
            />
          </g>

          {/* Bintang Kecil Berkelip */}
          <g fill="#F5DC8E">
            <path
              className="anim-star-twinkle"
              style={{animationDelay: '0s'}}
              d="M52 106 L55 113 L62 116 L55 119 L52 126 L49 119 L42 116 L49 113 Z"
            />
            <path
              className="anim-star-twinkle"
              style={{animationDelay: '0.6s'}}
              d="M230 34 L234 43 L243 47 L234 51 L230 60 L226 51 L217 47 L226 43 Z"
            />
            <path
              className="anim-star-twinkle"
              style={{animationDelay: '1.1s'}}
              d="M408 100 L411 107 L418 110 L411 113 L408 120 L405 113 L398 110 L405 107 Z"
            />
            <path
              className="anim-star-twinkle"
              style={{animationDelay: '1.5s'}}
              d="M232 130 L234.5 135 L240 137.5 L234.5 140 L232 145 L229.5 140 L224 137.5 L229.5 135 Z"
            />
            <circle
              className="anim-star-twinkle"
              style={{animationDelay: '0.4s'}}
              cx="95"
              cy="42"
              r="3"
            />
            <circle
              className="anim-star-twinkle"
              style={{animationDelay: '1.3s'}}
              cx="362"
              cy="74"
              r="2.8"
            />
          </g>

          <ellipse cx="145" cy="240" rx="68" ry="8" fill="#042416" fillOpacity="0.45" />
          <ellipse cx="318" cy="240" rx="66" ry="8" fill="#042416" fillOpacity="0.45" />

          {/* SANTRI LAKI-LAKI: PECI PUTIH, PEGANG AL-QUR'AN, MELAMBAI, NAIK-TURUN HALUS */}
          <g className="anim-santri-float">
            <g className="anim-santri-wave">
              <path
                d="M104 150 C86 138 76 118 82 96"
                fill="none"
                stroke="#F8FAFC"
                strokeWidth="15"
                strokeLinecap="round"
              />
              <circle cx="82" cy="94" r="9.5" fill="#F4C29B" />
              <path
                d="M76 92 C74 86 80 83 84 88"
                fill="none"
                stroke="#E0A579"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </g>

            <path
              d="M102 140 C102 128 188 128 188 140 L195 218 C195 224 189 228 183 228 L107 228 C101 228 95 224 95 218 Z"
              fill="#FFFFFF"
              stroke="#CBD5E1"
              strokeWidth="1.5"
            />
            <path d="M132 133 L145 152 L158 133" fill="#0B5D3B" />
            <line x1="145" y1="150" x2="145" y2="205" stroke="#C9A227" strokeWidth="3" />
            <circle cx="145" cy="162" r="2" fill="#0B5D3B" />
            <circle cx="145" cy="175" r="2" fill="#0B5D3B" />

            <rect x="104" y="204" width="82" height="34" rx="8" fill="#0B5D3B" />
            <line x1="106" y1="214" x2="184" y2="214" stroke="#C9A227" strokeWidth="2.2" />
            <ellipse cx="126" cy="239" rx="13" ry="5" fill="#1E293B" />
            <ellipse cx="164" cy="239" rx="13" ry="5" fill="#1E293B" />

            <rect x="136" y="118" width="18" height="16" rx="6" fill="#F4C29B" />
            <circle cx="108" cy="96" r="7" fill="#F4C29B" />
            <circle cx="182" cy="96" r="7" fill="#F4C29B" />
            <circle cx="145" cy="94" r="36" fill="#F7CAA7" />

            <path
              d="M111 86 C111 70 179 70 179 86 C174 78 164 77 145 77 C126 77 116 78 111 86 Z"
              fill="#1E293B"
            />

            <path
              d="M111 77 C112 52 126 44 145 44 C164 44 178 52 179 77 Z"
              fill="#FFFFFF"
              stroke="#E2E8F0"
              strokeWidth="1.5"
            />
            <path d="M112 73 Q145 78 178 73" fill="none" stroke="#C9A227" strokeWidth="2.5" />

            <g className="anim-santri-blink">
              <circle cx="131" cy="93" r="4.5" fill="#0F172A" />
              <circle cx="132.5" cy="91.5" r="1.5" fill="#FFFFFF" />
              <circle cx="159" cy="93" r="4.5" fill="#0F172A" />
              <circle cx="160.5" cy="91.5" r="1.5" fill="#FFFFFF" />
            </g>
            <path
              d="M124 84 Q131 81 137 84"
              fill="none"
              stroke="#1E293B"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <path
              d="M153 84 Q159 81 166 84"
              fill="none"
              stroke="#1E293B"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <ellipse cx="122" cy="102" rx="5.5" ry="3" fill="#F48B82" fillOpacity="0.45" />
            <ellipse cx="168" cy="102" rx="5.5" ry="3" fill="#F48B82" fillOpacity="0.45" />
            <path
              d="M134 106 Q145 117 156 106"
              fill="none"
              stroke="#7C2D12"
              strokeWidth="2.8"
              strokeLinecap="round"
            />

            <path
              d="M184 146 C198 164 192 184 174 184"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="14"
              strokeLinecap="round"
            />
            <g transform="translate(136, 158) rotate(-8)">
              <rect
                x="0"
                y="0"
                width="46"
                height="56"
                rx="5"
                fill="#0B5D3B"
                stroke="url(#goldBook)"
                strokeWidth="3"
              />
              <rect
                x="6"
                y="6"
                width="34"
                height="44"
                rx="2.5"
                fill="none"
                stroke="#C9A227"
                strokeWidth="1.2"
              />
              <circle cx="23" cy="28" r="10" fill="none" stroke="#F5DC8E" strokeWidth="1.4" />
              <path d="M18 28 L23 22 L28 28 L23 34 Z" fill="#C9A227" />
              <rect x="44" y="4" width="4" height="48" rx="1" fill="#FEF3C7" />
            </g>
            <circle cx="176" cy="185" r="8.5" fill="#F4C29B" />
          </g>

          {/* SANTRI PEREMPUAN: JILBAB HIJAU, SENYUM, MELOMPAT GEMBIRA */}
          <g className="anim-santri-jump">
            <path
              d="M278 96 C278 52 358 52 358 96 L372 162 C374 178 354 188 318 188 C282 188 262 178 264 162 Z"
              fill="url(#hijabGreen)"
              stroke="#C9A227"
              strokeWidth="2"
            />

            <path
              d="M282 152 L354 152 L366 226 C366 232 358 236 350 236 L286 236 C278 236 270 232 270 226 Z"
              fill="#F8FAFC"
              stroke="#CBD5E1"
              strokeWidth="1.5"
            />
            <rect x="279" y="188" width="78" height="8" rx="4" fill="#C9A227" />
            <path d="M276 222 L360 222" stroke="#0B5D3B" strokeWidth="3" />

            <ellipse cx="301" cy="238" rx="12" ry="5" fill="#0B5D3B" />
            <ellipse cx="335" cy="238" rx="12" ry="5" fill="#0B5D3B" />

            <path
              d="M282 162 C264 148 258 130 264 114"
              fill="none"
              stroke="#158456"
              strokeWidth="13"
              strokeLinecap="round"
            />
            <circle cx="264" cy="112" r="8.5" fill="#F7CAA7" />

            <path
              d="M354 162 C372 148 378 130 372 114"
              fill="none"
              stroke="#158456"
              strokeWidth="13"
              strokeLinecap="round"
            />
            <circle cx="372" cy="112" r="8.5" fill="#F7CAA7" />

            <path
              d="M281 104 Q318 148 355 104 L362 152 Q318 176 274 152 Z"
              fill="#0E6D46"
            />
            <path
              d="M278 148 Q318 172 358 148"
              fill="none"
              stroke="#C9A227"
              strokeWidth="2.5"
            />

            <circle cx="318" cy="99" r="32" fill="#F7CAA7" />
            <path d="M284 95 C285 68 351 68 352 95 C342 80 294 80 284 95 Z" fill="#0B5D3B" />
            <circle cx="345" cy="84" r="4.5" fill="#C9A227" />
            <circle cx="345" cy="84" r="1.8" fill="#FFFFFF" />

            <g className="anim-santri-blink">
              <circle cx="305" cy="99" r="4.3" fill="#0F172A" />
              <circle cx="306.5" cy="97.5" r="1.4" fill="#FFFFFF" />
              <circle cx="331" cy="99" r="4.3" fill="#0F172A" />
              <circle cx="332.5" cy="97.5" r="1.4" fill="#FFFFFF" />
            </g>
            <path
              d="M298 90 Q305 87 311 90"
              fill="none"
              stroke="#1E293B"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M325 90 Q331 87 338 90"
              fill="none"
              stroke="#1E293B"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <ellipse cx="297" cy="108" rx="5.5" ry="3" fill="#F48B82" fillOpacity="0.45" />
            <ellipse cx="339" cy="108" rx="5.5" ry="3" fill="#F48B82" fillOpacity="0.45" />
            <path
              d="M306 111 Q318 124 330 111 Z"
              fill="#FFFFFF"
              stroke="#9A3412"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </g>
        </svg>
      </div>
    </section>
  );
}
