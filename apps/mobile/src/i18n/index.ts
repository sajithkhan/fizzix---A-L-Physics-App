import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en.json';

/**
 * ADR-0018: the app's own text (buttons, instructions, errors) is English for everyone.
 * The student's exam medium (Tamil / Sinhala) only picks the language of learning content
 * (questions, answers, explanations, audio), which comes from the server per medium.
 */
export const UI_LANGUAGE = 'en';
export const resources = { en: { translation: en } } as const;

/** Creates the app's i18n instance. Tests get a fresh one per render through the root layout. */
export function createI18n() {
  const instance = i18next.createInstance();
  void instance.use(initReactI18next).init({
    resources,
    lng: UI_LANGUAGE,
    fallbackLng: false,
    supportedLngs: [UI_LANGUAGE],
    interpolation: { escapeValue: false },
    returnNull: false,
    initAsync: false,
  });
  return instance;
}
