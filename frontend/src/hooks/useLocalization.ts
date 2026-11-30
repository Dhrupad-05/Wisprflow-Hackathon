import { useCallback, useEffect, useRef, useState } from "react";
import { apiGet } from "../services/apiClient";
import { FALLBACK_COPY, type Copy } from "../utils/copy";

export const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "hi", label: "हिन्दी" },
  { code: "bn", label: "বাংলা" },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]["code"];

/**
 * Loads the reviewed prompt pack for the active language and merges it over the
 * built-in fallback. The loader waits for the first pack, never for speech.
 */
export function useLocalization() {
  const [lang, setLang] = useState<LanguageCode>("en");
  const [copy, setCopy] = useState<Copy>(FALLBACK_COPY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const load = useCallback(async (next: LanguageCode) => {
    const request = ++requestRef.current;
    setLoading(true);
    setError(null);
    try {
      const pack = await apiGet<Copy>(`/i18n/${next}.json`, 6000);
      if (request !== requestRef.current) return;
      setCopy({ ...FALLBACK_COPY, ...pack });
    } catch {
      if (request !== requestRef.current) return;
      setCopy(FALLBACK_COPY);
      setError("language");
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(lang);
  }, [lang, load]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLanguage = useCallback((next: LanguageCode) => {
    setLang(next);
  }, []);

  return { lang, copy, loading, error, setLanguage, reload: load };
}
