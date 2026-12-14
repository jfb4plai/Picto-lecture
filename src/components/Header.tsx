import { ReactNode } from 'react';

export const Header = ({ children }: { children?: ReactNode }) => (
  <header className="plai-hdr">
    <span className="plai-logo"><img src="/logo.svg" alt="" />Picto<b>Lecture</b></span>
    <img src="/plai-logo.jpg" alt="PLAI" />
    {children}
  </header>
);
