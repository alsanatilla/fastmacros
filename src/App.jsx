import { useEffect, useMemo, useState } from 'react';

const FOOD_LIBRARY = [
  {
    id: '1',
    name: 'Hähnchenbrust',
    barcode: '4001234567890',
    calories: 165,
    protein: 31,
    carbs: 0,
    fat: 3.6
  },
  {
    id: '2',
    name: 'Haferflocken',
    barcode: '9009876543210',
    calories: 389,
    protein: 17,
    carbs: 66,
    fat: 7
  },
  {
    id: '3',
    name: 'Skyr',
    barcode: '7612345678901',
    calories: 62,
    protein: 11,
    carbs: 4,
    fat: 0.2
  },
  {
    id: '4',
    name: 'Vollkornbrot',
    barcode: '5012345678905',
    calories: 250,
    protein: 8.5,
    carbs: 43,
    fat: 3.3
  },
  {
    id: '5',
    name: 'Avocado',
    barcode: '3023456789012',
    calories: 160,
    protein: 2,
    carbs: 8.5,
    fat: 14.7
  }
];

const DEFAULT_TARGETS = {
  calories: 2200,
  protein: 150,
  carbs: 220,
  fat: 70
};

const STORAGE_KEYS = {
  targets: 'fastmacros.targets',
  entries: 'fastmacros.entries',
  weights: 'fastmacros.weights'
};

const round = (value, digits = 1) =>
  Number.parseFloat(value.toFixed(digits));

const dayFromDate = (date) =>
  date.toISOString().slice(0, 10);

const loadFromStorage = (key, fallback) => {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (error) {
    console.error('Storage error', error);
    return fallback;
  }
};

const saveToStorage = (key, value) => {
  window.localStorage.setItem(key, JSON.stringify(value));
};

const createEmptyTotals = () => ({
  calories: 0,
  protein: 0,
  carbs: 0,
  fat: 0
});

const sumMacros = (entries) =>
  entries.reduce(
    (acc, entry) => ({
      calories: acc.calories + entry.calories,
      protein: acc.protein + entry.protein,
      carbs: acc.carbs + entry.carbs,
      fat: acc.fat + entry.fat
    }),
    createEmptyTotals()
  );

const getWeeklyAverage = (weights) => {
  const today = new Date();
  const start = new Date(today);
  start.setDate(today.getDate() - 6);

  const filtered = weights.filter((entry) =>
    new Date(entry.date) >= start
  );
  if (!filtered.length) return null;

  const average =
    filtered.reduce((sum, entry) => sum + entry.weight, 0) /
    filtered.length;
  return round(average, 1);
};

