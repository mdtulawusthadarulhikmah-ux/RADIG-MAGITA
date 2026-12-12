import {useState} from 'react';
import mascotEmblemImg from '../assets/images/mascot_santri_emblem_1796962937511.jpg';

interface AnimatedSantriHeroProps {
  variant?: 'login' | 'dashboard';
  userName?: string;
  roleLabel?: string;
  semesterLabel?: string;
}

function FallbackEmblemSvg() {
  return (
    <svg
      viewBox="0 0 120 120"
      className="h-full w-full p-2"
      role="img"
      aria-label="Lencana santri RADIG-MADITA"
    >
      <circle cx="60" cy="60" r="54" fill="#EEF6F1" stroke="#C9A227" strokeWidth="2.5" />
      <path d="M36 52 C36 33 84 33 84 52 Z" fill="#FFFFFF" stroke="#0B5D3B" strokeWidth="2.5" />
      <circle cx="60" cy="63" r="18" fill="#F7CAA7" />
      <circle cx="53" cy="61" r="2.2" fill="#0F172A" />
      <circle cx="67" cy="61" r="2.2" fill="#0F172A" />
      <path d="M54 70 Q60 76 66 70" fill="none" stroke="#7C2D12" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M36 98 C36 82 84 82 84 98 Z" fill="#0B5D3B" />
      <rect x="44" y="84" width="32" height="20" rx="3" fill="#C9A227" />
    </svg>
  );
}

