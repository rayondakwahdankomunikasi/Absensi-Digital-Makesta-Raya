import { QRCodeSVG } from 'qrcode.react';
import { APP_ASSETS } from '../lib/assets';
import type { Participant } from '../lib/types';

interface IdCardProps {
  participant: Participant;
}

export function IdCard({ participant }: IdCardProps) {
  const isPanitia = participant.kind === 'panitia';
  const portraitSrc =
    participant.gender === 'P' ? APP_ASSETS.characterMuslimah : APP_ASSETS.characterMuslim;

  return (
    <div className="id-card-b2 relative flex shrink-0 flex-col overflow-hidden rounded-xl border border-[#dfe8e3] bg-white text-[#122922] shadow-sm select-none">
      {/* Top Header: Logos + Organization Title */}
      <div className="flex items-center justify-between border-b border-[#e6eeea] bg-white px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <img
            src={APP_ASSETS.logoIpnu}
            alt="IPNU"
            referrerPolicy="no-referrer"
            className="h-7 w-7 object-contain"
          />
          <img
            src={APP_ASSETS.logoIppnu}
            alt="IPPNU"
            referrerPolicy="no-referrer"
            className="h-7 w-7 object-contain"
          />
        </div>
        <p className="text-right text-[6.5px] font-bold leading-[1.35] tracking-wide text-[#0E6B47]">
          PC IPNU IPPNU
          <br />
          KAB. MAJALENGKA
        </p>
      </div>

      {/* Middle Visual Band: Soft Mint + Slanted Gold Stripe + 3D Character */}
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[#E4F3EA] px-3.5 pt-3.5">
        <div className="relative z-20 max-w-[30mm]">
          <p className="font-display text-[19px] font-extrabold leading-[1.06] tracking-tight text-[#0E6B47]">
            MAKESTA
            <br />
            RAYA<span className="text-[#E4B750]">.</span>
          </p>
          <span className="mt-2.5 inline-block rounded-full bg-[#0E6B47] px-2.5 py-[3px] text-[6.5px] font-bold tracking-wider text-white uppercase leading-none">
            {isPanitia ? 'Panitia' : 'Peserta'} · {participant.gender === 'P' ? 'IPPNU' : 'IPNU'}
          </span>
        </div>

        {/* Slanted Gold Accent Stripe */}
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-y-0 right-0 h-full w-[19mm] pointer-events-none"
        >
          <polygon points="36,0 100,0 100,100 0,100" fill="#E4B750" />
        </svg>

        {/* 3D Character Cutout */}
        <img
          src={portraitSrc}
          alt={participant.gender === 'P' ? 'Karakter muslimah IPPNU' : 'Karakter muslim IPNU'}
          referrerPolicy="no-referrer"
          className="absolute bottom-0 right-0 z-10 h-[44mm] w-[34mm] object-contain object-bottom pointer-events-none"
        />
      </div>

      {/* Bottom Footer: Name, Role/Origin, ID Code + Green QR */}
      <div className="relative flex h-[29mm] shrink-0 flex-col justify-between border-t-[3px] border-[#0E6B47] bg-white px-3.5 pt-2.5 pb-2.5">
        <div className="min-w-0">
          <p className="id-card-name font-display font-bold leading-tight text-[#122922]">
            {participant.name}
          </p>
          <p className="mt-0.5 line-clamp-2 break-words text-[7px] leading-tight text-[#5e726a]">
            {isPanitia
              ? participant.position || 'Panitia Pelaksana'
              : participant.origin || 'Peserta Makesta Raya'}
          </p>
        </div>

        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0 pb-0.5">
            <p className="text-[5.5px] font-medium uppercase tracking-wider text-[#6f827a]">
              ID {isPanitia ? 'Panitia' : 'Peserta'}
            </p>
            <p className="mt-0.5 break-all font-mono text-[8.5px] font-bold text-[#0E6B47] tabular-nums">
              {participant.code}
            </p>
          </div>
          <div className="shrink-0">
            <QRCodeSVG
              value={participant.code}
              size={50}
              fgColor="#0E6B47"
              bgColor="#ffffff"
              level="M"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
