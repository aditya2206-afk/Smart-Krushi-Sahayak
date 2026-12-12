import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import vm from "node:vm";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const sourceRoot = path.resolve("src");
const i18nPath = path.join(sourceRoot, "lib", "skl", "i18n.ts");

function normalize(value) {
  return value.replace(/\s+/g, " ").trim();
}

function loadTranslations() {
  const source = fs.readFileSync(i18nPath, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;
  const sandbox = { exports: {}, module: { exports: {} }, require };
  sandbox.module.exports = sandbox.exports;
  vm.runInNewContext(compiled, sandbox, { filename: i18nPath });
  return sandbox.exports.TRANSLATIONS;
}

function sourceFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(file);
    return /\.(?:ts|tsx)$/.test(file) && file !== i18nPath ? [file] : [];
  });
}

function staticStrings(node, sourceFile, result) {
  if (
    (ts.isStringLiteralLike(node) || ts.isNoSubstitutionTemplateLiteral(node)) &&
    node.text.trim()
  ) {
    result.add(normalize(node.text));
    return;
  }
  if (ts.isConditionalExpression(node)) {
    staticStrings(node.whenTrue, sourceFile, result);
    staticStrings(node.whenFalse, sourceFile, result);
  }
}

function isTranslationCall(node, sourceFile) {
  return (
    ts.isCallExpression(node) &&
    ["t", "formatT"].includes(node.expression.getText(sourceFile))
  );
}

function renderedStringLiterals(node, sourceFile, onString) {
  if (
    ts.isStringLiteralLike(node) &&
    /[A-Za-z]/.test(node.text) &&
    !(ts.isCallExpression(node.parent) && node.parent.expression.getText(sourceFile) === "t")
  ) {
    onString(node);
    return;
  }
  if (ts.isConditionalExpression(node)) {
    renderedStringLiterals(node.whenTrue, sourceFile, onString);
    renderedStringLiterals(node.whenFalse, sourceFile, onString);
    return;
  }
  if (ts.isBinaryExpression(node)) {
    if (node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken ||
        node.operatorToken.kind === ts.SyntaxKind.BarBarToken ||
        node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken) {
      renderedStringLiterals(node.right, sourceFile, onString);
    } else if (node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      renderedStringLiterals(node.left, sourceFile, onString);
      renderedStringLiterals(node.right, sourceFile, onString);
    }
    return;
  }
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isNonNullExpression(node)) {
    renderedStringLiterals(node.expression, sourceFile, onString);
    return;
  }
  if (ts.isTemplateExpression(node)) {
    const text = node.head.text;
    if (/[A-Za-z]/.test(text)) onString(node.head);
    for (const span of node.templateSpans) {
      if (/[A-Za-z]/.test(span.literal.text)) onString(span.literal);
    }
    return;
  }
  if (ts.isJsxElement(node) || ts.isJsxFragment(node)) {
    ts.forEachChild(node, (child) => {
      if (ts.isJsxText(child)) return;
      renderedStringLiterals(child, sourceFile, onString);
    });
  }
}

