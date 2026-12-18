/**
 * CHM-SFD Google Drive reference synchronization.
 * Reads the two approved source workbooks without modifying either original.
 *
 * Required Script Properties:
 *   CHM_REFERENCE_SYNC_URL    e.g. https://<preview-host>/api/reference-import
 *   CHM_REFERENCE_SYNC_SECRET same value as the server-side CHM_REFERENCE_SYNC_SECRET
 *
 * Enable the Advanced Google service "Drive API" (v3) before running.
 */
const CHM_REFERENCE_FILES = [
  { kind: "locations", id: "1ffqU0Jn5q6n9rHIxX7pLzfZO-PILQsgs", name: "المواقع.xlsx" },
  { kind: "projects", id: "1ShVONcFSl-bqRxBdiKd-SWcfUojFrQY2", name: "المشاريع.xlsx" },
];

const CHM_GOOGLE_SHEET_MIME = "application/vnd.google-apps.spreadsheet";

function chmNormalizeHeader(value) {
  return String(value || "").normalize("NFKC")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/[\s_\-./\\]+/g, "")
    .toLowerCase();
}

function chmIsBlankRow(row) {
  return row.every(value => String(value || "").trim() === "");
}

function chmFindHeaderRow(values, kind) {
  const max = Math.min(values.length, 20);
  for (let i = 0; i < max; i++) {
    const headers = values[i].map(chmNormalizeHeader);
    const hasNumber = headers.includes(chmNormalizeHeader("رقم المشروع"));
    const hasProjectName = headers.includes(chmNormalizeHeader("اسم المشروع")) ||
      headers.includes(chmNormalizeHeader("اسم المشروع بالعربي"));
    const hasLocations = ["المحافظة", "المديرية", "العزلة"]
      .every(name => headers.includes(chmNormalizeHeader(name))) &&
      (headers.includes(chmNormalizeHeader("القرية/الحي")) ||
       headers.includes(chmNormalizeHeader("القرية")) ||
       headers.includes(chmNormalizeHeader("الحي")));
    if (kind === "projects" && hasNumber && hasProjectName) return i;
    if (kind === "locations" && hasLocations) return i;
  }
  throw new Error("لم يتم العثور على صف العناوين المتوقع في ملف " + kind);
}

function chmReadWorkbookFile(source) {
  const original = DriveApp.getFileById(source.id);
  const blob = original.getBlob();
  const temporary = Drive.Files.create({
    name: "CHM-SFD-TEMP-" + source.kind + "-" + new Date().getTime(),
    mimeType: CHM_GOOGLE_SHEET_MIME,
  }, blob);

  try {
    const spreadsheet = SpreadsheetApp.openById(temporary.id);
    let chosen = null;
    let headerRowIndex = -1;
    let matrix = null;

    spreadsheet.getSheets().some(sheet => {
      const values = sheet.getDataRange().getDisplayValues();
      if (!values.length) return false;
      try {
        const index = chmFindHeaderRow(values, source.kind);
        chosen = sheet;
        headerRowIndex = index;
        matrix = values;
        return true;
      } catch (_) {
        return false;
      }
    });

    if (!chosen || !matrix || headerRowIndex < 0) {
      throw new Error("لم يعثر على ورقة تحتوي عناوين البيانات المطلوبة في " + source.name);
    }

    const headers = matrix[headerRowIndex].map(value => String(value || "").trim());
    const rows = matrix.slice(headerRowIndex + 1).filter(row => !chmIsBlankRow(row));
    if (!rows.length) throw new Error("الملف لا يحتوي سجلات بيانات بعد صف العناوين.");

    return {
      kind: source.kind,
      sourceFileId: source.id,
      sourceFileName: original.getName() || source.name,
      sheetName: chosen.getName(),
      headers: headers,
      rows: rows,
    };
  } finally {
    // The temporary converted copy is trashed; the original Excel file is never modified.
    Drive.Files.update({ trashed: true }, temporary.id);
  }
}

function chmSendReferenceBatch(source) {
  const properties = PropertiesService.getScriptProperties();
  const url = properties.getProperty("CHM_REFERENCE_SYNC_URL");
  const secret = properties.getProperty("CHM_REFERENCE_SYNC_SECRET");
  if (!url || !secret) {
    throw new Error("يجب ضبط CHM_REFERENCE_SYNC_URL و CHM_REFERENCE_SYNC_SECRET في Script Properties.");
  }

  const batch = chmReadWorkbookFile(source);
  const payload = {
    kind: batch.kind,
    sourceFileId: batch.sourceFileId,
    sourceFileName: batch.sourceFileName,
    sheetName: batch.sheetName,
    headers: batch.headers,
    rows: batch.rows,
  };
  const send = function(dryRun) {
    const response = UrlFetchApp.fetch(url, {
      method: "post",
      contentType: "application/json",
      headers: { "X-CHM-Sync-Secret": secret },
      payload: JSON.stringify(Object.assign({}, payload, { dryRun: dryRun })),
      muteHttpExceptions: true,
    });
    const status = response.getResponseCode();
    const responseText = response.getContentText();
    if (status < 200 || status >= 300) {
      throw new Error("فشل فحص/استيراد " + source.name + " (HTTP " + status + "): " + responseText.slice(0, 1000));
    }
    const result = JSON.parse(responseText);
    if (!result.success) throw new Error(result.error || "رفض الخادم دفعة " + source.name);
    return result;
  };

  const preview = send(true);
  if (!preview.importedRows || preview.importedRows < 1) {
    throw new Error("لم ينتج فحص " + source.name + " أي سجلات صالحة؛ لم يتم تحديث قاعدة البيانات.");
  }
  const imported = send(false);
  return { preview: preview, imported: imported };
}

/** Run manually to synchronize both independent workbooks. */
function syncAllReferences() {
  const results = [];
  CHM_REFERENCE_FILES.forEach(source => {
    try {
      const result = chmSendReferenceBatch(source);
      results.push({ kind: source.kind, success: true, result: result });
      console.log(JSON.stringify(results[results.length - 1]));
    } catch (error) {
      results.push({ kind: source.kind, success: false, error: String(error) });
      console.error(source.name + ": " + error);
    }
  });
  return results;
}

/** Optional: install a daily 02:00 trigger after the first successful manual test. */
function installDailyReferenceSyncTrigger() {
  ScriptApp.getProjectTriggers()
    .filter(trigger => trigger.getHandlerFunction() === "syncAllReferences")
    .forEach(trigger => ScriptApp.deleteTrigger(trigger));
  ScriptApp.newTrigger("syncAllReferences").timeBased().everyDays(1).atHour(2).create();
  return "تم إنشاء مشغل المزامنة اليومية الساعة 02:00 وفق المنطقة الزمنية للمشروع.";
}
