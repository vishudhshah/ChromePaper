const timeEl = document.getElementById('time');
const dateEl = document.getElementById('date');
const bgContainer = document.getElementById('background-container');
const datetimeContainer = document.getElementById('datetime-container');
const settingsTrigger = document.getElementById('settings-trigger');
const settingsModal = document.getElementById('settings-modal');
const closeSettings = document.getElementById('close-settings');

// Settings Elements
const selDisplayMode = document.getElementById('sel-display-mode');
const selTimePosition = document.getElementById('sel-time-position');
const selWallpaperFit = document.getElementById('sel-wallpaper-fit');
const selTimeFormat = document.getElementById('sel-time-format');
const inputDateFormat = document.getElementById('input-date-format');
const selSpecificWallpaper = document.getElementById('sel-specific-wallpaper');
const specificWallpaperRow = document.getElementById('specific-wallpaper-row');
const weatherContainer = document.getElementById('weather');
const weatherIcon = document.getElementById('weather-icon');
const weatherTemp = document.getElementById('weather-temp');
const weatherLocation = document.getElementById('weather-location');
const selWeatherUnit = document.getElementById('sel-weather-unit');
const btnSelectFolder = document.getElementById('btn-select-folder');
const folderStatus = document.getElementById('folder-status');

let currentWallpapers = []; // Array of FileSystemFileHandle
let settings = {
  displayMode: 'random', // 'random', 'ordered', 'specific'
  specificWallpaper: '',
  timePosition: 'bottom-right',
  wallpaperFit: 'cover', // 'cover', 'fill', 'contain'
  timeFormat: '24',
  dateFormat: 'dddd, dd mmm yyyy', // custom format string
  weatherUnit: 'celsius', // 'celsius', 'fahrenheit'
  orderedIndex: 0
};

// Toggle helper functions
function getToggleValue(el) {
  return el.querySelector('.toggle-btn.active')?.dataset.value ?? '';
}
function setToggleValue(el, value) {
  el.querySelectorAll('.toggle-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.value === value);
  });
}

// IndexedDB Helper Functions
function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('ChromePaperDB', 1);
    request.onupgradeneeded = (e) => {
      e.target.result.createObjectStore('handles');
    };
    request.onsuccess = (e) => resolve(e.target.result);
    request.onerror = (e) => reject(e.target.error);
  });
}

async function saveDirectoryHandle(handle) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('handles', 'readwrite');
    const store = tx.objectStore('handles');
    const request = store.put(handle, 'wallpaperDir');
    request.onsuccess = () => resolve();
    request.onerror = () => reject();
  });
}

async function getDirectoryHandle() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('handles', 'readonly');
    const store = tx.objectStore('handles');
    const request = store.get('wallpaperDir');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null); // Return null if not found
  });
}

async function verifyPermission(fileHandle, withInteraction) {
  const options = { mode: 'read' };
  if ((await fileHandle.queryPermission(options)) === 'granted') {
    return true;
  }
  if (withInteraction && (await fileHandle.requestPermission(options)) === 'granted') {
    return true;
  }
  return false;
}

// Weather logic
function getWeatherEmoji(code) {
  if (code === 0) return '☀️';
  if (code === 1 || code === 2 || code === 3) return '⛅️';
  if (code >= 45 && code <= 48) return '🌫️';
  if (code >= 51 && code <= 67) return '🌧️';
  if (code >= 71 && code <= 77) return '❄️';
  if (code >= 80 && code <= 82) return '🌧️';
  if (code >= 85 && code <= 86) return '❄️';
  if (code >= 95 && code <= 99) return '⛈️';
  return '☁️';
}

function displayWeather(data) {
  weatherContainer.classList.remove('hidden');
  weatherIcon.textContent = getWeatherEmoji(data.code);
  const unit = settings.weatherUnit === 'fahrenheit' ? '°F' : '°C';
  weatherTemp.textContent = `${data.temp}${unit}`;
  if (data.location) {
    weatherLocation.textContent = data.location;
  } else {
    weatherLocation.textContent = '';
  }
}

