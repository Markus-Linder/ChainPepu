import { BrowserRouter, Route, Routes } from "react-router-dom";
import Index from "./pages/Index";
import Bestellen from "./pages/Bestellen";
import Legal from "./pages/Legal";
import NotFound from "./pages/NotFound";
import Admin from "./pages/admin/Admin";
import Briefe from "./pages/admin/Briefe";

const App = () => (
  <BrowserRouter>
    <Routes>
      <Route path="/" element={<Index />} />
      <Route path="/bestellen" element={<Bestellen />} />
      <Route path="/impressum" element={<Legal title="Impressum" />} />
      <Route path="/datenschutz" element={<Legal title="Datenschutzerklärung" />} />
      <Route path="/agb" element={<Legal title="Allgemeine Geschäftsbedingungen" />} />
      <Route path="/admin" element={<Admin />} />
      <Route path="/admin/briefe" element={<Briefe />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  </BrowserRouter>
);

export default App;
