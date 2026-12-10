# AI-Powered Data Analytics Advisor

A full-stack web application that automatically profiles uploaded CSV and Excel datasets, performs programmatic exploratory data analysis and rule-based data quality auditing, and uses the Google Gemini API (`gemini-4-hydrogen` via `@google/genai`) to dynamically identify analytical objectives, rank machine learning algorithms, recommend statistical techniques, and generate business insights.

## Features

- **Universal CSV & Excel Ingestion**: Drag-and-drop or browse `.csv`, `.xlsx`, and `.xls` files (up to 50 MB), multi-sheet Excel worksheet switching, paginated preview, and robust error handling for empty/invalid/corrupted files.
- **Automatic Programmatic Profiling**: Detects column types (`numerical`, `categorical`, `datetime`, `boolean`, `text`, `identifier`) from actual cell values and computes exact mean, median, mode, min, max, standard deviation, variance, Q1/Q3/IQR, skewness, kurtosis, Tukey outliers, entropy, duplicates, missingness, Pearson/Spearman correlations, Cramér's V, multicollinearity, leakage signals, and time-series trends.
- **Reproducible Data Quality Score (0–100)**: Transparent rule-based scoring with itemized deductions and column-level preprocessing recommendations.
- **Interactive Exploratory Visualizations**: Histograms, Tukey box plots, horizontal category bar charts, donut charts, correlation heatmaps, bivariate scatter plots with OLS trendlines, missing-value charts, and time-series trend lines.
- **Dynamic Server-Side Gemini AI Advisory**: Identifies supervised/unsupervised/time-series objectives, ranks up to 5 algorithms per objective with dataset-specific evidence and suitability scores (explicitly distinguished from trained accuracy), highlights the best-suited algorithm, recommends statistical tests, and produces industry-specific business intelligence.
- **Exportable Reports**: Download complete PDF reports (`.pdf`), multi-sheet Excel workbooks (`.xlsx`), and structured JSON files (`.json`).

## Environment Variables

Configure these environment variables on the server (see `.env.example`):

- `GEMINI_API_KEY`: Required server-side Google Gemini API key (configured via Google AI Studio Secrets in hosted environments; never exposed to the browser).
- `PORT`: Server port (defaults to `3000`).
- `NODE_ENV`: Set to `production` when running built assets (`npm run start`).

## Local & Production Deployment

```bash
# 1. Install dependencies
npm install

# 2. Run in development (Express + Vite middleware on port 3000)
npm run dev

# 3. Type-check and build for production
npm run lint
npm run build

# 4. Run production server (Node 22+)
NODE_ENV=production npm start
```