function fetchWeather(force = false) {
  chrome.storage.local.get(['weatherData', 'weatherTimestamp'], (res) => {
    const now = Date.now();
    // Cache for 30 minutes (1800000ms)
    // We also force a refresh if the unit has changed since the last fetch
    if (!force && res.weatherData && res.weatherTimestamp && (now - res.weatherTimestamp < 1800000)) {
      if (res.weatherData.unit === settings.weatherUnit) {
        displayWeather(res.weatherData);
        return;
      }
    }

    if (navigator.geolocation) {
      if (force) {
        weatherLocation.textContent = 'Refreshing...';
        weatherContainer.style.opacity = '0.5';
      }

      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const lat = position.coords.latitude;
          const lon = position.coords.longitude;
          
          try {
            const unitParam = settings.weatherUnit === 'fahrenheit' ? 'fahrenheit' : 'celsius';
            // Fetch weather and location in parallel
            const [weatherRes, locationRes] = await Promise.all([
              fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true&temperature_unit=${unitParam}`),
              fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`)
            ]);
            
            const weatherData = await weatherRes.json();
            const locationData = await locationRes.json();
            
            if (weatherData && weatherData.current_weather) {
              // Improve location accuracy by checking for more specific names
              const locality = locationData.locality || locationData.city || locationData.principalSubdivision || '';
              const weather = {
                temp: Math.round(weatherData.current_weather.temperature),
                code: weatherData.current_weather.weathercode,
                location: locality,
                unit: settings.weatherUnit
              };
              chrome.storage.local.set({ weatherData: weather, weatherTimestamp: now });
              displayWeather(weather);

              if (force) {
                weatherContainer.style.opacity = '1';
                weatherLocation.textContent = 'Updated!';
                setTimeout(() => {
                  weatherLocation.textContent = locality;
                }, 2000);
              }
            }
          } catch (err) {
            console.error('Weather/Location fetch error:', err);
            if (force) {
              weatherContainer.style.opacity = '1';
              weatherLocation.textContent = 'Error refreshing';
              setTimeout(() => {
                chrome.storage.local.get(['weatherData'], (r) => {
                  if (r.weatherData) displayWeather(r.weatherData);
                });
              }, 2000);
            }
          }
        },
        (error) => {
          console.warn('Geolocation error:', error.code, error.message);
          // Fall back to cached weather data if available
          chrome.storage.local.get(['weatherData'], (r) => {
            if (r.weatherData) {
              displayWeather(r.weatherData);
              if (force) {
                weatherContainer.style.opacity = '1';
                weatherLocation.textContent = 'Location unavailable';
                setTimeout(() => {
                  if (r.weatherData.location) weatherLocation.textContent = r.weatherData.location;
                }, 2000);
              }
            } else {
              weatherContainer.classList.add('hidden');
              if (force) weatherContainer.style.opacity = '1';
            }
          });
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    }
  });
}

// Update Date & Time
function updateTime() {
  const now = new Date();
  
  if (settings.timeFormat === '24') {
    timeEl.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  } else {
    timeEl.textContent = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true });
  }

  if (!settings.dateFormat || settings.dateFormat.trim() === '') {
    dateEl.style.display = 'none';
  } else {
    dateEl.style.display = 'block';
    
    const map = {
      yyyy: now.getFullYear(),
      yy: String(now.getFullYear()).slice(-2),
      mmmm: now.toLocaleDateString('en-US', { month: 'long' }),
      mmm: now.toLocaleDateString('en-US', { month: 'short' }),
      mm: String(now.getMonth() + 1).padStart(2, '0'),
      m: now.getMonth() + 1,
      dddd: now.toLocaleDateString('en-US', { weekday: 'long' }),
      ddd: now.toLocaleDateString('en-US', { weekday: 'short' }),
      dd: String(now.getDate()).padStart(2, '0'),
      d: now.getDate()
    };
    
    const tokens = /yyyy|yy|mmmm|mmm|mm|m|dddd|ddd|dd|d/ig;
    dateEl.textContent = settings.dateFormat.replace(tokens, match => map[match.toLowerCase()]);
  }
}

