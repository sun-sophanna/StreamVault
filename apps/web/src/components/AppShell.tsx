import { Outlet } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Navbar } from "./Navbar";

export function AppShell() {
  const { t } = useTranslation("common");
  return (
    <div className="min-h-screen bg-[#09090d] text-white">
      <Navbar />
      <Outlet />
      <footer className="border-t border-white/10 px-5 py-8 text-center text-sm text-zinc-500">
        {t("footer")}
      </footer>
    </div>
  );
}
