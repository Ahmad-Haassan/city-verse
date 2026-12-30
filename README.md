# CityVerse — Smart City Statistical Digital Twin

**Full Title:** CityVerse – Intelligent Smart City Digital Twin Using Probability and Statistical Analysis  
**Tagline:** *Simulate. Analyze. Predict. Optimize.*  
**Live Deployment (Vercel):** https://city-verse-eight.vercel.app  
**Repository:** https://github.com/Ahmad-Haassan/city-verse

CityVerse is an interactive 3D smart city command center and statistical laboratory built as a university Statistics semester project. Every simulation parameter updates a real-time 3D urban digital twin and triggers mathematically verified NumPy/SciPy statistical computations, probability models, hypothesis tests, and rule-based urban planning insights.

---

## Core Architecture

```text
cityverse/
├── frontend/                  # React + Vite + TypeScript + Tailwind + Three.js (R3F/Drei)
│   └── src/
│       ├── city3d/            # 3D Smart City (6 districts, instanced vehicles, 2D fallback)
│       ├── charts/            # Recharts + SVG statistical visualizations
│       ├── components/        # Command Center, Health Gauge, Demo Mode, Proof Cards
│       ├── pages/             # Landing Page & Statistical Lab / CLT / Datasets / Reports
│       ├── simulations/       # Traffic, Energy, Population, Env, Water, Risk, Scenarios, Emergency
│       ├── services/          # Typed REST API client
│       ├── store/             # Zustand state + debounced live simulation sync
│       └── types/             # Shared TypeScript interfaces
├── backend/                   # Python + FastAPI + NumPy + SciPy + Pandas + ReportLab
│   ├── app/
│   │   ├── api/               # REST API routes (/api/*)
│   │   ├── database/          # SQLite persistence (scenarios, runs, datasets, reports, prefs)
│   │   ├── models/            # Pydantic validation schemas
│   │   ├── simulations/       # Urban systems & dependent Bayes Risk Analyzer
│   │   ├── statistics/        # CLO-1, CLO-2, CLO-3, CLT engines with 5-part proof objects
│   │   └── services/          # Decision Engine, Dataset Seeder, PDF Report Generator
│   └── tests/                 # Pytest unit & API integration tests
├── datasets/                  # Reproducible synthetic CSV datasets (seed = 42)
├── reports/                   # Generated PDF statistical reports
├── .env.example               # Sample environment variables
├── start.bat / start.ps1      # One-click Windows startup scripts
└── README.md
```

---

## Features

1. **Interactive 3D Smart City Twin**: Six districts (Downtown, Residential, Industrial, Commercial, Healthcare, Green Zone), clickable landmark buildings, instanced moving traffic & monorail, dynamic water reservoir levels, pulsing power stations, atmospheric AQI haze, congestion road overlays, Day/Night lighting, Low-Graphics mode, and an automatic 2D Canvas fallback if WebGL is unavailable.
2. **Six Urban Intelligence Modules**:
   - **Traffic Intelligence** (including Before/After Traffic Signal Duration comparison)
   - **Energy Management** (including Peak Heatwave Grid Crisis simulator)
   - **Population Forecast** (1, 5, 10, 20-year timeline with confidence intervals & assumptions)
   - **Environmental Monitor** (normal AQI exceedance curves & green-space intervention)
   - **Water Management** (shortage risk, Chebyshev bounds & conservation strategy testing)
   - **City Risk Analyzer** (dependent/conditional probability & Bayes' theorem probability tree)
3. **Statistical Laboratory (CLO-1, CLO-2, CLO-3)** & **Central Limit Theorem Simulator**:
   - CLO-1: Mean, median, mode, range, sample/pop variance & SD, CV%, Z-score, skewness, Chebyshev's theorem, histogram & box plot.
   - CLO-2: Basic, conditional, Bayes' theorem, total probability, permutations/combinations, Binomial, Uniform, Normal, Normal approximation to Binomial, Monte Carlo simulation vs theoretical comparison, interactive probability trees.
   - CLO-3: Z-test, T-test, Chi-square test, F-test, Pearson correlation & linear regression, Confidence intervals, rejection region charts, and plain-language conclusions distinguishing *Reject H₀* vs *Fail to Reject H₀*.
   - Live **CLT Simulator**: real NumPy random sampling across Uniform, Exponential, Bimodal, Right-Skewed, and Normal populations.
4. **What-If Scenario Comparison, Emergency Center, Dataset Manager, PDF Reports & Professor Demo Mode**:
   - SQLite persistence for scenarios, datasets, simulation runs, reports, and preferences.
   - Rule-based Statistical Decision Engine (no external AI API keys required).
   - 10-step guided **Professor Demo Mode** for live classroom presentations.

---

## Installation & Local Execution (Windows)

### Option A: One-Click Launch
Double-click `start.bat` or run in PowerShell:
```powershell
.\start.ps1
```

### Option B: Manual Setup

1. **Backend (FastAPI)**
   ```powershell
   cd backend
   python -m venv .venv
   .\.venv\Scripts\pip.exe install -r requirements.txt
   .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
   ```

2. **Frontend (React + Vite)**
   ```powershell
   cd frontend
   npm.cmd install
   npm.cmd run dev
   ```

3. Open `http://localhost:5173` in your browser (API docs at `http://127.0.0.1:8000/docs`).

---

## Running Tests

```powershell
# Backend statistical & API tests
backend\.venv\Scripts\pytest.exe backend\tests -v

# Frontend TypeScript & Vite production build check
cd frontend
npm.cmd run build
```

> **Note on Data:** All pre-loaded urban datasets and default baseline metrics are synthetic data generated reproducibly (`seed = 42`) for educational statistical simulation. The City Health Score is a custom weighted composite index, not an official municipal rating.