const ProgressCard = ({ label, value, target, unit }) => {
  const percent = Math.min((value / target) * 100, 100);
  return (
    <div className="card">
      <div className="card-header">
        <span>{label}</span>
        <strong>
          {round(value, 0)} / {target} {unit}
        </strong>
      </div>
      <div className="progress">
        <div className="progress-bar" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
};

const MacroRow = ({ item, onAdd }) => (
  <div className="food-row">
    <div>
      <h4>{item.name}</h4>
      <p>
        {item.calories} kcal · {item.protein}P · {item.carbs}C · {item.fat}F
      </p>
    </div>
    <button className="ghost" onClick={() => onAdd(item)}>
      Hinzufügen
    </button>
  </div>
);

export default function App() {
  const [targets, setTargets] = useState(DEFAULT_TARGETS);
  const [entries, setEntries] = useState([]);
  const [weights, setWeights] = useState([]);
  const [query, setQuery] = useState('');
  const [scannerState, setScannerState] = useState('idle');
  const [showWeightModal, setShowWeightModal] = useState(false);
  const [weightInput, setWeightInput] = useState('');

  useEffect(() => {
    setTargets(loadFromStorage(STORAGE_KEYS.targets, DEFAULT_TARGETS));
    setEntries(loadFromStorage(STORAGE_KEYS.entries, []));
    setWeights(loadFromStorage(STORAGE_KEYS.weights, []));
  }, []);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.targets, targets);
  }, [targets]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.entries, entries);
  }, [entries]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.weights, weights);
  }, [weights]);

  const totals = useMemo(() => sumMacros(entries), [entries]);
  const weeklyAverage = useMemo(() => getWeeklyAverage(weights), [weights]);

  const filteredFoods = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return FOOD_LIBRARY;
    return FOOD_LIBRARY.filter(
      (item) =>
        item.name.toLowerCase().includes(normalized) ||
        item.barcode.includes(normalized)
    );
  }, [query]);

  const handleAddEntry = (item) => {
    setEntries((prev) => [
      ...prev,
      {
        ...item,
        id: `${item.id}-${Date.now()}`
      }
    ]);
  };

  const handleRemoveEntry = (id) => {
    setEntries((prev) => prev.filter((entry) => entry.id !== id));
  };

  const handleTargetChange = (key, value) => {
    const parsed = Number.parseFloat(value);
    setTargets((prev) => ({
      ...prev,
      [key]: Number.isNaN(parsed) ? 0 : parsed
    }));
  };

  const handleScan = async () => {
    if (!('BarcodeDetector' in window)) {
      setScannerState('unsupported');
      return;
    }

    try {
      setScannerState('scanning');
      const detector = new window.BarcodeDetector({
        formats: ['ean_13', 'ean_8', 'code_128']
      });

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' }
      });
      const video = document.querySelector('#scanner-video');
      video.srcObject = stream;
      await video.play();

      const scanInterval = setInterval(async () => {
        const barcodes = await detector.detect(video);
        if (barcodes.length > 0) {
          const code = barcodes[0].rawValue;
          setQuery(code);
          setScannerState('success');
          clearInterval(scanInterval);
          stream.getTracks().forEach((track) => track.stop());
        }
      }, 400);
    } catch (error) {
      console.error(error);
      setScannerState('error');
    }
  };

  const handleAddWeight = () => {
    const parsed = Number.parseFloat(weightInput);
    if (Number.isNaN(parsed) || parsed <= 0) {
      return;
    }

    const entry = {
      date: dayFromDate(new Date()),
      weight: parsed
    };

    setWeights((prev) => [entry, ...prev]);
    setWeightInput('');
    setShowWeightModal(false);
  };

  return (
    <div className="app">
      <header className="app-header">
        <div>
          <p className="eyebrow">FastMacros</p>
          <h1>Makros &amp; Kalorien im Blick</h1>
          <p className="subtext">
            Super einfache PWA für Suche, Barcode-Scan und tägliches Tracking.
          </p>
        </div>
        <button className="primary" onClick={() => setShowWeightModal(true)}>
          Gewicht tracken
        </button>
      </header>

      <section className="summary-grid">
        <ProgressCard
          label="Kalorien"
          value={totals.calories}
          target={targets.calories}
          unit="kcal"
        />
        <ProgressCard
          label="Protein"
          value={totals.protein}
          target={targets.protein}
          unit="g"
        />
        <ProgressCard
          label="Kohlenhydrate"
          value={totals.carbs}
          target={targets.carbs}
          unit="g"
        />
        <ProgressCard
          label="Fett"
          value={totals.fat}
          target={targets.fat}
          unit="g"
        />
        <div className="card highlight">
          <div className="card-header">
            <span>Wöchentlicher Durchschnitt</span>
            <strong>{weeklyAverage ? `${weeklyAverage} kg` : 'Noch leer'}</strong>
          </div>
          <p className="muted">
            Wir bilden automatisch den 7-Tage-Mittelwert aus deinen Einträgen.
          </p>
        </div>
      </section>

      <section className="grid-two">
        <div className="panel">
          <h2>Deine Ziele</h2>
          <div className="targets">
            {Object.entries(targets).map(([key, value]) => (
              <label key={key}>
                <span>{key === 'calories' ? 'Kalorienziel' : key}</span>
                <input
                  type="number"
                  value={value}
                  onChange={(event) =>
                    handleTargetChange(key, event.target.value)
                  }
                />
              </label>
            ))}
          </div>
        </div>

        <div className="panel">
          <h2>Barcode-Scanner</h2>
          <p className="muted">
            Scanne dein Produkt und wir füllen automatisch die Suche.
          </p>
          <div className="scanner">
            <video id="scanner-video" playsInline muted />
            <button className="ghost" onClick={handleScan}>
              Scan starten
            </button>
            <span className="scanner-state">
              {scannerState === 'idle' && 'Bereit zum Scannen'}
              {scannerState === 'scanning' && 'Kamera aktiv – scanne jetzt'}
              {scannerState === 'success' && 'Produkt gefunden!'}
              {scannerState === 'unsupported' &&
                'BarcodeDetector nicht verfügbar – bitte manuell suchen.'}
              {scannerState === 'error' && 'Scan fehlgeschlagen. Bitte erneut.'}
            </span>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="search-header">
          <div>
            <h2>Suche</h2>
            <p className="muted">
              Suche nach Lebensmitteln oder Barcode, um sie schnell hinzuzufügen.
            </p>
          </div>
          <input
            type="search"
            placeholder="z. B. Skyr oder 400123..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <div className="food-list">
          {filteredFoods.map((item) => (
            <MacroRow key={item.id} item={item} onAdd={handleAddEntry} />
          ))}
        </div>
      </section>

      <section className="panel">
        <h2>Heute hinzugefügt</h2>
        {entries.length === 0 ? (
          <p className="muted">Noch keine Einträge. Suche und füge hinzu.</p>
        ) : (
          <div className="food-list">
            {entries.map((entry) => (
              <div className="food-row" key={entry.id}>
                <div>
                  <h4>{entry.name}</h4>
                  <p>
                    {entry.calories} kcal · {entry.protein}P · {entry.carbs}C ·
                    {entry.fat}F
                  </p>
                </div>
                <button
                  className="ghost"
                  onClick={() => handleRemoveEntry(entry.id)}
                >
                  Entfernen
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {showWeightModal && (
        <div className="modal-backdrop" onClick={() => setShowWeightModal(false)}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <h3>Gewicht tracken</h3>
            <p className="muted">
              Trage dein aktuelles Gewicht ein. Wir speichern es lokal.
            </p>
            <input
              type="number"
              placeholder="z. B. 78.4"
              value={weightInput}
              onChange={(event) => setWeightInput(event.target.value)}
            />
            <div className="modal-actions">
              <button className="ghost" onClick={() => setShowWeightModal(false)}>
                Abbrechen
              </button>
              <button className="primary" onClick={handleAddWeight}>
                Speichern
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
