import { useEffect } from "react";
import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import ToastHost from "@/components/ToastHost";
import { ScrollProgressBar } from "@/components/ScrollReveal";
import HomePage from "@/pages/HomePage";
import ExplorePage from "@/pages/ExplorePage";
import WardsPage from "@/pages/WardsPage";
import ReportPage from "@/pages/ReportPage";
import PickupPage from "@/pages/PickupPage";
import RewardsPage from "@/pages/RewardsPage";
import DashboardPage from "@/pages/DashboardPage";
import AdminPage from "@/pages/AdminPage";
import LoginPage from "@/pages/LoginPage";
import RegisterPage from "@/pages/RegisterPage";

function AppShell() {
  const location = useLocation();

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  }, [location.pathname]);

  return (
    <>
      <ScrollProgressBar />
      <Nav />
      <main>
        <div key={location.pathname} className="route-stage">
          <Routes location={location}>
            <Route path="/" element={<HomePage />} />
            <Route path="/explore" element={<ExplorePage />} />
            <Route path="/wards" element={<WardsPage />} />
            <Route path="/report" element={<ReportPage />} />
            <Route path="/pickup" element={<PickupPage />} />
            <Route path="/rewards" element={<RewardsPage />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
          </Routes>
        </div>
      </main>
      <Footer />
      <ToastHost />
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  );
}
