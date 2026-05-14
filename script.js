/*
  COMO USAR COM GOOGLE SHEETS

  1. No Google Sheets, deixe a primeira linha com estas colunas:
     mês | ano | aluguel | condomínio | luz | gás | internet

  2. Vá em:
     Arquivo > Compartilhar > Publicar na Web

  3. Escolha:
     Planilha inteira ou a aba desejada
     Formato: Valores separados por vírgula (.csv)

  4. Copie o link gerado e cole abaixo em SHEET_CSV_URL.
*/

const SHEET_CSV_URL = "COLE_AQUI_O_LINK_CSV_PUBLICADO_DO_GOOGLE_SHEETS";

const CATEGORIES = [
  { key: "aluguel", label: "Aluguel" },
  { key: "condominio", label: "Condomínio" },
  { key: "luz", label: "Luz" },
  { key: "gas", label: "Gás" },
  { key: "internet", label: "Internet" },
];

const MONTH_ORDER = {
  janeiro: 1,
  fevereiro: 2,
  março: 3,
  marco: 3,
  abril: 4,
  maio: 5,
  junho: 6,
  julho: 7,
  agosto: 8,
  setembro: 9,
  outubro: 10,
  novembro: 11,
  dezembro: 12,
};

const chartCanvas = document.getElementById("expensesChart");
const yearFilter = document.getElementById("yearFilter");
const monthFilter = document.getElementById("monthFilter");
const categoryFilter = document.getElementById("categoryFilter");
const resetButton = document.getElementById("resetButton");
const tableBody = document.getElementById("tableBody");
const chartInfo = document.getElementById("chartInfo");

const totalValue = document.getElementById("totalValue");
const averageValue = document.getElementById("averageValue");
const highestValue = document.getElementById("highestValue");

let chart;
let allRows = [];

document.addEventListener("DOMContentLoaded", init);

async function init() {
  try {
    if (!SHEET_CSV_URL || SHEET_CSV_URL.includes("COLE_AQUI")) {
      throw new Error("Configure o link CSV publicado do Google Sheets no arquivo script.js.");
    }

    const csvText = await fetchCsv(SHEET_CSV_URL);
    allRows = parseCsv(csvText)
      .map(normalizeRow)
      .filter(isValidRow)
      .sort(sortByYearAndMonth);

    populateFilters(allRows);
    attachEvents();
    updateDashboard();
  } catch (error) {
    chartInfo.textContent = error.message;
    tableBody.innerHTML = `
      <tr>
        <td colspan="8">${error.message}</td>
      </tr>
    `;
    console.error(error);
  }
}

async function fetchCsv(url) {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error("Não foi possível carregar a planilha. Verifique se ela foi publicada como CSV.");
  }

  return response.text();
}

function parseCsv(csvText) {
  const lines = csvText.trim().split(/\r?\n/);

  if (lines.length < 2) {
    return [];
  }

  const headers = splitCsvLine(lines[0]).map(normalizeHeader);

  return lines.slice(1).map((line) => {
    const values = splitCsvLine(line);
    return headers.reduce((row, header, index) => {
      row[header] = values[index] ?? "";
      return row;
    }, {});
  });
}

function splitCsvLine(line) {
  const result = [];
  let current = "";
  let insideQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    const nextChar = line[i + 1];

    if (char === '"' && nextChar === '"') {
      current += '"';
      i++;
    } else if (char === '"') {
      insideQuotes = !insideQuotes;
    } else if (char === "," && !insideQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }

  result.push(current.trim());
  return result;
}

function normalizeHeader(value) {
  return removeAccents(value).toLowerCase().trim();
}

