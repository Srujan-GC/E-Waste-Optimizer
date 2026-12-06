import { Suspense, lazy, useEffect } from "react";
import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import ToastHost from "@/components/ToastHost";
import { EcosystemLoader, MOTION_EASE } from "@/components/MotionPrimitives";
import { ScrollProgressBar } from "@/components/ScrollReveal";
import HomePage from "@/pages/HomePage";

const InteractiveEwasteBackdrop = lazy(
  () => import("@/components/InteractiveEwasteBackdrop")
);
const ExplorePage = lazy(() => import("@/pages/ExplorePage"));
const WardsPage = lazy(() => import("@/pages/WardsPage"));
const ReportPage = lazy(() => import("@/pages/ReportPage"));
const PickupPage = lazy(() => import("@/pages/PickupPage"));
const RewardsPage = lazy(() => import("@/pages/RewardsPage"));
const DashboardPage = lazy(() => import("@/pages/DashboardPage"));
const AdminPage = lazy(() => import("@/pages/AdminPage"));
const LoginPage = lazy(() => import("@/pages/LoginPage"));
const RegisterPage = lazy(() => import("@/pages/RegisterPage"));
const BrandPage = lazy(() => import("@/pages/BrandPage"));

function AppShell() {
  const location = useLocation();

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  }, [location.pathname]);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frameId = 0;
    let activeCard: HTMLElement | null = null;
    let clientX = 0;
    let clientY = 0;

    const flush = () => {
      frameId = 0;
      if (!activeCard) return;
      const rect = activeCard.getBoundingClientRect();
      activeCard.style.setProperty("--mx", `${clientX - rect.left}px`);
      activeCard.style.setProperty("--my", `${clientY - rect.top}px`);
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const target = (e.target as HTMLElement | null)?.closest(
        ".card-interactive, .stat, .ward-card, .dash-kpi"
      ) as HTMLElement | null;
      activeCard = target;
      if (!target) return;
      clientX = e.clientX;
      clientY = e.clientY;
      if (!frameId) {
        frameId = window.requestAnimationFrame(flush);
      }
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      if (frameId) window.cancelAnimationFrame(frameId);
    };
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <Suspense fallback={<div className="ambient-stage" aria-hidden="true" />}>
        <InteractiveEwasteBackdrop pathname={location.pathname} />
      </Suspense>
      <div className="app-content-layer">
        <ScrollProgressBar />
        <Nav />
        <main>
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.24, ease: MOTION_EASE }}
            >
              <Suspense
                fallback={
                  <div className="container" style={{ padding: "84px 0" }}>
                    <EcosystemLoader label="Loading view..." />
                  </div>
                }
              >
                <Routes location={location}>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/explore" element={<ExplorePage />} />
                  <Route path="/wards" element={<WardsPage />} />
                  <Route path="/report" element={<ReportPage />} />
                  <Route path="/pickup" element={<PickupPage />} />
                  <Route path="/rewards" element={<RewardsPage />} />
                  <Route path="/dashboard" element={<DashboardPage />} />
                  <Route path="/analytics" element={<DashboardPage />} />
                  <Route path="/admin" element={<AdminPage />} />
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />
                  <Route path="/brand" element={<BrandPage />} />
                  <Route path="*" element={<HomePage />} />
                </Routes>
              </Suspense>
            </motion.div>
          </AnimatePresence>
        </main>
        <Footer />
        <ToastHost />
      </div>
    </MotionConfig>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  );
}
