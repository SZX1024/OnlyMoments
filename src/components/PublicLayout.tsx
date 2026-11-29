import { Plus } from "lucide-react";
import { Link, Navigate, Outlet } from "react-router-dom";
import { useSite } from "../lib/site";
import { BackToTop } from "./BackToTop";
import { Banner } from "./Banner";
import { Footer } from "./Footer";
import { Navbar } from "./Navbar";
import { Sidebar } from "./Sidebar";

export function PublicLayout() {
  const { site, loading } = useSite();

  if (!loading && !site.initialized) {
    return <Navigate to="/setup" replace />;
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <Banner />

      <div className="mx-auto w-full max-w-(--page-width) px-0 md:px-4 mt-3 md:mt-4 flex-1 grid grid-cols-1 lg:grid-cols-[17.5rem_minmax(0,1fr)] gap-4 items-start">
        {/* Sidebar: below main on mobile, left on desktop */}
        <div className="order-2 lg:order-1 px-2 md:px-0">
          <Sidebar />
        </div>

        {/* Main Column */}
        <main className="order-1 lg:order-2 min-w-0 px-2 md:px-0">
          <Outlet />
          <Footer />
        </main>
      </div>

      {site.isAdmin && (
        <Link
          to="/admin"
          className="lg:hidden fixed right-4 bottom-6 z-30 h-12 w-12 rounded-2xl bg-(--primary) text-white shadow-lg flex items-center justify-center active:scale-95 transition safe-bottom"
          aria-label="发布新瞬间"
          title="发布新瞬间"
        >
          <Plus className="w-6 h-6" />
        </Link>
      )}

      <BackToTop offsetForFab={site.isAdmin} />
    </div>
  );
}
