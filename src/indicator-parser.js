const supportedExtensions = /\.(xlsx|xlsm|xls|csv)$/i;
const monthNames = new Set([
  "jan", "janeiro", "fev", "fevereiro", "mar", "marco", "abr", "abril",
  "mai", "maio", "jun", "junho", "jul", "julho", "ago", "agosto", "set",
  "setembro", "out", "outubro", "nov", "novembro", "dez", "dezembro",
]);

function normalizeText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function parseNumber(value) {
  const text = String(value || "").trim();
  if (!text || /^#|^(n\.?a\.?|ok|revisar|pendente)$/i.test(text)) return null;

  const isPercent = text.includes("%");
  let numeric = text.replace(/%/g, "").replace(/\s/g, "");
  if (numeric.includes(",")) {
    numeric = numeric.replace(/\./g, "").replace(",", ".");
  } else if (/^-?\d{1,3}(?:\.\d{3})+$/.test(numeric)) {
    numeric = numeric.replace(/\./g, "");
  }

  const result = Number(numeric);
  return Number.isFinite(result) ? { value: result, isPercent } : null;
}

function firstValueIndex(row) {
  return row.findIndex((cell) => String(cell).trim());
}

function isMonthHeader(row) {
  const index = firstValueIndex(row);
  return (
    ["mes", "competencia", "periodo"].includes(normalizeText(row[index])) &&
    row.filter((cell) => String(cell).trim()).length >= 3
  );
}

function isMonth(value) {
  return monthNames.has(normalizeText(value).replace(/\.$/, "").split(/[ /-]/)[0]);
}

function extractMonthlyDashboard(rows, sheetName) {
  const headerIndex = rows.findIndex(isMonthHeader);
  if (headerIndex < 0) return null;

  const headers = rows[headerIndex];
  const labelIndex = firstValueIndex(headers);
  let sourceRows = [];
  let started = false;

  for (const row of rows.slice(headerIndex + 1)) {
    if (isMonth(row[labelIndex])) {
      started = true;
      const values = headers.slice(labelIndex + 1).map((header, index) => ({
        name: String(header || "").trim(),
        ...parseNumber(row[labelIndex + index + 1]),
      })).filter((item) => item.name && item.value !== undefined);
      if (values.length) {
        sourceRows.push({ label: String(row[labelIndex]).trim(), values });
      }
    } else if (started && row.some((cell) => String(cell).trim())) {
      break;
    }
  }

  if (!sourceRows.length) {
    const months = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
    sourceRows = rows
      .slice(headerIndex + 1)
      .map((row) => ({
        values: headers.slice(labelIndex + 1).map((header, index) => ({
          name: String(header || "").trim(),
          ...parseNumber(row[labelIndex + index + 1]),
        })).filter((item) => item.name && item.value !== undefined),
      }))
      .filter((row) => row.values.length >= 2)
      .slice(0, months.length)
      .map((row, index) => ({ ...row, label: months[index] }));
  }

  if (!sourceRows.length) return null;

  const names = [...new Set(sourceRows.flatMap((row) => row.values.map((item) => item.name)))];
  let series = names.map((name) => {
    const values = sourceRows.map(
      (row) => row.values.find((item) => item.name === name)?.value ?? null,
    );
    const sourceValues = sourceRows.flatMap((row) =>
      row.values.filter((item) => item.name === name),
    );
    return {
      name,
      values,
      isPercent:
        sourceValues.some((item) => item.isPercent) ||
        /%|taxa|adesao|reatividade|cobertura|concordancia|positividade/.test(
          normalizeText(name),
        ),
    };
  });

  const nonTotalCounts = series.filter(
    (item) => !item.isPercent && !/^total$/i.test(item.name),
  );
  const countSeries = nonTotalCounts.length
    ? nonTotalCounts
    : series.filter((item) => !item.isPercent);
  const percentSeries = series.filter((item) => item.isPercent);
  const barSeries = countSeries.length ? countSeries : percentSeries;
  const lineSeries = percentSeries.length
    ? percentSeries
    : barSeries.slice(0, Math.min(2, barSeries.length));

  series = series.filter((item) =>
    [...barSeries, ...lineSeries].some((selected) => selected.name === item.name),
  );

  return {
    sheetName,
    dimension: "month",
    labels: sourceRows.map((row) => row.label),
    barSeries,
    lineSeries,
    series,
  };
}

function extractCategoryDashboard(rows, sheetName) {
  const categories = new Map();

  rows.forEach((row) => {
    const labelIndex = firstValueIndex(row);
    const category = String(row[labelIndex] || "").trim().toUpperCase();
    if (!["A", "B", "E"].includes(category)) return;
    const firstValue = row.slice(labelIndex + 1).map(parseNumber).find(Boolean);
    if (!firstValue) return;
    categories.set(category, (categories.get(category) || 0) + firstValue.value);
  });

  if (!categories.size) return null;

  const labels = [...categories.keys()];
  const values = [...categories.values()];
  const total = values.reduce((sum, value) => sum + value, 0);

  return {
    sheetName,
    dimension: "category",
    labels,
    barSeries: [{ name: "Peso registrado", values, isPercent: false }],
    lineSeries: [{
      name: "Participação no total",
      isPercent: true,
      values: values.map((value) => (total ? (value / total) * 100 : 0)),
    }],
    series: [],
  };
}

function extractKpis(rows, dashboard) {
  if (dashboard?.barSeries[0]?.name === "Peso registrado") {
    return dashboard.labels.slice(0, 3).map((label, index) => ({
      label: `Resíduo ${label}`,
      value: dashboard.barSeries[0].values[index],
      isPercent: false,
    }));
  }

  const monthHeaderIndex = rows.findIndex(isMonthHeader);
  const summaryRows = monthHeaderIndex >= 0
    ? rows.slice(0, monthHeaderIndex)
    : rows.slice(0, 8);
  const kpis = [];

  const addKpi = (label, parsed) => {
    const cleanLabel = String(label || "").trim();
    if (
      !cleanLabel ||
      parseNumber(cleanLabel) ||
      isMonth(cleanLabel) ||
      /^ano\b/i.test(normalizeText(cleanLabel)) ||
      kpis.some((item) => item.label === cleanLabel)
    ) return;
    kpis.push({
      label: cleanLabel,
      value: parsed.value,
      isPercent: parsed.isPercent,
    });
  };

  summaryRows.forEach((row) => {
    for (let column = 0; column < row.length - 1; column += 1) {
      const parsed = parseNumber(row[column + 1]);
      if (parsed) addKpi(row[column], parsed);
    }
  });
  if (kpis.length >= 2) return kpis.slice(0, 3);

  for (let index = 0; index < summaryRows.length - 1; index += 1) {
    const labels = summaryRows[index];
    if (isMonthHeader(labels)) continue;

    const values = summaryRows[index + 1];
    labels.forEach((label, columnIndex) => {
      const parsed = parseNumber(values[columnIndex]);
      if (parsed) addKpi(label, parsed);
    });
    if (kpis.length >= 3) break;
  }

  if (kpis.length) return kpis.slice(0, 3);
  if (!dashboard) return [];

  return dashboard.barSeries.slice(0, 3).map((item) => {
    const values = item.values.filter((value) => value !== null);
    const total = values.reduce((sum, value) => sum + value, 0);
    return {
      label: item.name,
      value: item.isPercent && values.length ? total / values.length : total,
      isPercent: item.isPercent,
    };
  });
}

function rowsFromSheet(sheet, workbookLibrary) {
  return workbookLibrary.utils
    .sheet_to_json(sheet, {
      header: 1,
      raw: false,
      defval: "",
      blankrows: false,
    })
    .map((row) =>
      row.map((value) => (value === null || value === undefined ? "" : String(value))),
    )
    .filter((row) => row.some((value) => value.trim() !== ""));
}

export async function inspectSpreadsheet(file) {
  if (!supportedExtensions.test(file.name)) {
    throw new Error("Formato não suportado. Selecione .xlsx, .xlsm, .xls ou .csv.");
  }

  const workbookLibrary = await import("@e965/xlsx");
  const workbook = workbookLibrary.read(await file.arrayBuffer(), {
    type: "array",
    cellDates: true,
  });
  const sheets = workbook.SheetNames.map((name) => {
    const rows = rowsFromSheet(workbook.Sheets[name], workbookLibrary);
    return {
      name,
      rowCount: rows.length,
      preview: rows.slice(0, 5),
      dashboard: null,
    };
  });
  const mainSheet = sheets[0];
  const mainRows = mainSheet
    ? rowsFromSheet(workbook.Sheets[mainSheet.name], workbookLibrary)
    : [];
  const dashboard = mainSheet
    ? extractMonthlyDashboard(mainRows, mainSheet.name) ||
      extractCategoryDashboard(mainRows, mainSheet.name)
    : null;

  return {
    rowCount: sheets.reduce((total, sheet) => total + sheet.rowCount, 0),
    sheets,
    dashboard: dashboard
      ? {
          ...dashboard,
          kpis: extractKpis(mainRows, dashboard),
        }
      : null,
  };
}
