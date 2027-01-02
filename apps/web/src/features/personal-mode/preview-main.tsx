import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "../../i18n";
import "../../styles.css";
import { PersonalPreviewPage } from "./PersonalPreviewPage";

if (!import.meta.env.DEV) throw new Error("Personal Mode preview is available only during development");

const root = document.getElementById("root");
if (!root) throw new Error("Root element is missing");
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } });
ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <PersonalPreviewPage />
    </QueryClientProvider>
  </React.StrictMode>,
);