/** Maskot Santri Putra setengah badan masuk dari sisi kiri & melambaikan tangan */
function LeftWavingSantriSvg() {
  return (
    <svg
      viewBox="0 0 240 270"
      className="h-full w-full drop-shadow-[0_12px_24px_rgba(4,34,22,0.28)] select-none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="kokoWhite" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#E6F2EC" />
        </linearGradient>
        <linearGradient id="peciWhite" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#ECFDF5" />
        </linearGradient>
        <linearGradient id="kitabGreen" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
      </defs>

      <g className="anim-santri-float">
        {/* Tangan Kanan Santri (Di sisi dalam/kanan karakter) Melambai Ramah Sebagai Ajakan */}
        <g className="anim-wave-left">
          <path
            d="M128 182 C156 164 176 142 184 114"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="26"
            strokeLinecap="round"
          />
          <path
            d="M128 182 C156 164 176 142 184 114"
            fill="none"
            stroke="#BAE6FD"
            strokeWidth="26"
            strokeLinecap="round"
            strokeOpacity="0.25"
          />
          <path
            d="M174 128 L192 134"
            stroke="#F59E0B"
            strokeWidth="3.4"
            strokeLinecap="round"
          />
          <g transform="translate(185, 102) rotate(12)">
            <ellipse cx="0" cy="4" rx="11" ry="12" fill="#F5C49E" />
            <rect x="-10" y="-13" width="4.4" height="14" rx="2.2" fill="#F5C49E" transform="rotate(-14 -8 -6)" />
            <rect x="-4.5" y="-17" width="4.4" height="17" rx="2.2" fill="#F5C49E" transform="rotate(-4 -2 -8)" />
            <rect x="1.5" y="-16" width="4.4" height="16" rx="2.2" fill="#F5C49E" transform="rotate(6 4 -8)" />
            <rect x="7" y="-12" width="4.2" height="13" rx="2.1" fill="#F5C49E" transform="rotate(15 9 -5)" />
            <ellipse cx="-11" cy="3" rx="4" ry="7.5" fill="#EEB68C" transform="rotate(-32 -11 3)" />
          </g>
        </g>

        {/* Tubuh Koko Setengah Badan */}
        <path
          d="M14 178 C24 156 124 156 138 178 L148 274 L6 274 Z"
          fill="url(#kokoWhite)"
          stroke="#CBD5E1"
          strokeWidth="1.6"
        />
        <path d="M56 164 L78 190 L100 164" fill="#059669" />
        <line x1="78" y1="189" x2="78" y2="270" stroke="#F59E0B" strokeWidth="3.2" />
        <circle cx="78" cy="204" r="2.2" fill="#065F46" />
        <circle cx="78" cy="220" r="2.2" fill="#065F46" />
        <circle cx="78" cy="236" r="2.2" fill="#065F46" />

        {/* Kitab Kuning/Emas di Tangan Kiri */}
        <path
          d="M22 184 C12 208 18 228 42 232"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="22"
          strokeLinecap="round"
        />
        <g transform="translate(32, 206) rotate(-7)">
          <rect
            x="0"
            y="0"
            width="52"
            height="62"
            rx="6"
            fill="url(#kitabGreen)"
            stroke="#FEF3C7"
            strokeWidth="2.4"
          />
          <rect
            x="7"
            y="7"
            width="38"
            height="48"
            rx="3"
            fill="none"
            stroke="#FEF3C7"
            strokeWidth="1.2"
            strokeOpacity="0.85"
          />
          <circle cx="26" cy="31" r="10" fill="none" stroke="#FEF3C7" strokeWidth="1.4" />
          <path d="M21 31 L26 24 L31 31 L26 38 Z" fill="#FEF3C7" />
        </g>
        <circle cx="44" cy="232" r="10" fill="#F5C49E" />

        {/* Leher & Kepala */}
        <rect x="66" y="138" width="24" height="24" rx="8" fill="#F1B98E" />
        <circle cx="38" cy="112" r="8.5" fill="#F1B98E" />
        <circle cx="118" cy="112" r="8.5" fill="#F1B98E" />
        <circle cx="78" cy="108" r="42" fill="#F7CAA7" />

        <path
          d="M38 98 C40 78 116 78 118 98 C108 88 92 86 78 86 C64 86 48 88 38 98 Z"
          fill="#1E293B"
        />

        {/* Peci Putih Berhias Lis Emas */}
        <path
          d="M38 89 C39 58 54 48 78 48 C102 48 117 58 118 89 Z"
          fill="url(#peciWhite)"
          stroke="#E2E8F0"
          strokeWidth="1.6"
        />
        <path d="M40 83 Q78 89 116 83" fill="none" stroke="#F59E0B" strokeWidth="3" />
        <path d="M41 76 Q78 81 115 76" fill="none" stroke="#10B981" strokeWidth="1.4" strokeOpacity="0.45" />

        <g className="anim-santri-blink">
          <circle cx="62" cy="107" r="5" fill="#0F172A" />
          <circle cx="63.8" cy="105.2" r="1.7" fill="#FFFFFF" />
          <circle cx="94" cy="107" r="5" fill="#0F172A" />
          <circle cx="95.8" cy="105.2" r="1.7" fill="#FFFFFF" />
        </g>
        <path d="M54 96 Q62 92 70 96" fill="none" stroke="#1E293B" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M86 96 Q94 92 102 96" fill="none" stroke="#1E293B" strokeWidth="2.4" strokeLinecap="round" />
        <ellipse cx="52" cy="117" rx="6.5" ry="3.5" fill="#F48B82" fillOpacity="0.45" />
        <ellipse cx="104" cy="117" rx="6.5" ry="3.5" fill="#F48B82" fillOpacity="0.45" />

        <path
          d="M65 123 Q78 135 91 123"
          fill="none"
          stroke="#7C2D12"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

/** Maskot Santri Putri setengah badan masuk dari sisi kanan & melambaikan tangan */
function RightWavingSantriSvg() {
  return (
    <svg
      viewBox="0 0 240 270"
      className="h-full w-full drop-shadow-[0_12px_24px_rgba(4,34,22,0.28)] select-none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="hijabTeal" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#14B8A6" />
          <stop offset="100%" stopColor="#0F766E" />
        </linearGradient>
        <linearGradient id="tunicIvory" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFDF7" />
          <stop offset="100%" stopColor="#F3EFE0" />
        </linearGradient>
      </defs>

      <g className="anim-santri-float" style={{animationDelay: '0.6s'}}>
        {/* Tangan Kiri Santri Putri Melambai Ramah */}
        <g className="anim-wave-right">
          <path
            d="M112 184 C84 166 64 144 56 116"
            fill="none"
            stroke="#0D9488"
            strokeWidth="25"
            strokeLinecap="round"
          />
          <path
            d="M48 130 L66 135"
            stroke="#FDE68A"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <g transform="translate(54, 104) rotate(-12)">
            <ellipse cx="0" cy="4" rx="10.5" ry="11.5" fill="#F7CAA7" />
            <rect x="-11" y="-12" width="4.2" height="13" rx="2.1" fill="#F7CAA7" transform="rotate(-15 -9 -5)" />
            <rect x="-5.5" y="-16" width="4.3" height="16" rx="2.1" fill="#F7CAA7" transform="rotate(-5 -3 -8)" />
            <rect x="0.5" y="-17" width="4.3" height="17" rx="2.1" fill="#F7CAA7" transform="rotate(4 2 -8)" />
            <rect x="6" y="-13" width="4.2" height="14" rx="2.1" fill="#F7CAA7" transform="rotate(14 8 -6)" />
            <ellipse cx="10.5" cy="3" rx="3.8" ry="7" fill="#EEB68C" transform="rotate(30 10.5 3)" />
          </g>
        </g>

        {/* Jilbab Belakang */}
        <path
          d="M114 106 C114 54 210 54 210 106 L224 188 C226 208 200 220 162 220 C124 220 98 208 100 188 Z"
          fill="url(#hijabTeal)"
          stroke="#FDE68A"
          strokeWidth="2"
        />

        {/* Gamis Setengah Badan Masuk Dari Kanan */}
        <path
          d="M106 180 C120 158 214 158 226 180 L236 274 L94 274 Z"
          fill="url(#tunicIvory)"
          stroke="#CBD5E1"
          strokeWidth="1.6"
        />
        <rect x="110" y="232" width="112" height="8" rx="4" fill="#F59E0B" fillOpacity="0.9" />

        {/* Kitab Biru Royal di Tangan Kanan */}
        <path
          d="M216 184 C228 208 222 228 198 232"
          fill="none"
          stroke="#0D9488"
          strokeWidth="22"
          strokeLinecap="round"
        />
        <g transform="translate(154, 206) rotate(7)">
          <rect
            x="0"
            y="0"
            width="50"
            height="62"
            rx="6"
            fill="#1D4ED8"
            stroke="#FDE68A"
            strokeWidth="2.4"
          />
          <rect
            x="6"
            y="6"
            width="38"
            height="50"
            rx="3"
            fill="none"
            stroke="#FEF3C7"
            strokeWidth="1.2"
          />
          <rect x="14" y="18" width="22" height="24" rx="2" fill="none" stroke="#FEF3C7" strokeWidth="1.2" />
        </g>
        <circle cx="196" cy="232" r="9.5" fill="#F7CAA7" />

        {/* Lapisan Jilbab Depan */}
        <path d="M116 116 Q162 168 208 116 L216 174 Q162 204 108 174 Z" fill="#0F766E" />
        <path d="M113 170 Q162 198 211 170" fill="none" stroke="#FDE68A" strokeWidth="2.6" />

        {/* Wajah Ramah */}
        <circle cx="162" cy="110" r="39" fill="#F7CAA7" />
        <path d="M121 104 C122 72 202 72 203 104 C191 86 133 86 121 104 Z" fill="#115E59" />
        <circle cx="195" cy="92" r="5" fill="#F59E0B" />
        <circle cx="195" cy="92" r="2" fill="#FFFFFF" />

        <g className="anim-santri-blink">
          <circle cx="147" cy="110" r="4.8" fill="#0F172A" />
          <circle cx="148.6" cy="108.4" r="1.6" fill="#FFFFFF" />
          <circle cx="177" cy="110" r="4.8" fill="#0F172A" />
          <circle cx="178.6" cy="108.4" r="1.6" fill="#FFFFFF" />
        </g>
        <path d="M139 99 Q147 95 154 99" fill="none" stroke="#1E293B" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M170 99 Q177 95 185 99" fill="none" stroke="#1E293B" strokeWidth="2.2" strokeLinecap="round" />
        <ellipse cx="137" cy="120" rx="6" ry="3.4" fill="#F48B82" fillOpacity="0.45" />
        <ellipse cx="187" cy="120" rx="6" ry="3.4" fill="#F48B82" fillOpacity="0.45" />

        <path
          d="M149 125 Q162 138 175 125 Z"
          fill="#FFFFFF"
          stroke="#9A3412"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

export function AnimatedSantriHero({
  variant = 'login',
  userName,
  roleLabel,
  semesterLabel,
}: AnimatedSantriHeroProps) {
  const [emblemImgFailed, setEmblemImgFailed] = useState(false);

  if (variant === 'dashboard') {
    return (
      <section
        aria-label="Sambutan Beranda"
        className="relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white px-5 py-5 shadow-2xs sm:px-7 sm:py-6"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#059669] via-[#F59E0B] to-[#0284C7]"
        />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="anim-santri-float h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-[#0B5D3B]/15 bg-[#F6F8F4] sm:h-20 sm:w-20">
              {emblemImgFailed ? (
                <FallbackEmblemSvg />
              ) : (
                <img
                  src={mascotEmblemImg}
                  alt="Maskot Santri RADIG-MADITA"
                  referrerPolicy="no-referrer"
                  onError={() => setEmblemImgFailed(true)}
                  className="h-full w-full object-cover"
                />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#0B5D3B]">
                {roleLabel || 'Portal Madrasah'}
                {semesterLabel ? ` · ${semesterLabel}` : ''}
              </p>
              <h2 className="font-display mt-0.5 truncate text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
                Ahlan wa Sahlan, {userName || 'Ustadz/Ustadzah'}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 sm:text-sm">
                Kelola penilaian, kehadiran, dan raport santri dengan tenang dan terstruktur.
              </p>
            </div>
          </div>

          <div className="hidden text-right lg:block">
            <p className="font-display text-sm italic text-slate-500">
              “Ilmu dijaga penuh amanah, santri beradab pembawa berkah.”
            </p>
            <p className="mt-0.5 text-xs text-slate-400">MDT. Ula &amp; Wustho Darul Hikmah</p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="RADIG-MADITA"
      className="relative overflow-hidden rounded-3xl border border-emerald-900/20 bg-gradient-to-br from-[#064E3B] via-[#0B6E4F] to-[#0E7490] shadow-[0_24px_54px_-18px_rgba(6,78,59,0.48)]"
    >
      {/* Lapisan cahaya warna hangat & segar di latar belakang */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-64 w-[36rem] -translate-x-1/2 rounded-full bg-gradient-to-r from-[#F59E0B]/30 via-[#FDE68A]/25 to-[#38BDF8]/30 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[4px] bg-gradient-to-r from-[#34D399] via-[#FBBF24] to-[#38BDF8]"
      />

      {/* Ornamen lengkung mihrab emas & bintang halus */}
      <svg
        aria-hidden="true"
        viewBox="0 0 800 320"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-full w-full opacity-[0.16]"
        preserveAspectRatio="none"
      >
        <path
          d="M150 320 L150 150 Q400 12 650 150 L650 320"
          fill="none"
          stroke="#FDE68A"
          strokeWidth="2.5"
        />
        <path
          d="M195 320 L195 168 Q400 44 605 168 L605 320"
          fill="none"
          stroke="#A7F3D0"
          strokeWidth="1.5"
        />
      </svg>

      {/* Judul Horizontal Besar di Paling Atas + Subjudul + Kata Motivasi Simpel & Bersajak */}
      <div className="relative z-10 mx-auto max-w-2xl px-4 pt-8 pb-40 text-center sm:px-36 sm:pt-10 sm:pb-16 md:px-44">
        <h1 className="font-display bg-gradient-to-r from-white via-[#FEF3C7] to-[#FDE68A] bg-clip-text text-[36.688px] leading-none font-bold tracking-wide whitespace-nowrap text-transparent drop-shadow-xs">
          RADIG-MADITA
        </h1>

        <p className="mt-3 text-xs font-bold tracking-[0.12em] text-[#FDE68A] sm:text-sm md:text-base">
          RAPORT DIGITAL MADRASAH DINIYAH TAKMILIYAH
        </p>

        <p className="mx-auto mt-3.5 max-w-md text-xs leading-relaxed font-medium text-emerald-50/95 sm:text-sm">
          “Ilmu dijaga penuh amanah,
          <br />
          santri beradab pembawa berkah.”
        </p>
      </div>

      {/* Maskot Besar Setengah Badan Masuk dari Pinggir Kiri & Kanan Sambil Melambaikan Tangan */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-1 -left-3 h-40 w-36 sm:left-0 sm:h-52 sm:w-48 md:h-60 md:w-56"
      >
        <LeftWavingSantriSvg />
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-3 -bottom-1 h-40 w-36 sm:right-0 sm:h-52 sm:w-48 md:h-60 md:w-56"
      >
        <RightWavingSantriSvg />
      </div>
    </section>
  );
}
