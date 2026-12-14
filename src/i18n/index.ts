import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { resources } from './translations';

const savedLang = typeof window !== 'undefined' ? localStorage.getItem('commuteshare_lang') || 'en' : 'en';

i18n.use(initReactI18next).init({
  resources,
  lng: ['en', 'kn', 'hi', 'ta', 'te'].includes(savedLang) ? savedLang : 'en',
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
});

export default i18n;
