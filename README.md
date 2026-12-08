# Vayu Sethu — Environmental Intelligence Companion

Vayu Sethu is a weather-responsive air quality monitoring, place discovery, clean-air route comparison, health readiness, and smart preparation platform.

---

## Core Modules

- **Home (Atmospheric Overview & Vayu Guide)**: Weather-reactive backdrop (`Clear`, `Cloudy`, `Rain`, `Mist`, `Night`) powered by live telemetry, plain-English AQI guidance, optional expandable technical pollutant readings (`View details`), Saved Places quick-switcher, and an 8-step interactive **Vayu Guide** tour (`Guide me through Vayu Sethu`).
- **Explore**: Place discovery map and search for parks, lakes, walking trails, and local places using real geocoding, paired with **Monitoring Stations** (CPCB / KSPCB ground network via WAQI) and **Sky Camera AI** citizen observations. Hand off any place directly to Routes (`Plan a route here`).
- **Routes (Clean-Air Route Navigator)**: Compares **Cleaner**, **Balanced**, and **Fastest** road corridors using OpenStreetMap (OSRM), live station/CAMS exposure estimates, inhaled dose estimation, and destination autocomplete (Nominatim + Photon or optional Google Places).
- **Health Advisory, 24h Forecast & Exposure History**: Activity-specific readiness (`Walking`, `Jogging`, `Running`, `Cycling`, `Commuting`, `Travel`), `"Best Time to Go"` forecast slot comparison, illustrated precautions, customizable checklist with one-click conversion to Smart Alerts, Recharts 24-hour forecast, and optional SQLite session history.
- **Smart Alerts & Unified Checklist**: Combines personal checklist items (protected from overwrite) with optional AI preparation suggestions, backed by SQLite reminders (`data/vayusethu.db`), browser notifications, and audible in-app alarms.
- **Vayu AI Copilot**: Conversational environmental companion grounded in active location telemetry and user preferences via Gemini AI.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS, Leaflet, Recharts, Lucide Icons
- **Backend & Persistence**: Express embedded in Vite (and standalone `server/index.js`), SQLite (`node:sqlite` / `server/db.js`)
- **APIs**: WAQI (CPCB/KSPCB station feed), Open-Meteo Air Quality & Weather, OSRM, OpenStreetMap Nominatim + Photon (or Google Places), Google Gemini API

---

## Collaborator Quick Start

### 1. Clone the Repository
```bash
git clone <your-github-repo-url>
cd VayuSethu_AI
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env` (`.env` is gitignored so API keys stay local):
```bash
cp .env.example .env
```
Populate your keys in `.env`:
```env
PORT=3001
GEMINI_API_KEY=your_gemini_api_key_here
WAQI_TOKEN=your_waqi_token_here
# Optional: commercial Google Places autocomplete
GOOGLE_MAPS_API_KEY=
```

### 4. Run Locally
```bash
npm run dev
```
Open [http://localhost:5173/](http://localhost:5173/) in your browser. Vite automatically mounts the Express API backend at `/api/*`.

### 5. Verify Before Pushing Changes
```bash
npm run build
npm run lint
```

---

## Collaborating on GitHub

1. Pull the latest changes before starting work:
   ```bash
   git pull origin main
   ```
2. Create a feature branch:
   ```bash
   git checkout -b feat/your-feature-name
   ```
3. Commit cleanly (verify `.env` and `data/` are excluded in `git status`) and push your branch:
   ```bash
   git push -u origin feat/your-feature-name
   ```
4. Open a Pull Request into `main` on GitHub for review.

---

## License
MIT License — see [LICENSE](LICENSE).
