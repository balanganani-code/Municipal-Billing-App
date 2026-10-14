import React, { Component, type ReactNode, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AppProvider } from "./context";
import "../views/styles.css";

const AzureWorkspace = lazy(() => import("../views/AzureWorkspace"));
const azureMode = import.meta.env.VITE_DATA_PROVIDER === "azure";
const Public = lazy(() => import("../views/Public"));
const Workspace = lazy(() => import("../views/Workspace"));
export class ErrorBoundary extends Component<
  { children: ReactNode },
  { error: boolean }
> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    return this.state.error ? (
      <main className="public-section">
        <h1>Something went wrong</h1>
        <p>
          Your saved account records have not been cleared. Reload the page to
          try again.
        </p>
        <button className="primary" onClick={() => location.reload()}>
          Reload platform
        </button>
        <a href="/">Back to home</a>
      </main>
    ) : (
      this.props.children
    );
  }
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <ErrorBoundary>
        {azureMode ? (
          <Suspense
            fallback={<div className="skeleton">Loading CoJ Billing…</div>}
          >
            <AzureWorkspace />
          </Suspense>
        ) : (
          <AppProvider>
            <Suspense
              fallback={<div className="skeleton">Loading CoJ Billing…</div>}
            >
              <Routes>
                <Route path="/app/*" element={<Workspace />} />
                <Route path="/*" element={<Public />} />
              </Routes>
            </Suspense>
          </AppProvider>
        )}
      </ErrorBoundary>
    </BrowserRouter>
  </React.StrictMode>,
);
