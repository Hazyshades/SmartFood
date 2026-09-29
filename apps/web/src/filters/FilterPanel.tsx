import { Check, Filter, MapPin, Search, Store, X } from "lucide-react";
import { Chip, ControlBlock } from "../shared-ui/index.js";
import { toggle } from "./toggle.js";
import type { FilterPanelProps } from "./types.js";

export function FilterPanel({
  cities,
  retailers,
  filters,
  cityId,
  selectedRetailers,
  selectedPreset,
  excludeFlags,
  minProtein,
  q,
  total,
  setCityId,
  setSelectedRetailers,
  setSelectedPreset,
  setExcludeFlags,
  setMinProtein,
  setQ,
  showBrand = false,
  showSearch = false,
  themeControl,
}: FilterPanelProps) {
  return (
    <div className="filter-panel">
      {showBrand ? (
        <div className="brand-row">
          <div className="brand-lockup">
            <span className="brand-mark" aria-hidden="true">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 3.2c3.5 2.8 5.7 5.6 5.7 8.3a5.7 5.7 0 0 1-11.4 0c0-2.7 2.2-5.5 5.7-8.3Z" />
                <path d="M12 17.4V20.8" />
              </svg>
            </span>
            <div>
              <h1>SmartFood</h1>
              <p>{total.toLocaleString("ru-RU")} продуктов</p>
            </div>
          </div>
          {themeControl}
        </div>
      ) : null}

      {showSearch ? (
        <label className="search-box">
          <Search size={18} />
          <input
            aria-label="Поиск по каталогу"
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Название, бренд, состав"
          />
          {q ? (
            <button type="button" onClick={() => setQ("")} aria-label="Очистить поиск">
              <X size={16} />
            </button>
          ) : null}
        </label>
      ) : null}

      <ControlBlock icon={<MapPin size={18} />} title="Город">
        <div className="chip-grid">
          {cities.map((city) => (
            <Chip key={city.id} label={city.name} selected={city.id === cityId} onClick={() => setCityId(city.id)} />
          ))}
        </div>
      </ControlBlock>

      <ControlBlock icon={<Store size={18} />} title="Сети">
        <div className="chip-grid">
          {retailers.map((retailer) => (
            <Chip
              key={retailer.code}
              label={retailer.name}
              selected={selectedRetailers.includes(retailer.code)}
              disabled={!retailer.hasData}
              onClick={() => toggle(selectedRetailers, retailer.code, setSelectedRetailers)}
            />
          ))}
        </div>
      </ControlBlock>

      <ControlBlock icon={<Filter size={18} />} title="Пресеты">
        <div className="chip-grid">
          <Chip label="Все" selected={!selectedPreset} onClick={() => setSelectedPreset("")} />
          {filters.presets.map((preset) => (
            <Chip
              key={preset.slug}
              label={preset.name}
              selected={selectedPreset === preset.slug}
              onClick={() => setSelectedPreset(preset.slug)}
            />
          ))}
        </div>
      </ControlBlock>

      <ControlBlock icon={<Check size={18} />} title="Исключить">
        <div className="flag-list">
          {filters.flags.map((flag) => (
            <label key={flag.key} className="flag-toggle">
              <span>{flag.label}</span>
              <input
                type="checkbox"
                checked={excludeFlags.includes(flag.key)}
                onChange={() => toggle(excludeFlags, flag.key, setExcludeFlags)}
              />
            </label>
          ))}
        </div>
      </ControlBlock>

      <div className="protein-control">
        <div>
          <span className="eyebrow">Белок от</span>
          <strong>{minProtein} г</strong>
        </div>
        <input
          type="range"
          aria-label="Минимальное количество белка на 100 грамм"
          min="0"
          max="60"
          step="5"
          value={minProtein}
          onChange={(event) => setMinProtein(Number(event.target.value))}
        />
      </div>
    </div>
  );
}
