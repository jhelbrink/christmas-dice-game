/**
 * @OnlyCurrentDoc  Limits the script's permission to this one spreadsheet instead of all your spreadsheets.
 *
 * Christmas Dice Game: Google Sheets connector.
 *
 * Setup (once per sheet):
 *  1. In the sheet: Extensions > Apps Script, replace the contents of Code.gs with this file, save.
 *  2. Deploy > New deployment > type "Web app". Execute as: Me. Who has access: Anyone.
 *  3. Authorize, copy the web app URL (ends in /exec) and paste it into the game's setup screen.
 *
 * Sheet format (tabs are created if missing; row 1 is a header and is skipped when reading):
 *  - Players: names in column A
 *  - Gifts:   A = nickname (shown in the game), B = real gift, C = from (who brought it)
 *  - Standings: overwritten live by the game
 *  - Results:   overwritten live by the game (who holds which gift, with real name and giver)
 *  - Dice:      overwritten live by the game (how often each face was rolled)
 *  - Log:       every game event is appended here
 *
 * Anyone with the /exec URL can read the Players/Gifts tabs and write game data, so only share it with the players.
 */

function doGet() {
  const gifts = readRows('Gifts', ['Nickname', 'Real gift', 'From'])
    .map(r => ({ nickname: r[0], real: r[1] || r[0], from: r[2] }))
    .filter(g => g.nickname);
  return json({ players: readRows('Players', ['Player']).map(r => r[0]).filter(String), gifts });
}

function doPost(e) {
  const data = JSON.parse(e.postData.contents);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000); // saves from the game never overlap, but be safe
  try {
    overwrite('Standings', data.standings);
    overwrite('Results', data.results);
    overwrite('Dice', data.dice);
    if (data.events && data.events.length) {
      const log = tab('Log', ['Time', 'Game', 'Event']);
      log.getRange(log.getLastRow() + 1, 1, data.events.length, 3).setValues(data.events.map(safeRow));
    }
  } finally {
    lock.releaseLock();
  }
  return json({ ok: true });
}

function readRows(name, header) {
  const sheet = tab(name, header);
  if (sheet.getLastRow() < 2) return [];
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, header.length).getValues()
    .map(r => r.map(v => String(v).trim()));
}

function overwrite(name, rows) {
  if (!rows || !rows.length) return;
  const sheet = tab(name, []);
  sheet.clearContents();
  sheet.getRange(1, 1, rows.length, rows[0].length).setValues(rows.map(safeRow));
  sheet.getRange(1, 1, 1, rows[0].length).setFontWeight('bold');
}

function tab(name, header) {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = book.getSheetByName(name);
  if (!sheet) {
    sheet = book.insertSheet(name);
    if (header.length) sheet.appendRow(header);
  }
  return sheet;
}

// Names starting with = + - @ would otherwise be run as formulas.
function safeRow(row) {
  return row.map(v => (typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v));
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
