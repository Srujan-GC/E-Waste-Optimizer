import { Suspense, lazy, useEffect } from "react";
import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import ToastHost from "@/components/ToastHost";
import { AuthProvider } from "@/components/AuthContext";
import { ProtectedRoute, PublicOnlyRoute } from "@/components/ProtectedRoute";
import { EcosystemLoader, MOTION_EASE } from "@/components/MotionPrimitives";
import { ScrollProgressBar } from "@/components/ScrollReveal";
import { GoogleMapsProvider, useGoogleMapsStatus } from "@/components/GoogleMapsContext";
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
const AuthCallbackPage = lazy(() => import("@/pages/AuthCallbackPage"));
const ResetPasswordPage = lazy(() => import("@/pages/ResetPasswordPage"));
const ProfilePage = lazy(() => import("@/pages/ProfilePage"));
const MyPickupsPage = lazy(() => import("@/pages/MyPickupsPage"));
const BrandPage = lazy(() => import("@/pages/BrandPage"));
const PrivacyPolicyPage = lazy(() => import("@/pages/PrivacyPolicyPage"));
const TermsConditionsPage = lazy(() => import("@/pages/TermsConditionsPage"));
const AboutUsPage = lazy(() => import("@/pages/AboutUsPage"));
const ContactUsPage = lazy(() => import("@/pages/ContactUsPage"));

const ROUTE_TITLES: Record<string, string> = {
  "/": "E-Waste Optimizer | Find. Recycle. Make a Difference.",
  "/explore": "Explore Recycling Map | E-Waste Optimizer",
  "/wards": "Bengaluru Wards | E-Waste Optimizer",
  "/report": "Report E-Waste Bin | E-Waste Optimizer",
  "/pickup": "Schedule Pickup | E-Waste Optimizer",
  "/my-pickups": "My Pickups | E-Waste Optimizer",
  "/rewards": "Eco Rewards & Leaderboard | E-Waste Optimizer",
  "/dashboard": "Data Dashboard | E-Waste Optimizer",
  "/analytics": "Data Dashboard | E-Waste Optimizer",
  "/profile": "My Profile & Account | E-Waste Optimizer",
  "/admin": "Admin Console | E-Waste Optimizer",
  "/login": "Sign In | E-Waste Optimizer",
  "/register": "Create Account | E-Waste Optimizer",
  "/auth/callback": "Completing Sign-In | E-Waste Optimizer",
  "/reset-password": "Reset Password | E-Waste Optimizer",
  "/brand": "Brand Identity | E-Waste Optimizer",
  "/privacy": "Privacy Policy | E-Waste Optimizer",
  "/terms": "Terms and Conditions | E-Waste Optimizer",
  "/about": "About Us | E-Waste Optimizer",
  "/contact": "Contact Us | E-Waste Optimizer",
};

function QuotaWarningBanner() {
  const { quotaExceeded } = useGoogleMapsStatus();
  if (!quotaExceeded) return null;

  return (
    <div
      role="status"
      className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm"
    >
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{" "}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 hover:text-amber-800"
        >
          maps developer site
        </a>{" "}
        for instructions to update your account.
      </span>
    </div>
  );
}

function AppShell() {
  const location = useLocation();

  useEffect(() => {
    document.title =
      ROUTE_TITLES[location.pathname] ?? "E-Waste Optimizer | Find. Recycle. Make a Difference.";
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
        <QuotaWarningBanner />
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
                    <EcosystemLoader label="Loading E-Waste Optimizer…" />
                  </div>
                }
              >
                <Routes location={location}>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/explore" element={<ExplorePage />} />
                  <Route path="/wards" element={<WardsPage />} />
                  <Route path="/report" element={<ReportPage />} />
                  <Route path="/pickup" element={<PickupPage />} />
                  <Route path="/brand" element={<BrandPage />} />
                  <Route path="/privacy" element={<PrivacyPolicyPage />} />
                  <Route path="/terms" element={<TermsConditionsPage />} />
                  <Route path="/about" element={<AboutUsPage />} />
                  <Route path="/contact" element={<ContactUsPage />} />

                  <Route
                    path="/rewards"
                    element={
                      <ProtectedRoute>
                        <RewardsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/dashboard"
                    element={
                      <ProtectedRoute>
                        <DashboardPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/analytics"
                    element={
                      <ProtectedRoute>
                        <DashboardPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/profile"
                    element={
                      <ProtectedRoute>
                        <ProfilePage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/my-pickups"
                    element={
                      <ProtectedRoute>
                        <MyPickupsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin"
                    element={
                      <ProtectedRoute requireRole="ADMIN">
                        <AdminPage />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/login"
                    element={
                      <PublicOnlyRoute>
                        <LoginPage />
                      </PublicOnlyRoute>
                    }
                  />
                  <Route
                    path="/register"
                    element={
                      <PublicOnlyRoute>
                        <RegisterPage />
                      </PublicOnlyRoute>
                    }
                  />
                  <Route path="/auth/callback" element={<AuthCallbackPage />} />
                  <Route path="/reset-password" element={<ResetPasswordPage />} />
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
      <AuthProvider>
        <GoogleMapsProvider>
          <AppShell />
        </GoogleMapsProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
