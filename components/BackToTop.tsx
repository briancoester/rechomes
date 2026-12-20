"use client";
import { useEffect, useState } from "react";

/** A small round button that appears after scrolling and takes you back to the top of the page. */
export default function BackToTop() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const on = () => setShow(window.scrollY > 500);
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  if (!show) return null;
  return (
    <button type="button" aria-label="Back to top" className="btn"
      style={{ position: "fixed", right: 16, bottom: 16, width: 48, height: 48, minHeight: 48, padding: 0, borderRadius: 24, zIndex: 20, boxShadow: "0 2px 10px rgba(0,0,0,.25)" }}
      onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}>
      <span aria-hidden="true" style={{ fontSize: "1.3rem", lineHeight: 1 }}>↑</span>
    </button>
  );
}
