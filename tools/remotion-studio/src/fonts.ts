import { useEffect, useState } from "react";
import { continueRender, delayRender } from "remotion";

/**
 * Ensures local Vietnamese-capable Cormorant Garamond & Be Vietnam Pro fonts
 * are fully decoded in Chromium before Remotion captures frame 0.
 */
export function useStudioFonts(): boolean {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const handle = delayRender("Loading AnCư local Vietnamese studio fonts");
    let cancelled = false;

    const load = async () => {
      try {
        if (typeof document !== "undefined" && document.fonts) {
          await Promise.all([
            document.fonts.load('600 48px "Cormorant Garamond"', "AnCư Thủ Thiêm Đà Nẵng"),
            document.fonts.load('700 64px "Cormorant Garamond"', "AN CƯ SPATIAL REALTY"),
            document.fonts.load('400 16px "Be Vietnam Pro"', "Phường Quận TP. Hồ Chí Minh"),
            document.fonts.load('500 18px "Be Vietnam Pro"', "Biệt thự căn hộ nhà phố"),
            document.fonts.load('600 22px "Be Vietnam Pro"', "12,5 tỷ · 98 m²"),
            document.fonts.load('700 28px "Be Vietnam Pro"', "NguyenVuHuy 2026–2027"),
          ]);
          await document.fonts.ready;
        }
      } finally {
        if (!cancelled) {
          setReady(true);
          continueRender(handle);
        }
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, []);

  return ready;
}
