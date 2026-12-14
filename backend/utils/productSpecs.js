// Pure helpers for product specifications, shared by models and controllers.

// "Power: 2 kW" lines become label/value pairs; other lines are kept as general specifications
const parseSpecifications = (text) =>
  String(text || "")
    .split(/\r?\n|;/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const m = line.match(/^([^:：]{1,60})[:：]\s*(.+)$/);
      return m ? { label: m[1].trim(), value: m[2].trim() } : { label: "Specification", value: line };
    })
    .slice(0, 40);

// Label/value pairs back to the plain-text form ("Label: value" per line)
const specsToText = (specs) =>
  (Array.isArray(specs) ? specs : [])
    .filter((s) => s && s.label && s.value)
    .map((s) => `${s.label}: ${s.value}`)
    .join("\n");

module.exports = { parseSpecifications, specsToText };
