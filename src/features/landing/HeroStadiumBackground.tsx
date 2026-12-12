import React from 'react';

export const HeroStadiumBackground: React.FC = () => {
  return (
    <div
      className="absolute inset-0 pointer-events-none select-none overflow-hidden"
      style={{ filter: 'saturate(0.35) contrast(1.04) brightness(0.75)' }}
    >
      <img
        src="/landing/hero-poster.jpg"
        alt=""
        aria-hidden="true"
        className="w-full h-full object-cover object-center lg:object-[68%_center] absolute inset-0"
        loading="eager"
        decoding="async"
      />

      {/* Clean directional scrim for crisp left-aligned headline legibility */}
      <div
        className="absolute inset-0 pointer-events-none block lg:hidden"
        style={{
          background:
            'linear-gradient(to bottom, rgba(10,10,11,0.92) 0%, rgba(10,10,11,0.78) 45%, rgba(10,10,11,0.45) 78%, #0A0A0B 100%)',
        }}
      />
      <div
        className="absolute inset-0 pointer-events-none hidden lg:block"
        style={{
          background:
            'linear-gradient(to right, #0A0A0B 0%, rgba(10,10,11,0.92) 26%, rgba(10,10,11,0.55) 45%, rgba(10,10,11,0.12) 64%, transparent 78%)',
        }}
      />
      <div className="absolute bottom-0 left-0 right-0 h-28 bg-gradient-to-t from-[#0A0A0B] to-transparent pointer-events-none" />
    </div>
  );
};
