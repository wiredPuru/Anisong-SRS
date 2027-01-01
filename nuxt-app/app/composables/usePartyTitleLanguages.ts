import { titleLanguages, type TitleLanguage } from "~/utils/partySongInfo";

const KEY = "gaqSrs:partyTitleLanguages";

export function usePartyTitleLanguages() {
  const languages = useState("party-title-languages", () => titleLanguages(null));
  onMounted(() => {
    try {
      languages.value = titleLanguages(localStorage.getItem(KEY));
    } catch { /* Keep the in-memory preference when storage is blocked. */ }
  });

  function toggleLanguage(language: TitleLanguage) {
    const current = languages.value;
    const next = current.includes(language) ? current.filter((entry) => entry !== language) : [...current, language];
    if (!next.length) return;
    languages.value = next;
    try {
      localStorage.setItem(KEY, next.join(","));
    } catch { /* Still applies for this session. */ }
  }

  return { languages, toggleLanguage };
}
