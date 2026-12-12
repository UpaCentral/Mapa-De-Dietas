import assert from "node:assert/strict";
import { test } from "node:test";
import "../public/clinical-security.js";

test("escapes HTML from patient fields before rendering", () => {
  const payload = `"><img src=x onerror="alert('xss')">`;

  assert.equal(
    globalThis.upaEscapeHtml(payload),
    "&quot;&gt;&lt;img src=x onerror=&quot;alert(&#39;xss&#39;)&quot;&gt;",
  );
});

test("preserves ordinary patient text", () => {
  assert.equal(globalThis.upaEscapeHtml("Paciente João"), "Paciente João");
});
