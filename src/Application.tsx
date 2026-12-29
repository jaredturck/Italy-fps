import { Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import ArchitecturePage from "./views/ArchitecturePage";
import HomePage from "./views/HomePage";
import MapPage from "./views/MapPage";

export default function Application() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="map" element={<MapPage />} />
        <Route path="architecture" element={<ArchitecturePage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
