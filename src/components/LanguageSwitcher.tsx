import { useTranslation } from 'react-i18next';
import { SUPPORTED_LOCALES, type Locale } from '@/i18n';
import { configDb } from '@/persistence/config-db';

/**
 * Language picker. Persists the choice to Dexie (`preferences` table)
 * so reloads keep the user's selection. Default detection lives in
 * `i18n/index.ts` and falls back to TR.
 */
export function LanguageSwitcher(): JSX.Element {
  const { t, i18n } = useTranslation();

  const onChange = (locale: Locale): void => {
    void i18n.changeLanguage(locale);
    void configDb.preferences.put({ key: 'locale', value: locale });
  };

  return (
    <div className="flex items-center gap-2 px-1">
      <label
        className="text-[11px] uppercase tracking-wide font-semibold"
        style={{ color: 'var(--color-muted)' }}
        htmlFor="lang-select"
      >
        {t('language.label')}
      </label>
      <select
        id="lang-select"
        value={i18n.language.startsWith('en') ? 'en' : 'tr'}
        onChange={(e) => onChange(e.target.value as Locale)}
        className="text-xs rounded border px-2 py-1"
        style={{
          background: 'var(--color-surface)',
          color: 'var(--color-fg)',
          borderColor: 'var(--color-border)',
        }}
      >
        {SUPPORTED_LOCALES.map((loc) => (
          <option key={loc} value={loc}>
            {t(`language.${loc}`)}
          </option>
        ))}
      </select>
    </div>
  );
}