// Load Settings from Chrome Storage
function loadSettings(callback) {
  chrome.storage.local.get(['displayMode', 'specificWallpaper', 'timePosition', 'wallpaperFit', 'timeFormat', 'dateFormat', 'weatherUnit', 'orderedIndex'], (res) => {
    if (res.displayMode) settings.displayMode = res.displayMode;
    if (res.specificWallpaper) settings.specificWallpaper = res.specificWallpaper;
    if (res.timePosition) settings.timePosition = res.timePosition;
    if (res.wallpaperFit) settings.wallpaperFit = res.wallpaperFit;
    if (res.timeFormat) settings.timeFormat = res.timeFormat;
    if (res.dateFormat !== undefined) settings.dateFormat = res.dateFormat;
    if (res.weatherUnit) settings.weatherUnit = res.weatherUnit;
    if (res.orderedIndex !== undefined) settings.orderedIndex = res.orderedIndex;

    // Apply basic settings
    selDisplayMode.value = settings.displayMode;
    selTimePosition.value = settings.timePosition;
    selWallpaperFit.value = settings.wallpaperFit;
    setToggleValue(selTimeFormat, settings.timeFormat);
    inputDateFormat.value = settings.dateFormat;
    setToggleValue(selWeatherUnit, settings.weatherUnit);
    applyTimePosition(settings.timePosition);
    updateTime(); // update immediately
    
    toggleSpecificRow();
    if (callback) callback();
  });
}

// Save Settings to Chrome Storage
function saveSettings() {
  chrome.storage.local.set({
    displayMode: selDisplayMode.value,
    specificWallpaper: selSpecificWallpaper.value,
    timePosition: selTimePosition.value,
    wallpaperFit: selWallpaperFit.value,
    timeFormat: getToggleValue(selTimeFormat),
    dateFormat: inputDateFormat.value,
    weatherUnit: getToggleValue(selWeatherUnit),
    orderedIndex: settings.orderedIndex
  });
}

function toggleSpecificRow() {
  if (selDisplayMode.value === 'specific') {
    specificWallpaperRow.classList.remove('hidden');
  } else {
    specificWallpaperRow.classList.add('hidden');
  }
}

function applyTimePosition(pos) {
  datetimeContainer.className = '';
  datetimeContainer.classList.add('pos-' + pos);
}

// Read wallpapers from File System API
async function fetchAvailableWallpapers(withInteraction = false) {
  const dirHandle = await getDirectoryHandle();
  if (!dirHandle) {
    folderStatus.textContent = 'No local folder selected yet.';
    return [];
  }
  
  const hasPerm = await verifyPermission(dirHandle, withInteraction);
  if (!hasPerm) {
    folderStatus.textContent = 'Permission needed to read folder contents.';
    return [];
  }
  
  folderStatus.textContent = `Folder: ${dirHandle.name}`;
  const files = [];
  try {
    for await (const entry of dirHandle.values()) {
      if (entry.kind === 'file') {
        const isImage = entry.name.match(/\.(jpg|jpeg|png|webp|gif|avif)$/i);
        if (isImage) {
          files.push(entry);
        }
      }
    }
  } catch (e) {
    console.error('Error reading dir:', e);
    folderStatus.textContent = 'Folder error or access denied.';
    return [];
  }
  
  // Sort alphabetically so 'ordered' mode makes sense
  files.sort((a, b) => a.name.localeCompare(b.name));
  return files;
}

async function initWallpapers(withInteraction = false) {
  try {
    currentWallpapers = await fetchAvailableWallpapers(withInteraction);
    
    // Populate dropdown
    selSpecificWallpaper.innerHTML = '';
    if (currentWallpapers.length === 0) {
      selSpecificWallpaper.innerHTML = '<option value="">No wallpapers found</option>';
    } else {
      currentWallpapers.forEach(wp => {
        const opt = document.createElement('option');
        opt.value = wp.name;
        opt.textContent = wp.name;
        selSpecificWallpaper.appendChild(opt);
      });
      // Set dropdown to saved specific wallpaper if it exists
      if (settings.specificWallpaper && currentWallpapers.some(w => w.name === settings.specificWallpaper)) {
        selSpecificWallpaper.value = settings.specificWallpaper;
      } else {
        selSpecificWallpaper.value = currentWallpapers[0].name;
        settings.specificWallpaper = currentWallpapers[0].name; // fallback
      }
    }

    setWallpaper();
  } catch(e) {
    console.error('Error fetching wallpapers:', e);
  }
}

function applyWallpaperFit() {
  if (settings.wallpaperFit === 'cover') {
    bgContainer.style.backgroundSize = 'cover';
    bgContainer.style.backgroundRepeat = 'no-repeat';
  } else if (settings.wallpaperFit === 'fill') {
    bgContainer.style.backgroundSize = '100% 100%';
    bgContainer.style.backgroundRepeat = 'no-repeat';
  } else if (settings.wallpaperFit === 'contain') {
    bgContainer.style.backgroundSize = 'contain';
    bgContainer.style.backgroundRepeat = 'no-repeat';
  }
}

