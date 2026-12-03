import { BrowserRouter, Route, Routes } from "react-router-dom";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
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

export default function App() {
  return (
    <BrowserRouter>
      <Nav />
      <main>
        <Routes>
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
      </main>
      <Footer />
    </BrowserRouter>
  );
}
