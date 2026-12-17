# MLNTOOL — Smart Student Productivity Suite

A modern, lightweight, zero-backend academic productivity and study toolkit built for university, college, and IT students. Runs 100% client-side in the browser with `localStorage` persistence and is ready to host on GitHub Pages.

## Features

- **Dashboard Overview**: Full-width study banner, live summary cards (Focus & Streak, Active Tasks, Saved Citations), and one-click quick-jump buttons.
- **Focus Hub**:
  - **Timer**: Customizable Focus (25m), Short Break (5m), and Long Break (15m) modes with a circular SVG progress ring and optional completion chime.
  - **Daily Study Streak**: Tracks consecutive study days and total focus minutes today.
  - **Assignments & Tasks**: Add, complete, filter (`All`, `Active`, `Completed`), and delete tasks with due dates and priority tags (`Low`, `Medium`, `High`).
- **Citations**:
  - Supports **Harvard**, **APA (7th)**, **MLA (9th)**, **Chicago (Author-Date)**, **IEEE**, and **Vancouver**.
  - **Auto-Generate from Link / DOI / ISBN**: Queries Crossref (DOIs) and OpenLibrary (ISBNs), with graceful fallback parsing for web URLs.
  - Live Reference List + In-Text Citation preview, Copy Citation, Save to Bibliography, and Copy All References.
- **File Tools** *(100% Client-Side)*:
  - **Word (`.docx`) / Text to PDF**: Parse `.docx` files (`mammoth.js`) or paste notes and export a paginated `.pdf` (`jsPDF`).
  - **PDF to Slides (`.pptx`) & Text Extractor**: Extract text per page (`pdf.js`) and export editable `.pptx` slides (`pptxgenjs`).
  - **Word Count & Summary**: Live word/character count, reading & speaking time estimates, and key revision bullet extraction.
- **Break Games**:
  - **Memory Match**: 4×4 card-flip game tracking moves, time, and best score.
  - **Math Sprint**: 30-second arithmetic sprint with score, streak, and high score tracking.
- **TechLab**:
  - **JSON Formatter & Validator**: Prettify (2-space), minify, validate syntax, and copy.
  - **Base64 & URL Encoder / Decoder**: UTF-8 safe encoding and decoding.
  - **Big-O Cheat Sheet**: Searchable time & space complexity reference for common data structures and algorithms.
- **UX & Polish**: Light/Dark mode toggle, active-tab persistence across refreshes, and a **New / Reset** workspace option.

## Tech Stack

- **Core**: HTML5, CSS3, Vanilla JavaScript
- **Client-Side Libraries (CDN)**: `mammoth.js`, `jsPDF`, `pdf.js`, `pptxgenjs`
- **Storage**: Browser `localStorage` (no backend or database required)

## Project Structure

```text
mlntool/
├── index.html      # Main application layout and module panels
├── styles.css      # Light/Dark themes, responsive layout, and animations
├── app.js          # Client-side logic and localStorage persistence
├── logo.jpg        # App logo and favicon
├── hero-1.jpg      # Dashboard banner image 1
├── hero-2.jpg      # Dashboard banner image 2
├── hero-3.jpg      # Dashboard banner image 3
└── README.md       # Project documentation
```

## Getting Started

### Run Locally
Open `index.html` directly in any modern browser, or serve it with a local static server:

```bash
python -m http.server 8123 --directory mlntool
```

### Deploy to GitHub Pages
1. Push the contents of `mlntool/` to your GitHub repository.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, select **Deploy from a branch** (`main` / `/root`).
4. Save and open your live GitHub Pages URL.
