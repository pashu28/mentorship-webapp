import { Outlet, useLocation } from "react-router-dom";

// package.json holds "2.1.0"; the app shows "v2.1".
const VERSION = `v${__APP_VERSION__.split(".").slice(0, 2).join(".")}`;

export function AppVersion({ className = "" }: { className?: string }) {
  return (
    <span
      className={`text-[11px] leading-4 whitespace-nowrap select-none ${className}`}
      aria-label={`App version ${VERSION.slice(1)}`}
      role="note"
    >
      {VERSION}
    </span>
  );
}

const DEFAULT_PLACEMENT = "bottom-2 left-3 text-[var(--text-secondary)]";

// Pages with a dark background need a lighter color.
const PLACEMENT: Record<string, string> = {
  "/": "bottom-2 left-3 text-[var(--text-secondary)] lg:text-white/60",
  "/video-room": "bottom-2 left-3 text-white/60",
};

/** Layout for pages without the sidebar. Sidebar pages show the version in AppLayout. */
export function FloatingVersionLayout() {
  const { pathname } = useLocation();
  return (
    <>
      <Outlet />
      <AppVersion
        className={`fixed z-20 pointer-events-none ${PLACEMENT[pathname] ?? DEFAULT_PLACEMENT}`}
      />
    </>
  );
}
