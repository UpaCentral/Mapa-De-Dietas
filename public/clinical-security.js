const htmlEntities = Object.freeze({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
});

globalThis.upaEscapeHtml = function upaEscapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => {
    return htmlEntities[character];
  });
};
