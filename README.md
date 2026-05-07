# 📊 YouTube CSV Grid

A modern Vite-powered web application that takes raw CSV data of YouTube content and renders it into a clean, interactive visual grid.

## 🧑‍💻 For Users

### 🌟 Features
- **CSV Parsing:** Fast, reliable extraction of YouTube link datasets.
- **Visual Grid:** Renders complex data into an easy-to-read, aesthetically pleasing interface.
- **Google Accounts Integration:** Prepared for authenticated Google API interactions.

### 🚀 Getting Started
1. Ensure you have Node.js installed.
2. Place your YouTube Takeout CSV files inside the `csv` folder.
3. Run `npm install` in this directory to install dependencies.
4. Start the development server with `npm run dev`.
5. Open the provided localhost port in your browser.

---

## 🛠️ For Developers

### 🏗️ Architecture & Tech Stack
- **Environment:** Node.js, Web Browser
- **Build Tool:** Vite
- **Dependencies:** Papaparse (for CSV parsing), Google Identity Services (`gsi/client`).
- **Core Components:**
  - `index.html`: Entry point, loads the Google Identity client and Vite script.
  - `src/main.js`: Main application logic, handling Papaparse data ingestion and rendering the grid elements.

### ⚙️ Development Setup
- Install dependencies: `npm install`
- Start dev server: `npm run dev`
- Build for production: `npm run build`
- **Google Auth:** If testing the authentication flow, ensure you are testing on `http://localhost` or a configured authorized origin in your Google Cloud Console OAuth 2.0 credentials.
