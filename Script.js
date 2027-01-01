/* ======================================
   ROAM FREE - IMPROVED REPORT SYSTEM
   LocalStorage + IndexedDB
====================================== */

let sessionReports = [];
let storageAvailable = false;
let db = null;

const REPORT_KEY = "roamFreeReports";
const DB_NAME = "RoamFreeDatabase";
const STORE_NAME = "reports";

// CHECK LOCAL STORAGE
function checkStorage() {
  try {
    const key = "roamFreeTest";
    localStorage.setItem(key, "test");
    localStorage.removeItem(key);
    storageAvailable = true;
  } catch (error) {
    storageAvailable = false;
  }
}

// OPEN INDEXEDDB
function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("IndexedDB unavailable"));
      return;
    }

    const request = indexedDB.open(DB_NAME, 1);

    request.onupgradeneeded = function(event) {
      const database = event.target.result;

      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, {
          keyPath: "id"
        });
      }
    };

    request.onsuccess = function() {
      db = request.result;
      resolve(db);
    };

    request.onerror = function() {
      reject(request.error);
    };

    request.onblocked = function() {
      reject(new Error("Database is blocked"));
    };
  });
}

// LOAD FROM INDEXEDDB
function loadFromDatabase() {
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error("Database not connected"));
      return;
    }

    const transaction = db.transaction(
      STORE_NAME,
      "readonly"
    );

    const request = transaction
      .objectStore(STORE_NAME)
      .getAll();

    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

// SAVE TO INDEXEDDB
function saveToDatabase(reports) {
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error("Database not connected"));
      return;
    }

    const transaction = db.transaction(
      STORE_NAME,
      "readwrite"
    );

    const store = transaction.objectStore(STORE_NAME);

    store.clear();

    reports.forEach(report => {
      store.put(report);
    });

    transaction.oncomplete = () => resolve(true);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

// GET ALL REPORTS
async function getReports() {
  // Try localStorage first
  if (storageAvailable) {
    try {
      const saved = localStorage.getItem(REPORT_KEY);

      if (saved) {
        const reports = JSON.parse(saved);

        if (Array.isArray(reports) && reports.length > 0) {
          sessionReports = reports;
          return reports;
        }
      }
    } catch (error) {
      storageAvailable = false;
    }
  }

  // Try IndexedDB next
  try {
    if (!db) await openDatabase();

    const reports = await loadFromDatabase();

    if (Array.isArray(reports) && reports.length > 0) {
      sessionReports = reports;

      if (storageAvailable) {
        try {
          localStorage.setItem(
            REPORT_KEY,
            JSON.stringify(reports)
          );
        } catch (error) {
          storageAvailable = false;
        }
      }

      return reports;
    }
  } catch (error) {
    console.warn("Persistent storage unavailable:", error);
  }

  return sessionReports;
}

// SAVE REPORTS
async function saveReports(reports) {
  sessionReports = reports;

  let saved = false;

  // Try localStorage
  if (storageAvailable) {
    try {
      localStorage.setItem(
        REPORT_KEY,
        JSON.stringify(reports)
      );

      saved = true;
    } catch (error) {
      storageAvailable = false;
    }
  }

  // Try IndexedDB too
  try {
    if (!db) await openDatabase();

    await saveToDatabase(reports);
    saved = true;
  } catch (error) {
    console.warn("IndexedDB save failed:", error);
  }

  return saved;
}

// DISPLAY REPORTS
async function displayReports() {
  const list = document.getElementById("report-list");

  if (!list) return;

  list.replaceChildren();

  const reports = await getReports();

  if (reports.length === 0) {
    list.textContent = "No reports submitted yet.";
    return;
  }

  reports.slice().reverse().forEach(report => {
    const card = document.createElement("div");
    card.className = "report-item";

    const title = document.createElement("h3");
    title.textContent = report.type || "Safety Report";

    const description = document.createElement("p");
    description.textContent = report.description || "";

    const location = document.createElement("p");
    location.textContent =
      "Location: " + (report.location || "Not provided");

    const date = document.createElement("small");
    date.textContent = report.date
      ? new Date(report.date).toLocaleString()
      : "";

    card.append(title, description, location, date);
    list.appendChild(card);
  });
}

// INITIALIZE REPORT FORM
function initializeReports() {
  checkStorage();

  const reportForm = document.getElementById("reportForm");

  if (reportForm) {
    reportForm.addEventListener("submit", async function(event) {
      event.preventDefault();

      const type = document.getElementById("type")?.value;
      const description =
        document.getElementById("description")?.value.trim();

      const location =
        document.getElementById("location")?.value.trim();

      const message = document.getElementById("formStatus");

      if (!type || !description || description.length < 5 || !location) {
        if (message) {
          message.textContent =
            "Please complete all fields correctly.";
        }
        return;
      }

      const report = {
        id: Date.now(),
        type,
        description,
        location,
        lat: document.getElementById("lat")?.value || null,
        lng: document.getElementById("lng")?.value || null,
        date: new Date().toISOString()
      };

      const reports = await getReports();
      reports.push(report);

      const saved = await saveReports(reports);

      await displayReports();

      reportForm.reset();

      const lat = document.getElementById("lat");
      const lng = document.getElementById("lng");

      if (lat) lat.value = "";
      if (lng) lng.value = "";

      if (message) {
        message.textContent = saved
          ? "Success! Your report has been saved."
          : "Report received for this session only. Persistent browser storage is unavailable.";
      }
    });
  }

  displayReports();
}

// START AFTER HTML LOADS
if (document.readyState === "loading") {
  document.addEventListener(
    "DOMContentLoaded",
    initializeReports
  );
} else {
  initializeReports();
}

// SCROLL TO SECTION
function scrollToSection(id) {
  const section = document.getElementById(id);
  const header = document.querySelector("header");

  if (!section) return;

  const headerHeight = header
    ? header.offsetHeight
    : 0;

  const position =
    section.getBoundingClientRect().top +
    window.scrollY -
    headerHeight -
    10;

  window.scrollTo({
    top: Math.max(0, position),
    behavior: "smooth"
  });

  // Safely refresh map if available
  if (
    id === "map-section" &&
    typeof map !== "undefined" &&
    map
  ) {
    setTimeout(() => {
      map.invalidateSize();
    }, 500);
  }
}
