import { create } from 'zustand';
import en from './en.json';
import ne from './ne.json';
import { AppLanguage } from '../types';

interface I18nState {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  toggleLanguage: () => void;
}

export const useI18nStore = create<I18nState>((set) => ({
  language: 'en',
  setLanguage: (language) => set({ language }),
  toggleLanguage: () =>
    set((state) => ({ language: state.language === 'en' ? 'ne' : 'en' })),
}));

const translations = {
  en: en as Record<string, string>,
  ne: ne as Record<string, string>,
};

export function useT() {
  const { language, setLanguage, toggleLanguage } = useI18nStore();

  const t = (key: string, params?: Record<string, string | number>): string => {
    const dict = translations[language] || translations.en;
    let resolvedKey = key;
    if (params && typeof params.count === 'number') {
      const rule = new Intl.PluralRules(language === 'ne' ? 'ne' : 'en').select(params.count);
      const pluralKey = `${key}_${rule}`;
      if (dict[pluralKey] || translations.en[pluralKey]) {
        resolvedKey = pluralKey;
      } else if (dict[`${key}_other`] || translations.en[`${key}_other`]) {
        resolvedKey = `${key}_other`;
      }
    }

    let str = dict[resolvedKey] ?? translations.en[resolvedKey] ?? key;
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        str = str.replace(new RegExp(`\\{\\{${k}\\}\\}`, 'g'), String(v));
      }
    }
    return str;
  };

  return {
    t,
    language,
    setLanguage,
    toggleLanguage,
  };
}
