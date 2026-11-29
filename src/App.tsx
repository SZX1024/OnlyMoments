import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { PublicLayout } from "./components/PublicLayout";
import { PwaProvider } from "./lib/pwa";
import { SiteProvider } from "./lib/site";
import { ThemeProvider } from "./lib/theme";
import { ArchivePage } from "./pages/ArchivePage";
import { FeedPage } from "./pages/FeedPage";
import { MomentDetailPage } from "./pages/MomentDetailPage";
import { SetupPage } from "./pages/SetupPage";
import { AdminBackupPage } from "./pages/admin/AdminBackupPage";
import { AdminCommentsPage } from "./pages/admin/AdminCommentsPage";
import { AdminLayout } from "./pages/admin/AdminLayout";
import { AdminLoginPage } from "./pages/admin/AdminLoginPage";
import { AdminMediaPage } from "./pages/admin/AdminMediaPage";
import { AdminMomentsPage } from "./pages/admin/AdminMomentsPage";
import { AdminSettingsPage } from "./pages/admin/AdminSettingsPage";

export function App() {
  return (
    <ThemeProvider>
      <PwaProvider>
        <SiteProvider>
          <BrowserRouter>
            <Routes>
              <Route element={<PublicLayout />}>
                <Route path="/" element={<FeedPage />} />
                <Route path="/tag/:tag" element={<FeedPage />} />
                <Route path="/m/:id" element={<MomentDetailPage />} />
                <Route path="/archive" element={<ArchivePage />} />
              </Route>

              <Route path="/setup" element={<SetupPage />} />
              <Route path="/admin/login" element={<AdminLoginPage />} />
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<AdminMomentsPage />} />
                <Route path="comments" element={<AdminCommentsPage />} />
                <Route path="media" element={<AdminMediaPage />} />
                <Route path="settings" element={<AdminSettingsPage />} />
                <Route path="backup" element={<AdminBackupPage />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </SiteProvider>
      </PwaProvider>
    </ThemeProvider>
  );
}
export default App;
