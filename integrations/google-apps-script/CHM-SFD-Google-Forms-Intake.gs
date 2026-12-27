/**
 * CHM-SFD Google Forms -> central operational intake.
 *
 * Install an installable "From spreadsheet / On form submit" trigger for
 * chmSubmitGoogleForm. Configure all values in Script Properties; never put
 * the API key in this source file.
 *
 * Required Script Properties:
 *   CHM_INTAKE_URL              https://<preview-host>/api/public/intake
 *   CHM_INTAKE_API_KEY          same value as CHM_PUBLIC_INTAKE_API_KEY in Vercel
 *   CHM_INTAKE_BRANCH           canonical branch key or Arabic branch name
 *   CHM_INTAKE_MODULE           OPERATIONS | FIELD_ADMINISTRATION |
 *                               AWARENESS_REPORT | BOX_OPENING_MINUTES |
 *                               MONITORING | INVENTORY
 *   CHM_INTAKE_FIELD_MAP_JSON   JSON object: API field -> exact Google Form question
 * Optional:
 *   CHM_INTAKE_ATTACHMENT_FIELD exact file-upload question title
 *
 * Uploaded Drive files are copied as multipart attachments; the original
 * Google Form, response sheet and Drive files are never modified or deleted.
 */

function chmFormProperties_() {
  const p = PropertiesService.getScriptProperties();
  const url = p.getProperty("CHM_INTAKE_URL");
  const key = p.getProperty("CHM_INTAKE_API_KEY");
  const branch = p.getProperty("CHM_INTAKE_BRANCH");
  const module = p.getProperty("CHM_INTAKE_MODULE");
  if (!url || !key || !branch || !module) {
    throw new Error("اضبط CHM_INTAKE_URL وCHM_INTAKE_API_KEY وCHM_INTAKE_BRANCH وCHM_INTAKE_MODULE في Script Properties.");
  }
  if (!/^https:\/\//i.test(url) || !/\/api\/public\/intake(?:\?|$)/.test(url)) {
    throw new Error("CHM_INTAKE_URL يجب أن يكون رابط HTTPS كاملاً وينتهي بـ /api/public/intake.");
  }
  const allowed = ["OPERATIONS", "FIELD_ADMINISTRATION", "AWARENESS_REPORT", "BOX_OPENING_MINUTES", "MONITORING", "INVENTORY"];
  if (allowed.indexOf(module) < 0) throw new Error("CHM_INTAKE_MODULE غير معتمد.");
  return { url: url, key: key, branch: branch, module: module,
    fieldMap: JSON.parse(p.getProperty("CHM_INTAKE_FIELD_MAP_JSON") || "{}"),
    attachmentField: p.getProperty("CHM_INTAKE_ATTACHMENT_FIELD") || "" };
}

function chmEventValues_(e) {
  if (e && e.namedValues) return e.namedValues;
  const result = {};
  if (e && e.response && e.response.getItemResponses) {
    e.response.getItemResponses().forEach(item => {
      result[item.getItem().getTitle()] = [item.getResponse()];
    });
  }
  return result;
}

function chmFirstValue_(values, title) {
  const value = values[title];
  if (Array.isArray(value)) return value.map(String).join("، ").trim();
  return value == null ? "" : String(value).trim();
}

function chmDriveIds_(value) {
  const matches = String(value || "").match(/[-\\w]{25,}/g) || [];
  return Array.from(new Set(matches));
}

function chmBytesAppend_(target, source) {
  for (let i = 0; i < source.length; i++) target.push(source[i]);
}

function chmMultipart_(payload, files) {
  const boundary = "----CHMSFD" + Utilities.getUuid().replace(/-/g, "");
  const bytes = [];
  const appendText = text => chmBytesAppend_(bytes, Utilities.newBlob(text, "text/plain").getBytes());
  appendText("--" + boundary + "\r\n");
  appendText('Content-Disposition: form-data; name="payload"\r\n');
  appendText("Content-Type: application/json; charset=utf-8\r\n\r\n");
  appendText(JSON.stringify(payload) + "\r\n");
  files.forEach(file => {
    const safeName = file.name.replace(/["\\r\\n]/g, "_").slice(0, 180);
    appendText("--" + boundary + "\r\n");
    appendText('Content-Disposition: form-data; name="attachments"; filename="' + safeName + '"\r\n');
    appendText("Content-Type: " + file.mimeType + "\r\n\r\n");
    chmBytesAppend_(bytes, file.blob.getBytes());
    appendText("\r\n");
  });
  appendText("--" + boundary + "--\r\n");
  return { boundary: boundary, bytes: bytes };
}

/**
 * Installable trigger handler. Configure the exact question labels in
 * CHM_INTAKE_FIELD_MAP_JSON, e.g. {"type":"نوع العملية","applicantName":"اسم مقدم العملية"}.
 */
function chmSubmitGoogleForm(e) {
  const config = chmFormProperties_();
  const values = chmEventValues_(e);
  const payload = {
    module: config.module,
    source: "GOOGLE_FORMS",
    branch: config.branch,
    sourceReference: "",
  };

  Object.keys(config.fieldMap).forEach(apiField => {
    const questionTitle = config.fieldMap[apiField];
    const value = chmFirstValue_(values, questionTitle);
    if (value !== "") payload[apiField] = value;
  });

  let sourceReference = "";
  if (e && e.response && e.response.getId) {
    sourceReference = e.response.getId();
  } else if (e && e.range) {
    const sheet = e.range.getSheet();
    sourceReference = sheet.getParent().getId() + ":" + sheet.getSheetId() + ":" + e.range.getRow();
  } else {
    throw new Error("لم يمكن تحديد معرف ثابت لاستجابة النموذج؛ استخدم مشغّل إرسال النموذج من جدول الردود.");
  }
  payload.sourceReference = sourceReference;

  const files = [];
  if (config.attachmentField) {
    const ids = chmDriveIds_(chmFirstValue_(values, config.attachmentField));
    ids.forEach(id => {
      const file = DriveApp.getFileById(id);
      const blob = file.getBlob();
      const mimeType = blob.getContentType();
      if (["application/pdf", "image/jpeg", "image/png"].indexOf(mimeType) < 0) {
        throw new Error("مرفق النموذج غير مدعوم: " + file.getName());
      }
      files.push({ name: file.getName(), mimeType: mimeType, blob: blob, size: file.getSize() });
    });
  }
  if (files.length > 5 || files.reduce((sum, file) => sum + file.size, 0) > 4 * 1024 * 1024) {
    throw new Error("المرفقات تتجاوز الحد: حتى 5 ملفات وبإجمالي 4 ميجابايت.");
  }

  const idempotencyKey = "GOOGLE_FORMS:" + sourceReference;
  const multipart = chmMultipart_(payload, files);
  const response = UrlFetchApp.fetch(config.url, {
    method: "post",
    contentType: "multipart/form-data; boundary=" + multipart.boundary,
    headers: {
      "x-chm-intake-key": config.key,
      "Idempotency-Key": idempotencyKey
    },
    payload: multipart.bytes,
    muteHttpExceptions: true
  });
  const status = response.getResponseCode();
  const text = response.getContentText();
  let result = {};
  try { result = JSON.parse(text); } catch (_) {}
  if (status < 200 || status >= 300) {
    throw new Error("رفض CHM-SFD إرسال النموذج (HTTP " + status + "): " + text.slice(0, 700));
  }
  console.log(JSON.stringify({
    success: true,
    submissionNumber: result.item && result.item.submissionNumber || "",
    duplicate: result.duplicate === true,
    sourceReference: sourceReference,
    attachmentCount: files.length
  }));
  return result;
}
