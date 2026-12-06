import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { config } from "@/config";

export default function Nav({ solid = false, cta = true }: { solid?: boolean; cta?: boolean }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 30);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <nav className={`nav ${solid ? "solid" : ""} ${scrolled ? "scrolled" : ""}`}>
      <div className="wrap">
        <Link className="logo" to="/">{config.agencyName}<span className="dot" /></Link>
        {cta && <a className="btn btn-signal btn-sm" href="/#kontakt">Kostenloser Entwurf</a>}
      </div>
    </nav>
  );
}
