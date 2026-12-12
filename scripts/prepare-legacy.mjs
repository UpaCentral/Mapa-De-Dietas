import { mkdir, copyFile, readFile, readdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const projectRoot = fileURLToPath(new URL("../", import.meta.url));
const sourceDirectory = projectRoot;
const targetDirectory = path.join(projectRoot, "public", "legacy");
const indicatorTargetDirectory = path.join(projectRoot, "public", "indicadores");
const vendorTargetDirectory = path.join(projectRoot, "public", "vendor");
const projectIndicatorSourceDirectory = path.join(projectRoot, "..", "indicadores");
const indicatorDashboardSource = path.join(projectRoot, "indicadores1.0.html");
const indicatorDashboardTarget = path.join(projectRoot, "public", "indicadores1.0.html");
const legacyFiles = [
  "CABECEIRA DO PACIENTE.html",
  "MAPA DE DIETAS 3.0.html",
  "PROCESSO DE ENFERMAGEM.html",
  "SAE ENFERMAGEM.html",
  "eventos-adversos-preview.png",
];
const appIdsByFile = {
  "CABECEIRA DO PACIENTE.html": "cabecalho",
  "MAPA DE DIETAS 3.0.html": "dietas",
  "PROCESSO DE ENFERMAGEM.html": "processo",
  "SAE ENFERMAGEM.html": "sae",
};
const securityMeta =
  '<meta name="referrer" content="no-referrer">\n' +
  '<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; base-uri \'self\'; object-src \'none\'; script-src \'self\' \'unsafe-inline\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data:; font-src \'self\' data:; connect-src \'self\' https://ohycjthnenxigriputzm.supabase.co wss://ohycjthnenxigriputzm.supabase.co; frame-src \'self\'; form-action \'self\'; upgrade-insecure-requests">';

await mkdir(targetDirectory, { recursive: true });
await mkdir(indicatorTargetDirectory, { recursive: true });
await mkdir(vendorTargetDirectory, { recursive: true });
await copyFile(
  path.join(projectRoot, "node_modules", "chart.js", "dist", "chart.umd.js"),
  path.join(vendorTargetDirectory, "chart.umd.js"),
);
await copyFile(
  path.join(projectRoot, "node_modules", "@e965", "xlsx", "dist", "xlsx.full.min.js"),
  path.join(vendorTargetDirectory, "xlsx.full.min.js"),
);
const indicatorDashboard = await readFile(indicatorDashboardSource, "utf8");
const indicatorReplacements = [
  [
    'src="Mapa-De-Dietas/public/assets/fucs-logo.jpg"',
    'src="assets/fucs-logo.jpg"',
  ],
  [
    'src="Mapa-De-Dietas/public/vendor/chart.umd.js"',
    'src="vendor/chart.umd.js"',
  ],
  [
    'src="Mapa-De-Dietas/public/vendor/xlsx.full.min.js"',
    'src="vendor/xlsx.full.min.js"',
  ],
];
let deployedIndicatorDashboard = indicatorDashboard;
for (const [source, replacement] of indicatorReplacements) {
  const updatedDashboard = deployedIndicatorDashboard.replace(source, replacement);
  if (updatedDashboard === deployedIndicatorDashboard) {
    throw new Error(`Could not configure ${source} in indicadores1.0.html.`);
  }
  deployedIndicatorDashboard = updatedDashboard;
}
await writeFile(indicatorDashboardTarget, deployedIndicatorDashboard, "utf8");
await copyFile(
  path.join(projectRoot, "src", "design-tokens.css"),
  path.join(targetDirectory, "design-tokens.css"),
);

let indicatorSourceDirectory = projectIndicatorSourceDirectory;
let indicatorFiles;
try {
  indicatorFiles = (await readdir(indicatorSourceDirectory))
    .filter((file) => /\.(xlsx|xlsm|xls|csv)$/i.test(file));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
  indicatorSourceDirectory = indicatorTargetDirectory;
  indicatorFiles = (await readdir(indicatorSourceDirectory))
    .filter((file) => /\.(xlsx|xlsm|xls|csv)$/i.test(file));
}
indicatorFiles.sort((left, right) => left.localeCompare(right, "pt-BR"));

for (const file of indicatorFiles) {
  const sourcePath = path.join(indicatorSourceDirectory, file);
  const targetPath = path.join(indicatorTargetDirectory, file);
  if (sourcePath !== targetPath) await copyFile(sourcePath, targetPath);
}

await writeFile(
  path.join(indicatorTargetDirectory, "manifest.json"),
  JSON.stringify(indicatorFiles),
  "utf8",
);

for (const file of legacyFiles) {
  const sourcePath = path.join(sourceDirectory, file);
  const targetPath = path.join(targetDirectory, file);

  if (file.endsWith(".html")) {
    const appId = appIdsByFile[file];
    if (!appId) throw new Error(`Missing system ID for ${file}`);

    const html = await readFile(sourcePath, "utf8");
    const sharedStylesheets = [
      '<link rel="stylesheet" href="design-tokens.css">',
      '<link rel="stylesheet" href="../clinical-ui.css">',
    ].join("\n");
    const scripts = [
      appId === "dietas" ? '<script src="../clinical-security.js"></script>' : "",
      `<script src="../supabase-bridge.js" data-app="${appId}"></script>`,
    ].filter(Boolean).join("\n");
    const withStyles = html.replace(
      /<\/head>/i,
      `${sharedStylesheets}\n</head>`,
    );
    const updatedHtml = withStyles.replace(
      /<head([^>]*)>/i,
      `$&\n${securityMeta}\n${scripts}`,
    );

    if (updatedHtml === html || updatedHtml === withStyles) {
      throw new Error(`Could not inject shared styles or storage bridge into ${file}`);
    }

    await writeFile(targetPath, updatedHtml, "utf8");
  } else {
    await copyFile(sourcePath, targetPath);
  }
}