function classifyDynamic(expression, relativeFile) {
  const text = expression.replace(/\s+/g, " ").trim();
  const file = relativeFile.replaceAll("\\", "/");

  if (file === "routes/index.tsx" && text === "l") return "user-facing text";
  if (file === "routes/index.tsx" && ["s.gov", "s.benefit"].includes(text)) {
    return "user-facing text";
  }
  if (file === "routes/index.tsx" && text === "x") return "user-facing text";
  if (file === "routes/index.tsx" && text === "s.hours") return "technical value";
  if (file === "routes/index.tsx" && text === "m.crop") return "proper noun";

  if (
    text === "n.body" ||
    (text === "q" && file === "components/skl/Chatbot.tsx") ||
    text === 'loadError ?? "Failed to load profile."' ||
    /(?:err|e)\.message|result\.message|friendlyAuthError\(|^msg$/.test(text)
  ) {
    return "user-facing text";
  }
  if (
    text === "c.documentType" ||
    text === "document" ||
    text === "props.accountStatus"
  ) {
    return "canonical value";
  }
  if (/^(?:`.*`|.*\?.*:.*)$/.test(text)) return "user-facing text";
  if (/\b(?:backendCategoryLabel|backendStatusLabel|orderStatusLabel)\(/.test(text)) {
    return "canonical value";
  }
  if (/\.(?:commodity|market|district|variety|village|location|cropName)\b/.test(text)) {
    return "proper noun";
  }
  if (/\.(?:status|category|type|unit|payment|fulfilment|buyerType|validity|kind)\b/.test(text)) {
    return /\.unit\b/.test(text) ? "technical value" : "canonical value";
  }
  if (/\.(?:date|time|updated|last)\b/.test(text)) {
    return "technical value";
  }
  if (/\.(?:text|about|adminNote)\b/.test(text)) {
    return file === "components/skl/Chatbot.tsx" ? "user-facing text" : "user-generated content";
  }
  if (/\.(?:description)\b/.test(text)) {
    return "user-facing text";
  }
  if (/\.(?:name|product)\b/.test(text)) return "proper noun";
  if (/\.(?:title|label|desc|hint|subtitle|trend)\b/.test(text)) {
    return "user-facing text";
  }
  if (/^(?:label|title|subtitle|desc|hint|trend)$/.test(text)) return "user-facing text";

  const known = new Map([
    ["unit", "canonical value"],
    ["delivery", "canonical value"],
    ["range", "canonical value"],
    ["verification", "canonical value"],
    ["mapped", "user-facing text"],
    ["selected", "canonical value"],
    ["value", "canonical value"],
    ["v", "canonical value"],
    ["c", "canonical value"],
    ["d", "canonical value"],
    ["o", "canonical value"],
    ["r", "canonical value"],
    ["s", "canonical value"],
    ["u", "canonical value"],
    ["k", "canonical value"],
    ["item", "canonical value"],
    ["title", "user-facing text"],
    ["subtitle", "user-facing text"],
    ["desc", "user-facing text"],
    ["hint", "user-facing text"],
    ["error", "user-facing text"],
    ["trend", "user-facing text"],
  ]);
  if (known.has(text)) return known.get(text);
  if (/^(?:String\(k\)|props\.subtitle)$/.test(text)) return "user-facing text";

  return null;
}

const translations = loadTranslations();
const localeSmokeExpected = {
  en: {
    brand: "Smart Krushi Sahayak",
    tagline: "Sow • Grow • Connect • Prosper",
    heroTitle: "Smart Farming Starts with the Right Guidance",
  },
  mr: {
    brand: "स्मार्ट कृषी सहाय्यक",
    Soybean: "सोयाबीन",
    Satisfaction: "समाधान",
  },
  hi: {
    brand: "स्मार्ट कृषि सहायक",
    Soybean: "सोयाबीन",
    Satisfaction: "संतुष्टि",
  },
};
const localeSmokeFailures = Object.entries(localeSmokeExpected).flatMap(
  ([language, expected]) =>
    Object.entries(expected)
      .filter(([key, value]) => translations[language][key] !== value)
      .map(([key, value]) => ({ language, key, expected: value, actual: translations[language][key] })),
);
const untranslatedExceptions = new Map([
  ["Dr. S. K. Deshmukh 🟢", "proper name"],
  ["Krushi Bhavan, Pune, Maharashtra", "proper address"],
  ["Lok-1", "registered variety name"],
  ["support@smartkrushisahayak.in", "email address"],
  ["₹4,850/qtl", "sample price and canonical market unit"],
  ["you@example.com", "example email address"],
]);
const files = sourceFiles(sourceRoot);
const staticKeys = new Set();
const dynamicCalls = [];
const rawCandidates = [];
const rawNotifications = [];
const rawExceptions = new Map([
  ["Dr. Anita Deshmukh", "example person's proper name"],
  ["officer@example.com", "example email address"],
  ["MH-AGRI-12345", "example registration identifier"],
  ["KB", "digital storage unit"],
  ["km", "distance unit symbol"],
  ["/qtl", "canonical market quantity unit"],
  ["SK", "brand initials"],
  ["SD", "example person's initials"],
  ["O", "single-character fallback initial"],
  ["Dr. S. K. Deshmukh", "example person's proper name"],
  [":&nbsp;", "HTML nonbreaking-space punctuation"],
]);
const approvedRawExceptions = [];

for (const file of files) {
  const source = fs.readFileSync(file, "utf8");
  const sourceFile = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const relativeFile = path.relative(sourceRoot, file);

  function visit(node) {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      (
        node.expression.expression.getText(sourceFile) === "toast" ||
        (node.expression.expression.getText(sourceFile) === "window" &&
          ["alert", "confirm"].includes(node.expression.name.getText(sourceFile)))
      )
    ) {
      const isToast = node.expression.expression.getText(sourceFile) === "toast";
      const messageExpressions = [];
      const firstArgument = node.arguments[0];
      if (firstArgument && !isTranslationCall(firstArgument, sourceFile)) {
        messageExpressions.push(firstArgument);
      }
      if (isToast && node.arguments[1] && ts.isObjectLiteralExpression(node.arguments[1])) {
        for (const property of node.arguments[1].properties) {
          if (
            ts.isPropertyAssignment(property) &&
            ["description", "title"].includes(property.name.getText(sourceFile)) &&
            !isTranslationCall(property.initializer, sourceFile)
          ) {
            messageExpressions.push(property.initializer);
          }
        }
      }
      const position = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
      for (const expression of messageExpressions) {
        renderedStringLiterals(expression, sourceFile, (literal) => {
          const value = normalize(literal.text);
          if (/[A-Za-z]{3,}/.test(value)) {
            rawNotifications.push({
              file: relativeFile,
              line: position.line + 1,
              value,
            });
          }
        });
      }
    }

    if (
      ts.isCallExpression(node) &&
      ["t", "formatT"].includes(node.expression.getText(sourceFile))
    ) {
      const argument = node.arguments[0];
      if (argument) {
        if (ts.isStringLiteralLike(argument) || ts.isNoSubstitutionTemplateLiteral(argument)) {
          staticKeys.add(normalize(argument.text));
        } else if (node.expression.getText(sourceFile) === "t") {
          staticStrings(argument, sourceFile, staticKeys);
          const position = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
          const expression = argument.getText(sourceFile);
          dynamicCalls.push({
            file: relativeFile,
            line: position.line + 1,
            expression,
            classification: classifyDynamic(expression, relativeFile),
          });
        } else {
          const position = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
          dynamicCalls.push({
            file: relativeFile,
            line: position.line + 1,
            expression: `formatT(${argument.getText(sourceFile)})`,
            classification: null,
          });
        }
      }
    }

    if (ts.isJsxText(node)) {
      const value = normalize(node.getText(sourceFile));
      if (/[A-Za-z]/.test(value)) {
        const position = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
        const exception = rawExceptions.get(value);
        if (exception) {
          approvedRawExceptions.push({ file: relativeFile, line: position.line + 1, value, reason: exception });
        } else {
          rawCandidates.push({ file: relativeFile, line: position.line + 1, kind: "text", value });
        }
      }
    }

    if (
      ts.isJsxAttribute(node) &&
      node.initializer &&
      [
        "alt",
        "aria-label",
        "aria-description",
        "description",
        "desc",
        "label",
        "placeholder",
        "subtitle",
        "title",
      ].includes(
        node.name.getText(sourceFile),
      )
    ) {
      const position = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
      if (ts.isStringLiteral(node.initializer)) {
        const value = normalize(node.initializer.text);
        const exception = rawExceptions.get(value);
        if (exception) {
          approvedRawExceptions.push({ file: relativeFile, line: position.line + 1, value, reason: exception });
        } else if (/[A-Za-z]/.test(value)) {
          rawCandidates.push({ file: relativeFile, line: position.line + 1, kind: node.name.getText(sourceFile), value });
        }
      } else if (ts.isJsxExpression(node.initializer) && node.initializer.expression) {
        renderedStringLiterals(node.initializer.expression, sourceFile, (literal) => {
          const value = normalize(literal.text);
          const exception = rawExceptions.get(value);
          if (exception) {
            approvedRawExceptions.push({ file: relativeFile, line: position.line + 1, value, reason: exception });
          } else {
            rawCandidates.push({ file: relativeFile, line: position.line + 1, kind: node.name.getText(sourceFile), value });
          }
        });
      }
    }

    if (ts.isJsxExpression(node) && node.expression && ts.isJsxElement(node.parent) || ts.isJsxExpression(node) && node.expression && ts.isJsxFragment(node.parent)) {
      renderedStringLiterals(node.expression, sourceFile, (literal) => {
        const value = normalize(literal.text);
        const exception = rawExceptions.get(value);
        const position = sourceFile.getLineAndCharacterOfPosition(literal.getStart(sourceFile));
        if (exception) {
          approvedRawExceptions.push({ file: relativeFile, line: position.line + 1, value, reason: exception });
        } else {
          rawCandidates.push({ file: relativeFile, line: position.line + 1, kind: "expression", value });
        }
      });
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
}

const missing = [...staticKeys].filter(
  (key) => !translations.en[key] || !translations.mr[key] || !translations.hi[key],
);
const unclassified = dynamicCalls.filter((call) => !call.classification);
const allDictionaryKeys = new Set(
  Object.values(translations).flatMap((dictionary) => Object.keys(dictionary)),
);
const dictionaryGaps = Object.fromEntries(
  Object.entries(translations).map(([language, dictionary]) => [
    language,
    [...allDictionaryKeys].filter((key) => !dictionary[key]),
  ]),
);
const dictionaryParityFailures = Object.values(dictionaryGaps).flat().length;
const untranslated = Object.fromEntries(
  ["mr", "hi"].map((language) => [
    language,
    Object.entries(translations.en)
      .filter(([key, value]) => {
        const localized = translations[language][key];
        return (
          typeof value === "string" &&
          typeof localized === "string" &&
          /[A-Za-z]/.test(value) &&
          normalize(value) === normalize(localized) &&
          !untranslatedExceptions.has(value)
        );
      })
      .map(([key, value]) => ({ key, value, reason: untranslatedExceptions.get(value) ?? null })),
  ]),
);
const untranslatedCount = Object.values(untranslated).flat().length;
const dynamicClassificationCounts = Object.fromEntries(
  [...new Set(dynamicCalls.map((call) => call.classification).filter(Boolean))].map((classification) => [
    classification,
    dynamicCalls.filter((call) => call.classification === classification).length,
  ]),
);
const counts = Object.fromEntries(
  ["en", "mr", "hi"].map((language) => [language, Object.keys(translations[language]).length]),
);

console.log(`Source files: ${files.length}`);
console.log(`Unique static translation keys: ${staticKeys.size}`);
console.log(`Missing static translations: ${missing.length}`);
for (const key of missing) console.log(`  MISSING: ${key}`);
console.log(`Raw JSX text/attribute candidates: ${rawCandidates.length}`);
for (const candidate of rawCandidates) {
  console.log(`  RAW ${candidate.file}:${candidate.line} [${candidate.kind}] ${candidate.value}`);
}
console.log(`Raw notification candidates: ${rawNotifications.length}`);
for (const candidate of rawNotifications) {
  console.log(`  NOTIFICATION ${candidate.file}:${candidate.line} ${candidate.value}`);
}
console.log(`Approved raw exceptions: ${approvedRawExceptions.length}`);
for (const exception of approvedRawExceptions) {
  console.log(`  EXCEPTION ${exception.file}:${exception.line} ${exception.value} — ${exception.reason}`);
}
console.log(`Dynamic translation calls: ${dynamicCalls.length}`);
console.log(`Unclassified dynamic calls: ${unclassified.length}`);
for (const call of unclassified) {
  console.log(`  UNCLASSIFIED ${call.file}:${call.line} ${call.expression}`);
}
console.log(`Dynamic classification counts: ${JSON.stringify(dynamicClassificationCounts)}`);
if (process.argv.includes("--verbose")) {
  for (const call of dynamicCalls) {
    console.log(
      `  DYNAMIC ${call.classification ?? "UNCLASSIFIED"} ${call.file}:${call.line} ${call.expression}`,
    );
  }
}
console.log(`Dictionary key counts: ${JSON.stringify(counts)}`);
console.log(`Dictionary parity failures: ${dictionaryParityFailures}`);
console.log(`Locale smoke failures: ${localeSmokeFailures.length}`);
for (const failure of localeSmokeFailures) {
  console.log(
    `  LOCALE ${failure.language}.${failure.key}: expected ${failure.expected}, got ${failure.actual}`,
  );
}
console.log(`Untranslated dictionary values: ${untranslatedCount}`);
for (const [language, entries] of Object.entries(untranslated)) {
  for (const entry of entries) {
    console.log(`  UNTRANSLATED ${language} ${entry.key}: ${entry.value}`);
  }
}
console.log(`Approved untranslated dictionary values: ${untranslatedExceptions.size}`);

if (
  missing.length ||
  rawCandidates.length ||
  rawNotifications.length ||
  unclassified.length ||
  dictionaryParityFailures ||
  localeSmokeFailures.length ||
  untranslatedCount
) {
  process.exitCode = 1;
}
