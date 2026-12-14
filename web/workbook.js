import { strToU8, zipSync } from "./zip.js";
const escape = (v) =>
  String(v ?? "")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
export function workbook({ rows, events, plan }) {
  const sheets = {
    Requirements: [
      [
        "ID",
        "Source line",
        "Original text",
        "Interpretation",
        "Priority",
        "Potential severity",
      ],
      ...rows.map((c) => [
        c.id,
        c.line,
        c.source,
        c.requirement,
        c.priority,
        c.severity,
      ]),
    ],
    Scenarios: [
      ["Scenario", "Requirement", "Type", "Behavior"],
      ...rows.map((c) => [
        "TS-" + c.id,
        c.id,
        c.kind,
        c.requirement || c.source,
      ]),
    ],
    Cases: [
      ["Case", "Scenario", "Check", "Expected", "Status", "Detail"],
      ...rows.map((c) => [
        "TC-" + c.id,
        "TS-" + c.id,
        c.check,
        c.expected,
        c.status || "Unexecuted",
        c.reason,
      ]),
    ],
    Automation: [
      ["Approved case", "Check", "Expected"],
      ...plan.map((c) => [c.id, c.check, c.expected]),
    ],
    Execution: [
      ["UTC time", "Case", "Status", "Event", "Screenshot"],
      ...events.map((e, i) => [
        e.at,
        e.id,
        e.status,
        e.message,
        e.frame ? "frame-" + i + ".png" : "",
      ]),
    ],
    Traceability: [
      ["Requirement", "Scenario", "Case", "Result"],
      ...rows.map((c) => [
        c.id,
        "TS-" + c.id,
        "TC-" + c.id,
        c.status || "Unexecuted",
      ]),
    ],
  };
  const ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
    rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const entries = {},
    add = (name, xml) =>
      (entries[name] = strToU8('<?xml version="1.0" encoding="UTF-8"?>' + xml));
  const relationships = (text) =>
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    text +
    "</Relationships>";
  const each = (fn) =>
    Object.keys(sheets)
      .map((s, i) => fn(s, i + 1))
      .join("");
  add(
    "[Content_Types].xml",
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      each(
        (s, i) =>
          `<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
      ) +
      "</Types>",
  );
  add(
    "_rels/.rels",
    relationships(
      `<Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/>`,
    ),
  );
  add(
    "xl/workbook.xml",
    `<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets>` +
      each((s, i) => `<sheet name="${s}" sheetId="${i}" r:id="rId${i}"/>`) +
      "</sheets></workbook>",
  );
  add(
    "xl/_rels/workbook.xml.rels",
    relationships(
      each(
        (s, i) =>
          `<Relationship Id="rId${i}" Type="${rel}/worksheet" Target="worksheets/sheet${i}.xml"/>`,
      ),
    ),
  );
  each((s, i) =>
    add(
      "xl/worksheets/sheet" + i + ".xml",
      `<worksheet xmlns="${ns}"><cols><col min="1" max="6" width="28" customWidth="1"/></cols><sheetData>` +
        sheets[s]
          .map(
            (record, y) =>
              `<row r="${y + 1}">` +
              record
                .map(
                  (v, x) =>
                    `<c r="${String.fromCharCode(65 + x)}${y + 1}" t="inlineStr"><is><t>${escape(v)}</t></is></c>`,
                )
                .join("") +
              "</row>",
          )
          .join("") +
        "</sheetData></worksheet>",
    ),
  );
  return zipSync(entries);
}
