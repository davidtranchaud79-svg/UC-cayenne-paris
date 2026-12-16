import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

function formatDate(date, timeZone, pattern) {
  const values = new Intl.DateTimeFormat('en-GB', {
    timeZone, year:'numeric', month:'2-digit', day:'2-digit',
    hour:'2-digit', minute:'2-digit', hourCycle:'h23'
  }).formatToParts(date);
  const parts = Object.fromEntries(values.map(({type, value}) => [type, value]));
  const names = {yyyy:'year', MM:'month', dd:'day', HH:'hour', mm:'minute'};
  return pattern.replace(/yyyy|MM|dd|HH|mm/g, token => parts[names[token]]);
}

const app = vm.createContext({
  Date, Utilities:{formatDate}, Session:{getScriptTimeZone:() => 'Europe/Paris'}
});
vm.runInContext(readFileSync(new URL('../src/Code.gs', import.meta.url), 'utf8'), app);

function checkEnd(event, expectedUTC) {
  const endsAt = Date.parse(expectedUTC);
  for (const delta of [-1, 0, 1]) {
    const actual = app.eventWindow_(event, endsAt + delta);
    assert.deepEqual({...actual}, {endsAt, finished:delta >= 0}, expectedUTC + ' Δ ' + delta);
  }
}

test('Fin à l’heure de Paris en hiver et en été, dès la milliseconde prévue', () => {
  checkEnd({Date:'2026-01-15', Heure_Fin:'19:45'}, '2026-01-15T18:45:00Z');
  checkEnd({Date:'2026-07-15', Heure_Fin:'19:45'}, '2026-07-15T17:45:00Z');
});

test('Sans heure de fin, conserver la journée entière jusqu’au prochain minuit local', () => {
  checkEnd({Date:'2026-01-15'}, '2026-01-15T23:00:00Z');
  checkEnd({Date:'2026-07-15', Heure_Debut:'18:00', Heure_Fin:''}, '2026-07-15T22:00:00Z');
  checkEnd({Date:'2026-03-29'}, '2026-03-29T22:00:00Z'); // Journée de 23 h
  checkEnd({Date:'2026-10-25'}, '2026-10-25T23:00:00Z'); // Journée de 25 h
});

test('Fin à minuit ou le lendemain, y compris au changement d’année et d’heure', () => {
  checkEnd({Date:'2026-07-15', Heure_Fin:'00:00'}, '2026-07-15T22:00:00Z');
  checkEnd({Date:'2026-12-31', Heure_Debut:'23:30', Heure_Fin:'01:45'}, '2027-01-01T00:45:00Z');
  checkEnd({Date:'2026-03-28', Heure_Debut:'23:30', Heure_Fin:'03:30'}, '2026-03-29T01:30:00Z');
  checkEnd({Date:'2026-10-24', Heure_Debut:'22:00', Heure_Fin:'03:30'}, '2026-10-25T02:30:00Z');
});

test('Heure inexistante en mars décalée à 03 h 30 et seconde occurrence de 02 h 30 en octobre', () => {
  checkEnd({Date:'2026-03-29', Heure_Fin:'02:30'}, '2026-03-29T01:30:00Z');
  checkEnd({Date:'2026-10-25', Heure_Fin:'02:30'}, '2026-10-25T01:30:00Z');
});

test('Dates de feuille en heure de Paris et anciennes heures de type Date lues en GMT', () => {
  checkEnd({
    Date:new Date('2026-07-14T22:00:00Z'),
    Heure_Debut:new Date('1899-12-30T21:15:00Z'),
    Heure_Fin:new Date('1899-12-30T00:30:00Z')
  }, '2026-07-15T22:30:00Z');
});

test('Date manquante ou invalide, heure de fin illisible ou hors limites, aucun archivage', () => {
  const nowMs = Date.parse('2030-01-01T00:00:00Z');
  const events = [
    {}, {Date:''}, {Date:'date inconnue'}, {Date:'2026-02-30'}, {Date:new Date(NaN)},
    ...['24:00', '21:60', 'soir'].map(Heure_Fin => ({Date:'2026-01-15', Heure_Fin}))
  ];
  for (const event of events) {
    assert.deepEqual({...app.eventWindow_(event, nowMs)}, {endsAt:null, finished:false}, JSON.stringify(event));
  }
});
