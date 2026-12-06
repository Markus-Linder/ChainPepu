import { Link } from "react-router-dom";
import { config } from "@/config";

export default function Footer() {
  return (
    <footer className="py-12 text-muted text-[.95rem]">
      <div className="wrap flex flex-wrap justify-between gap-4">
        <span>© {new Date().getFullYear()} {config.agencyName} · Websites & Apps für {config.regions.join(" und ")}</span>
        <span className="flex gap-5">
          <Link to="/impressum">Impressum</Link>
          <Link to="/datenschutz">Datenschutz</Link>
          <Link to="/agb">AGB</Link>
        </span>
      </div>
    </footer>
  );
}