async function setWallpaper() {
  applyWallpaperFit();

  if (currentWallpapers.length === 0) {
    // Show default wallpaper if no folder or empty folder is selected
    const bgUrl = chrome.runtime.getURL('Wallpapers/default.png');
    bgContainer.style.backgroundImage = `url("${bgUrl}")`;
    return;
  }

  let chosenHandle = currentWallpapers[0];
  
  if (settings.displayMode === 'random') {
    const randomIndex = Math.floor(Math.random() * currentWallpapers.length);
    chosenHandle = currentWallpapers[randomIndex];
  } else if (settings.displayMode === 'ordered') {
    if (settings.orderedIndex >= currentWallpapers.length) {
      settings.orderedIndex = 0;
    }
    chosenHandle = currentWallpapers[settings.orderedIndex];
    // advance index for next time (when new tab is opened again)
    settings.orderedIndex = (settings.orderedIndex + 1) % currentWallpapers.length;
    chrome.storage.local.set({ orderedIndex: settings.orderedIndex });
  } else if (settings.displayMode === 'specific') {
    const found = currentWallpapers.find(w => w.name === settings.specificWallpaper);
    if (found) {
      chosenHandle = found;
    }
  }

  try {
    const file = await chosenHandle.getFile();
    const bgUrl = URL.createObjectURL(file);
    bgContainer.style.backgroundImage = `url("${bgUrl}")`;
  } catch (e) {
    console.error('Failed to get file from handle', e);
  }
}

// Event Listeners
settingsTrigger.addEventListener('click', () => {
  settingsModal.classList.remove('hidden');
});

closeSettings.addEventListener('click', () => {
  settingsModal.classList.add('hidden');
  saveSettings();
});

// Close modal when clicking outside (on the backdrop)
settingsModal.addEventListener('click', (e) => {
  if (e.target === settingsModal) {
    settingsModal.classList.add('hidden');
    saveSettings();
  }
});

btnSelectFolder.addEventListener('click', async () => {
  try {
    // Show directory picker
    const dirHandle = await window.showDirectoryPicker({
      mode: 'read'
    });
    // Save to IndexedDB
    await saveDirectoryHandle(dirHandle);
    
    // Re-initialize wallpapers and apply
    await initWallpapers(true);
  } catch (err) {
    if (err.name === 'AbortError') {
      console.log('Folder selection cancelled by user.');
    } else {
      console.error('Error selecting folder:', err);
    }
  }
});

// Settings Changes
selDisplayMode.addEventListener('change', () => {
  settings.displayMode = selDisplayMode.value;
  toggleSpecificRow();
  saveSettings();
  setWallpaper();
});

selTimePosition.addEventListener('change', () => {
  settings.timePosition = selTimePosition.value;
  applyTimePosition(selTimePosition.value);
  saveSettings();
});

selWallpaperFit.addEventListener('change', () => {
  settings.wallpaperFit = selWallpaperFit.value;
  saveSettings();
  applyWallpaperFit();
});

selTimeFormat.addEventListener('click', (e) => {
  if (!e.target.classList.contains('toggle-btn')) return;
  setToggleValue(selTimeFormat, e.target.dataset.value);
  settings.timeFormat = getToggleValue(selTimeFormat);
  saveSettings();
  updateTime();
});

inputDateFormat.addEventListener('input', () => {
  settings.dateFormat = inputDateFormat.value;
  saveSettings();
  updateTime();
});

selWeatherUnit.addEventListener('click', (e) => {
  if (!e.target.classList.contains('toggle-btn')) return;
  setToggleValue(selWeatherUnit, e.target.dataset.value);
  settings.weatherUnit = getToggleValue(selWeatherUnit);
  saveSettings();
  fetchWeather(true); // Force refresh to get new unit
});

selSpecificWallpaper.addEventListener('change', () => {
  settings.specificWallpaper = selSpecificWallpaper.value;
  saveSettings();
  if (settings.displayMode === 'specific') {
    setWallpaper();
  }
});

// Init
weatherContainer.addEventListener('click', () => fetchWeather(true));
setInterval(updateTime, 1000);
updateTime();
loadSettings(() => {
  initWallpapers(false);
  fetchWeather(false);
});
