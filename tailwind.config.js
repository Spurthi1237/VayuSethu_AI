/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Official Brand Color Palette (Derived from Official Vayu Sethu Logo)
        teal: {
          DEFAULT: '#073B4C',
          deep: '#073B4C',       // Deep Navy Teal (primary brand, headings, primary actions)
          ocean: '#0B5265',      // Dark Ocean Teal
          storm: '#496779',      // Muted Blue Grey (secondary copy, icons)
          atmospheric: '#568A9A',// Atmospheric Teal (active indicators, subtle accents)
          blueGrey: '#B9CFD7',   // Soft Mist Blue (borders, dividers)
          mist: '#EAF1F4',       // Pale Atmosphere (soft surfaces, pill fills)
          cloudWhite: '#F8FAFB', // Crisp White / Atmospheric Surface
          950: '#04222C',
          900: '#073B4C',
          800: '#0B5265',
          700: '#496779',
          600: '#568A9A',
          500: '#6FA1B0',
          400: '#94BAC6',
          300: '#B9CFD7',
          200: '#D2E2E8',
          100: '#EAF1F4',
          50: '#F8FAFB',
        },
        forest: {
          DEFAULT: '#073B4C',    // Mapped to Deep Navy Teal for brand consistency
          deep: '#04222C',
          950: '#04222C',
          900: '#073B4C',
          800: '#0B5265',
          700: '#1D5E70',
          600: '#496779',
          500: '#568A9A',
        },
        sage: {
          DEFAULT: '#78947A',
          light: '#9CB49E',
          soft: '#E6ECE7',
          pale: '#E6ECE7',
          surface: '#F2F5F3',
          border: '#C4D4C6',
          muted: '#637D65',
        },
        ivory: {
          DEFAULT: '#EDEBDD',
          warm: '#FAF8F5',
          cream: '#F4EFE6',
          light: '#F8F7F2',
          card: '#FFFFFF',
          subtle: '#F2F0E5',
          border: '#DFDCD0',
          borderStrong: '#D1CDC0',
        },
        lime: {
          DEFAULT: '#729E42',
          muted: '#88A825',
          light: '#EEF6E6',
          dark: '#5A7D34',
        },
        gold: {
          DEFAULT: '#B9A47A',
          light: '#D9CCA9',
          dark: '#93805B',
          soft: '#F4EFE6',
        },
        charcoal: {
          DEFAULT: '#292E2A',
          900: '#1B1F1C',
          800: '#292E2A', // Primary Charcoal
          700: '#3B423D',
          600: '#545E57',
          muted: '#6E7A71',
        },
        white: '#FFFFFF',

        // Harmonious, Tasteful Environmental NAQI Scale (Non-neon, editorial tones)
        severity: {
          good: '#183D32',        // Forest Green (0-50)
          satisfactory: '#5B8260',// Muted Sage (51-100)
          moderate: '#C2873E',    // Muted Amber / Ochre (101-200)
          poor: '#B24E38',        // Terracotta Rust (201-300)
          veryPoor: '#7A3E5D',    // Deep Plum (301-400)
          severe: '#8A2222',      // Deep Crimson (401-500)
        }
      },
      fontFamily: {
        serif: ['"Playfair Display"', 'Georgia', 'Cambria', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      borderRadius: {
        '4xl': '2rem',
        'card': '1.25rem',
      },
      boxShadow: {
        'editorial': '0 1px 3px 0 rgba(41, 46, 42, 0.04), 0 1px 2px -1px rgba(41, 46, 42, 0.04)',
        'editorial-md': '0 4px 6px -1px rgba(41, 46, 42, 0.05), 0 2px 4px -2px rgba(41, 46, 42, 0.05)',
        'editorial-lg': '0 10px 15px -3px rgba(41, 46, 42, 0.06), 0 4px 6px -4px rgba(41, 46, 42, 0.04)',
        'sidebar-nav': '0 2px 4px 0 rgba(14, 36, 30, 0.25)',
        'nature-sm': '0 2px 6px 0 rgba(20, 51, 42, 0.04)',
        'nature': '0 6px 20px -2px rgba(20, 51, 42, 0.06), 0 2px 6px -1px rgba(20, 51, 42, 0.03)',
        'nature-lg': '0 14px 34px -4px rgba(20, 51, 42, 0.08), 0 4px 12px -2px rgba(20, 51, 42, 0.04)',
        'nature-card': '0 4px 20px -2px rgba(20, 51, 42, 0.05)',
        'nature-glow': '0 0 25px -5px rgba(114, 158, 66, 0.25)',
      },
    },
  },
  plugins: [],
};