function removeAccents(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function normalizeRow(row) {
  return {
    mes: String(row.mes ?? "").trim(),
    ano: Number(row.ano),
    aluguel: toNumber(row.aluguel),
    condominio: toNumber(row.condominio),
    luz: toNumber(row.luz),
    gas: toNumber(row.gas),
    internet: toNumber(row.internet),
  };
}

function toNumber(value) {
  if (typeof value === "number") {
    return value;
  }

  const cleaned = String(value ?? "")
    .replace(/\s/g, "")
    .replace("R$", "")
    .replace(/\./g, "")
    .replace(",", ".");

  const number = Number(cleaned);
  return Number.isFinite(number) ? number : 0;
}

function isValidRow(row) {
  return row.mes && Number.isFinite(row.ano);
}

function sortByYearAndMonth(a, b) {
  const monthA = MONTH_ORDER[removeAccents(a.mes).toLowerCase()] ?? 0;
  const monthB = MONTH_ORDER[removeAccents(b.mes).toLowerCase()] ?? 0;

  return a.ano - b.ano || monthA - monthB;
}

function populateFilters(rows) {
  const years = [...new Set(rows.map((row) => row.ano))].sort((a, b) => a - b);
  const months = [...new Set(rows.map((row) => row.mes))];

  years.forEach((year) => {
    yearFilter.insertAdjacentHTML("beforeend", `<option value="${year}">${year}</option>`);
  });

  months.forEach((month) => {
    monthFilter.insertAdjacentHTML("beforeend", `<option value="${escapeHtml(month)}">${escapeHtml(month)}</option>`);
  });
}

function attachEvents() {
  [yearFilter, monthFilter, categoryFilter].forEach((filter) => {
    filter.addEventListener("change", updateDashboard);
  });

  resetButton.addEventListener("click", () => {
    yearFilter.value = "all";
    monthFilter.value = "all";
    categoryFilter.value = "all";
    updateDashboard();
  });
}

function updateDashboard() {
  const filteredRows = getFilteredRows();
  updateChart(filteredRows);
  updateSummary(filteredRows);
  updateTable(filteredRows);
}

function getFilteredRows() {
  return allRows.filter((row) => {
    const yearMatches = yearFilter.value === "all" || String(row.ano) === yearFilter.value;
    const monthMatches = monthFilter.value === "all" || row.mes === monthFilter.value;

    return yearMatches && monthMatches;
  });
}

function updateChart(rows) {
  const selectedCategory = categoryFilter.value;

  const labels = rows.map((row) => `${row.mes}/${row.ano}`);

  const datasets = selectedCategory === "all"
    ? CATEGORIES.map((category) => createDataset(category, rows))
    : [createDataset(CATEGORIES.find((category) => category.key === selectedCategory), rows)];

  if (chart) {
    chart.destroy();
  }

  chart = new Chart(chartCanvas, {
    type: "line",
    data: {
      labels,
      datasets,
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: "index",
        intersect: false,
      },
      plugins: {
        legend: {
          labels: {
            color: "rgba(255,255,255,0.78)",
            usePointStyle: true,
            pointStyle: "circle",
          },
        },
        tooltip: {
          callbacks: {
            label(context) {
              return `${context.dataset.label}: ${formatCurrency(context.parsed.y)}`;
            },
          },
        },
      },
      scales: {
        x: {
          ticks: { color: "rgba(255,255,255,0.62)" },
          grid: { color: "rgba(255,255,255,0.06)" },
        },
        y: {
          beginAtZero: true,
          ticks: {
            color: "rgba(255,255,255,0.62)",
            callback(value) {
              return formatCurrency(value);
            },
          },
          grid: { color: "rgba(255,255,255,0.08)" },
        },
      },
      elements: {
        line: {
          tension: 0.38,
          borderWidth: 3,
        },
        point: {
          radius: 4,
          hoverRadius: 7,
        },
      },
    },
  });

  chartInfo.textContent = rows.length
    ? `${rows.length} registro(s) exibido(s)`
    : "Nenhum registro encontrado";
}

function createDataset(category, rows) {
  return {
    label: category.label,
    data: rows.map((row) => row[category.key]),
    fill: true,
    borderColor: getCategoryColor(category.key),
    backgroundColor: getCategoryGradient(category.key),
    pointBackgroundColor: getCategoryColor(category.key),
  };
}

function getCategoryColor(key) {
  const colors = {
    aluguel: "#8fd3ff",
    condominio: "#b794f4",
    luz: "#ffe08a",
    gas: "#8fffd2",
    internet: "#ff9ec7",
  };

  return colors[key] ?? "#ffffff";
}

function getCategoryGradient(key) {
  const colors = {
    aluguel: "rgba(143, 211, 255, 0.12)",
    condominio: "rgba(183, 148, 244, 0.12)",
    luz: "rgba(255, 224, 138, 0.12)",
    gas: "rgba(143, 255, 210, 0.12)",
    internet: "rgba(255, 158, 199, 0.12)",
  };

  return colors[key] ?? "rgba(255, 255, 255, 0.12)";
}

function updateSummary(rows) {
  const selectedCategory = categoryFilter.value;
  const activeCategories = selectedCategory === "all"
    ? CATEGORIES
    : CATEGORIES.filter((category) => category.key === selectedCategory);

  const totalsByRow = rows.map((row) =>
    activeCategories.reduce((sum, category) => sum + row[category.key], 0)
  );

  const total = totalsByRow.reduce((sum, value) => sum + value, 0);
  const average = rows.length ? total / rows.length : 0;
  const highest = totalsByRow.length ? Math.max(...totalsByRow) : 0;

  totalValue.textContent = formatCurrency(total);
  averageValue.textContent = formatCurrency(average);
  highestValue.textContent = formatCurrency(highest);
}

function updateTable(rows) {
  if (!rows.length) {
    tableBody.innerHTML = `
      <tr>
        <td colspan="8">Nenhum dado encontrado para os filtros selecionados.</td>
      </tr>
    `;
    return;
  }

  tableBody.innerHTML = rows.map((row) => {
    const total = CATEGORIES.reduce((sum, category) => sum + row[category.key], 0);

    return `
      <tr>
        <td>${escapeHtml(row.mes)}</td>
        <td>${row.ano}</td>
        <td>${formatCurrency(row.aluguel)}</td>
        <td>${formatCurrency(row.condominio)}</td>
        <td>${formatCurrency(row.luz)}</td>
        <td>${formatCurrency(row.gas)}</td>
        <td>${formatCurrency(row.internet)}</td>
        <td><strong>${formatCurrency(total)}</strong></td>
      </tr>
    `;
  }).join("");
}

function formatCurrency(value) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
