import { useEffect, useState } from 'react'
import { FileText, Loader2, Plus, Save, SlidersHorizontal, Trash2, Truck } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useLanguage } from '../../context/LanguageContext'
import { getErrorMessage, supabase } from '../../lib/supabase'
import {
  CUSTOM_FIELD_TYPES,
  FORM_FIELDS,
  PRINT_OPTIONS,
  resolveOrderConfig,
  sanitizeCustomFields,
} from '../../lib/orderConfig'

function Switch({ checked, onChange, label, disabled = false }) {
  return (
    <label
      className={`flex items-center justify-between gap-3 rounded-lg border border-neutral-800/80 bg-[#111111] px-3 py-2 text-xs text-neutral-200 ${
        disabled ? 'opacity-60' : 'cursor-pointer hover:border-neutral-700'
      }`}
    >
      <span>{label}</span>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 accent-[#FFD600]"
      />
    </label>
  )
}

export function OrderTemplateSettings() {
  const { settings, isAdmin, refreshProfileAndSettings } = useAuth()
  const toast = useToast()
  const { t } = useLanguage()

  const [config, setConfig] = useState(() => resolveOrderConfig(settings))
  const [printTab, setPrintTab] = useState('invoice')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setConfig(resolveOrderConfig(settings))
  }, [settings])

  if (!isAdmin) return null

  const setFormField = (key, value) =>
    setConfig((prev) => ({ ...prev, form: { ...prev.form, [key]: value } }))

  const setPrintOption = (key, value) =>
    setConfig((prev) => ({
      ...prev,
      print: { ...prev.print, [printTab]: { ...prev.print[printTab], [key]: value } },
    }))

  const addCustomField = () =>
    setConfig((prev) => ({
      ...prev,
      custom_fields: [
        ...prev.custom_fields,
        {
          id: `cf_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
          label: '',
          type: 'text',
          required: false,
          print_invoice: true,
          print_waybill: true,
        },
      ],
    }))

  const updateCustomField = (id, patch) =>
    setConfig((prev) => ({
      ...prev,
      custom_fields: prev.custom_fields.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    }))

  const removeCustomField = (id) =>
    setConfig((prev) => ({
      ...prev,
      custom_fields: prev.custom_fields.filter((f) => f.id !== id),
    }))

  const handleSave = async () => {
    if (config.custom_fields.some((f) => !f.label.trim())) {
      toast.error(t('orderConfig.saveError'), t('orderConfig.emptyLabelError'))
      return
    }
    setSaving(true)
    try {
      const payload = { ...config, custom_fields: sanitizeCustomFields(config.custom_fields) }
      const { error } = await supabase
        .from('store_settings')
        .update({ order_config: payload })
        .eq('id', 1)
      if (error) throw error
      await refreshProfileAndSettings()
      toast.success(t('orderConfig.saved'), t('orderConfig.savedDesc'))
    } catch (err) {
      toast.error(t('orderConfig.saveError'), getErrorMessage(err, t))
    } finally {
      setSaving(false)
    }
  }

  const printCfg = config.print[printTab]

  return (
    <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-6 space-y-8">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFD600]/10 text-[#FFD600]">
          <SlidersHorizontal className="h-4 w-4" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-white">{t('orderConfig.title')}</h2>
          <p className="text-xs text-neutral-400">{t('orderConfig.subtitle')}</p>
        </div>
      </div>

      {/* 1. Order form fields */}
      <section className="space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-white">{t('orderConfig.formTitle')}</h3>
          <p className="text-xs text-neutral-400">{t('orderConfig.formHint')}</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {FORM_FIELDS.map((key) => (
            <Switch
              key={key}
              checked={config.form[key]}
              onChange={(v) => setFormField(key, v)}
              label={t(`orderConfig.field_${key}`)}
            />
          ))}
        </div>
      </section>

      {/* 2. Custom fields */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">{t('orderConfig.customTitle')}</h3>
            <p className="text-xs text-neutral-400">{t('orderConfig.customHint')}</p>
          </div>
          <button
            type="button"
            onClick={addCustomField}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#FFD600]/40 bg-[#FFD600]/10 px-3 py-2 text-xs font-semibold text-[#FFD600] hover:bg-[#FFD600]/20"
          >
            <Plus className="h-3.5 w-3.5" />
            {t('orderConfig.addField')}
          </button>
        </div>

        {config.custom_fields.length === 0 ? (
          <p className="rounded-xl border border-dashed border-neutral-800 px-4 py-5 text-center text-xs text-neutral-500">
            {t('orderConfig.noCustomFields')}
          </p>
        ) : (
          <div className="space-y-2.5">
            {config.custom_fields.map((f) => (
              <div
                key={f.id}
                className="flex flex-col gap-3 rounded-xl border border-neutral-800 bg-[#111111] p-3 lg:flex-row lg:items-center"
              >
                <input
                  type="text"
                  value={f.label}
                  onChange={(e) => updateCustomField(f.id, { label: e.target.value })}
                  placeholder={t('orderConfig.labelPlaceholder')}
                  className="min-w-0 flex-1 rounded-lg border border-neutral-700 bg-[#1C1C1C] px-3 py-2 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
                />
                <select
                  value={f.type}
                  onChange={(e) => updateCustomField(f.id, { type: e.target.value })}
                  className="rounded-lg border border-neutral-700 bg-[#1C1C1C] px-3 py-2 text-xs text-white outline-none focus:border-[#FFD600]"
                >
                  {CUSTOM_FIELD_TYPES.map((tp) => (
                    <option key={tp} value={tp}>
                      {t(`orderConfig.type_${tp}`)}
                    </option>
                  ))}
                </select>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-neutral-300">
                  <label className="flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={f.required}
                      onChange={(e) => updateCustomField(f.id, { required: e.target.checked })}
                      className="h-3.5 w-3.5 accent-[#FFD600]"
                    />
                    {t('orderConfig.required')}
                  </label>
                  <label className="flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={f.print_invoice}
                      onChange={(e) => updateCustomField(f.id, { print_invoice: e.target.checked })}
                      className="h-3.5 w-3.5 accent-[#FFD600]"
                    />
                    {t('orderConfig.onInvoice')}
                  </label>
                  <label className="flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={f.print_waybill}
                      onChange={(e) => updateCustomField(f.id, { print_waybill: e.target.checked })}
                      className="h-3.5 w-3.5 accent-[#FFD600]"
                    />
                    {t('orderConfig.onWaybill')}
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() => removeCustomField(f.id)}
                  title={t('orderConfig.removeField')}
                  aria-label={t('orderConfig.removeField')}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-red-500/45 bg-red-500/15 text-red-400 hover:bg-red-500/25"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. Printed documents */}
      <section className="space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-white">{t('orderConfig.printTitle')}</h3>
          <p className="text-xs text-neutral-400">{t('orderConfig.printHint')}</p>
        </div>

        <div className="inline-flex rounded-xl border border-neutral-800 bg-[#111111] p-1">
          {[
            { key: 'invoice', icon: FileText },
            { key: 'waybill', icon: Truck },
          ].map(({ key, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setPrintTab(key)}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                printTab === key ? 'bg-[#FFD600] text-[#111111]' : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t(`orderConfig.tab_${key}`)}
            </button>
          ))}
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {PRINT_OPTIONS.map((key) => (
            <Switch
              key={key}
              checked={Boolean(printCfg[key])}
              onChange={(v) => setPrintOption(key, v)}
              label={t(`orderConfig.opt_${key}`)}
            />
          ))}
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-neutral-300">
            {t('orderConfig.footerLabel')}
          </label>
          <textarea
            rows={2}
            value={printCfg.footer_text}
            onChange={(e) => setPrintOption('footer_text', e.target.value)}
            placeholder={t('orderConfig.footerPlaceholder')}
            className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
          />
        </div>
      </section>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-[#FFD600] px-5 py-2.5 text-sm font-bold text-[#111111] transition-colors hover:bg-[#e6c000] disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {t('orderConfig.save')}
        </button>
      </div>
    </div>
  )
}
