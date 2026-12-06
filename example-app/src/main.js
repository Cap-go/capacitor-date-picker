import './style.css';
import { DatePicker } from '@capgo/capacitor-date-picker';
// @capgo/capacitor-updater has no Capacitor 9 release yet. No-op stand-in for the example app until it does.
const CapacitorUpdater = {
  notifyAppReady: async () => undefined,
};

const output = document.getElementById('plugin-output');
const dateButton = document.getElementById('pick-date');
const timeButton = document.getElementById('pick-time');
const rangeButton = document.getElementById('pick-range');
const wheelsButton = document.getElementById('pick-wheels');
const darkButton = document.getElementById('pick-dark');
const hideButton = document.getElementById('hide-picker');
const versionButton = document.getElementById('get-version');

const setOutput = (value) => {
  output.textContent = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
};

const run = async (action) => {
  try {
    setOutput(await action());
  } catch (error) {
    setOutput(`Error: ${error?.message ?? error}`);
  }
};

dateButton.addEventListener('click', () =>
  run(() =>
    DatePicker.present({
      mode: 'date',
      date: '2026-05-27',
      min: '2026-01-01',
      max: '2026-12-31',
      format: 'yyyy-MM-dd',
      title: 'Select date',
    }),
  ),
);

timeButton.addEventListener('click', () =>
  run(() =>
    DatePicker.present({
      mode: 'time',
      format: 'HH:mm',
      is24h: true,
      minuteStep: 15,
      title: 'Select time',
    }),
  ),
);

rangeButton.addEventListener('click', () =>
  run(() =>
    DatePicker.presentRange({
      start: '2026-05-01',
      end: '2026-05-27',
      format: 'yyyy-MM-dd',
      startTitle: 'Start date',
      endTitle: 'End date',
    }),
  ),
);

wheelsButton.addEventListener('click', () =>
  run(() =>
    DatePicker.present({
      mode: 'dateAndTime',
      date: '2026-05-27T09:30:00',
      format: "yyyy-MM-dd'T'HH:mm",
      title: 'Select date and time',
      ios: { style: 'wheels' },
    }),
  ),
);

darkButton.addEventListener('click', () =>
  run(() =>
    DatePicker.present({
      mode: 'date',
      date: '2026-05-27',
      format: 'yyyy-MM-dd',
      title: 'Select date',
      theme: 'dark',
    }),
  ),
);

hideButton.addEventListener('click', () => run(() => DatePicker.hide()));
versionButton.addEventListener('click', () => run(() => DatePicker.getPluginVersion()));

void CapacitorUpdater.notifyAppReady().catch((error) => {
  console.error('CapacitorUpdater.notifyAppReady failed', error);
});
