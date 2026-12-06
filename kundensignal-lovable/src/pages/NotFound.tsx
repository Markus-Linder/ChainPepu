import { Link } from "react-router-dom";
import Nav from "@/components/Nav";
import { config } from "@/config";

export default function NotFound() {
  return (
    <>
      <Nav solid cta={false} />
      <main className="legal text-center">
        <h1>Seite nicht gefunden</h1>
        <p className="lead mx-auto">Diese Seite gibt es nicht (mehr). Entwürfe werden nach {config.previewDays} Tagen gelöscht.</p>
        <Link className="btn btn-signal mt-6" to="/">Zur Startseite</Link>
      </main>
    </>
  );
}
