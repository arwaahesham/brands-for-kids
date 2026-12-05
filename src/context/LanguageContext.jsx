import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { TRANSLATIONS } from '../i18n/translations'

const STORAGE_KEY = 'bfk_language'

const LanguageContext = createContext(null)

function resolveStoredLanguage() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved === 'ar' ? 'ar' : 'en'
  } catch {
    return 'en'
  }
}

function getNestedValue(obj, path) {
  return path.split('.').reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : undefined), obj)
}

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(resolveStoredLanguage)

  const dir = language === 'ar' ? 'rtl' : 'ltr'
  const isRTL = language === 'ar'

  useEffect(() => {
    document.documentElement.lang = language
    document.documentElement.dir = dir
    try {
      localStorage.setItem(STORAGE_KEY, language)
    } catch {
      // ignore storage errors
    }
  }, [language, dir])

  const setLanguage = useCallback((nextLang) => {
    setLanguageState(nextLang === 'ar' ? 'ar' : 'en')
  }, [])

  const t = useCallback(
    (key, vars = null) => {
      const dict = TRANSLATIONS[language] || TRANSLATIONS.en
      let str = getNestedValue(dict, key)
      if (str === undefined) {
        str = getNestedValue(TRANSLATIONS.en, key)
      }
      if (typeof str !== 'string') return key
      if (!vars) return str
      return str.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : `{${k}}`))
    },
    [language]
  )

  return (
    <LanguageContext.Provider value={{ language, dir, isRTL, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  )
}

export function useLanguage() {
  const ctx = useContext(LanguageContext)
  if (!ctx) throw new Error('useLanguage must be used within a LanguageProvider')
  return ctx
}
