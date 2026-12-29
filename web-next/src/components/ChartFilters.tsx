"use client";

import type { ActiviteRef, ChartFilters } from "../types/charts";
import { TYPES_GRAPHIQUES } from "../types/charts";
import ReactSelect from "react-select";

type Props = {
  filters: ChartFilters;
  activites: ActiviteRef[];
  onChange: (next: ChartFilters) => void;
  onApply: () => void;
  t: (key: string) => string;
  loading?: boolean;
};

export function ChartFiltersBar({ filters, activites, onChange, onApply, t, loading = false }: Props) {
  function toggleType(id: string) {
    const current = filters.types_graphiques ?? [];
    const next = current.includes(id) ? current.filter((t) => t !== id) : [...current, id];
    onChange({ ...filters, types_graphiques: next });
  }

  const types = filters.types_graphiques ?? [];

  return (
    <div className="chart-filters">
      <div className="chart-filters-row">
        <div className="chart-filter-group">
          <label className="chart-filter-label">{t("period").toUpperCase()}</label>
          <div className="chart-filter-dates">
            <input
              type="date"
              value={filters.debut}
              onChange={(e) => onChange({ ...filters, debut: e.target.value })}
            />
            <span>→</span>
            <input
              type="date"
              value={filters.fin}
              onChange={(e) => onChange({ ...filters, fin: e.target.value })}
            />
          </div>
        </div>

        <div className="chart-filter-group">
          <label className="chart-filter-label">{t("granularity").toUpperCase()}</label>
          <div className="chip-row">
            {(["jour", "semaine", "mois"] as const).map((g) => (
              <button
                key={g}
                type="button"
                className={`chip ${filters.granularite === g ? "active" : ""}`}
                onClick={() => onChange({ ...filters, granularite: g })}
              >
                {t(g)}
              </button>
            ))}
          </div>
        </div>

        <div className="chart-filter-group">
          <label className="chart-filter-label">{t("activity").toUpperCase()}</label>
          <ReactSelect
            className="chart-filter-multiselect koue-multi-select"
            classNamePrefix="koue-select"
            isMulti
            isLoading={loading}
            isClearable
            closeMenuOnSelect={false}
            hideSelectedOptions={false}
            placeholder={t("allActivities")}
            noOptionsMessage={() => loading ? t("loadingData") : t("noResults")}
            loadingMessage={() => t("loadingData")}
            options={activites.map((a) => ({ value: String(a.id), label: a.nom }))}
            value={activites.filter((a) => filters.activite_id.includes(String(a.id))).map((a) => ({ value: String(a.id), label: a.nom }))}
            onChange={(items) => onChange({ ...filters, activite_id: items.map((item) => item.value) })}
          />
        </div>

        <div className="chart-filter-group">
          <label className="chart-filter-label">{t("transactionType").toUpperCase()}</label>
          <div className="chip-row">
            {(["", "revenu", "decaissement"] as const).map((txType) => (
              <button
                key={txType || "all"}
                type="button"
                className={`chip ${(txType ? filters.type_transaction.length === 0 || filters.type_transaction.includes(txType) : filters.type_transaction.length === 0) ? "active" : ""}`}
                onClick={() => {
                  if (!txType) return onChange({ ...filters, type_transaction: [] });
                  const current = filters.type_transaction;
                  const next = current.includes(txType) ? current.filter((type) => type !== txType) : [...current, txType];
                  onChange({ ...filters, type_transaction: next });
                }}
              >
                {t(txType === "" ? "all" : txType === "revenu" ? "income" : "expenses")}
              </button>
            ))}
          </div>
        </div>

        <button className="btn primary chart-filter-apply" type="button" onClick={onApply}>
          {t("apply")}
        </button>
      </div>

      <div className="chart-filter-group chart-filter-types">
        <label className="chart-filter-label">
          {t("displayedGraphs").toUpperCase()}
          {types.length > 0 && (
            <button
              type="button"
              className="chart-filter-clear"
              onClick={() => onChange({ ...filters, types_graphiques: undefined })}
            >
              Vider
            </button>
          )}
        </label>
        <div className="chip-row flex-wrap">
          {TYPES_GRAPHIQUES.map((typeObj) => {
            let translated = t(typeObj.id);
            if (translated === typeObj.id) {
              if (typeObj.id === "evolution_financiere") translated = t("financialEvolution");
              if (typeObj.id === "repartition_activites") translated = t("activityDistribution");
              if (typeObj.id === "resultat_activites") translated = t("resultByActivity");
              if (typeObj.id === "repartition_categories") translated = t("categories");
              if (typeObj.id === "echeances_statut") translated = t("deadlines");
              if (typeObj.id === "inventaire_activite") translated = t("inventory");
              if (typeObj.id === "modes_paiement") translated = t("paymentMethods");
              if (typeObj.id === "recouvrement_echeances") translated = t("recovery");
            }
            return (
            <button
              key={typeObj.id}
              type="button"
              className={`chip chip-type ${types.length === 0 || types.includes(typeObj.id) ? "active" : ""}`}
              onClick={() => toggleType(typeObj.id)}
            >
              <span>{typeObj.icon}</span>
              {translated}
            </button>
          )})}
        </div>
      </div>
    </div>
  );
}

export { defaultChartFilters, filtersToQuery } from "../types/charts";
