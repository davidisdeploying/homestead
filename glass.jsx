import React, { createContext, useContext, useEffect, useState } from "react";

const paths = {
  overview: "M3 11 12 3l9 8M5 10v11h5v-7h4v7h5V10",
  journey: "M5 4v12a4 4 0 0 0 8 0V8a3 3 0 0 1 6 0v12M2 4h6m8 16h6",
  properties: "m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15",
  scout: "m3 11 18-8-8 18-2-8-8-2Zm8 2 10-10",
  tasks: "m3 6 2 2 4-4m3 2h9M3 13l2 2 4-4m3 2h9M3 20l2 2 4-4m3 2h9",
  money: "M4 19V9m5 10V4m6 15v-7m5 7V7M2 21h20",
  household: "M3 9h18v12H3V9Zm2 0V5h14v4M9 14h6",
  reading: "M12 5C8 2 4 3 2 4v16c4-2 7-1 10 1m0-16c4-3 8-2 10-1v16c-4-2-7-1-10 1V5Z",
  search: "m16 16 5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z",
  filters: "M3 6h18M3 12h18M3 18h18M7 3v6m10 0v6M9 15v6",
  plus: "M12 4v16M4 12h16",
  close: "m6 6 12 12M6 18 18 6",
  sun: "M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z",
  moon: "M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z",
  system: "M3 4h18v13H3V4Zm9 13v4m-5 0h10",
  locate: "M12 2v4m0 12v4M2 12h4m12 0h4M18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z",
  fit: "M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5",
  minus: "M4 12h16",
  arrow: "m5 12 14 0m-6-6 6 6-6 6",
  chevron: "m9 5 7 7-7 7",
  pin: "M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  photo: "M3 4h18v16H3V4Zm0 12 5-5 4 4 3-3 6 6M9 8h.01",
  external: "M14 3h7v7m0-7L10 14M10 3H3v18h18v-7",
  heart: "M20.5 5.5a5 5 0 0 0-7 0L12 7l-1.5-1.5a5 5 0 0 0-7 7L12 21l8.5-8.5a5 5 0 0 0 0-7Z",
  sidebar: "M3 4h18v16H3V4Zm5 0v16",
  check: "m4 12 5 5L20 6",
};

export function GlassIcon({ name, size = 20, ...props }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}><path d={paths[name] || paths.overview} /></svg>;
}

export function useAppearance() {
  const [preference, setPreference] = useState(() => {
    try { const stored = localStorage.getItem("homestead:appearance"); return ["light", "dark", "system"].includes(stored) ? stored : "dark"; } catch { return "dark"; }
  });
  const [systemDark, setSystemDark] = useState(() => window.matchMedia("(prefers-color-scheme: dark)").matches);
  useEffect(() => {
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => setSystemDark(query.matches);
    query.addEventListener("change", update); return () => query.removeEventListener("change", update);
  }, []);
  const theme = preference === "system" ? (systemDark ? "dark" : "light") : preference;
  useEffect(() => {
    try { localStorage.setItem("homestead:appearance", preference); } catch {}
    document.documentElement.style.colorScheme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#101d31" : "#eaf0f7");
  }, [preference, theme]);
  return { preference, setPreference, theme };
}

export function AppearanceControl({ preference, onChange }) {
  return <div className="glass-appearance" role="group" aria-label="Appearance">{["light", "dark", "system"].map((mode) => <button type="button" key={mode} aria-label={`${mode[0].toUpperCase() + mode.slice(1)} appearance`} title={`${mode[0].toUpperCase() + mode.slice(1)} appearance`} aria-pressed={preference === mode} onClick={() => onChange(mode)}><GlassIcon name={mode === "light" ? "sun" : mode === "dark" ? "moon" : "system"} size={17}/><span>{mode[0].toUpperCase() + mode.slice(1)}</span></button>)}</div>;
}

export function useCompactLayout() {
  const [compact, setCompact] = useState(() => window.matchMedia("(max-width: 760px)").matches);
  useEffect(() => { const query = window.matchMedia("(max-width: 760px)"); const update = () => setCompact(query.matches); query.addEventListener("change", update); return () => query.removeEventListener("change", update); }, []);
  return compact;
}

const AppearanceContext = createContext(null);
export function AppearanceProvider({ children }) {
  const appearance = useAppearance();
  return <AppearanceContext.Provider value={appearance}>{children}</AppearanceContext.Provider>;
}
export function useAppearanceContext() { return useContext(AppearanceContext); }
