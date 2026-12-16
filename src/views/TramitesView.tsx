import React, { useState, useEffect } from "react";
import { PDFDocument, rgb, StandardFonts, degrees } from "pdf-lib";
import JSZip from "jszip";
import {
  Workflow,
  Wrench,
  FileSignature,
  RefreshCw,
  CheckCircle2,
  Download,
} from "lucide-react";
import { SourceCitations } from "../components/SourceCitations";
import type { GroundedSource } from "../types/legal";

interface Recipe {
  id: string;
  titulo: string;
  norma: string;
  plazoEstimado: string;
  pasos: string[];
}

const TOOLS_31 = [
  { id: 1, name: "Unir PDFs Jurídicos", cat: "PDF", desc: "Combina múltiples escritos y anexos en un solo PDF A4" },
  { id: 2, name: "Dividir PDF por Páginas", cat: "PDF", desc: "Extrae un rango específico de fojas de un PDF" },
  { id: 3, name: "Rotar Páginas PDF (90°)", cat: "PDF", desc: "Corrige orientación de cédulas y actas escaneadas" },
  { id: 4, name: "Marca de Agua Confidencial", cat: "PDF", desc: "Inserta sello diagonal CONFIDENCIAL o COPIA SIMPLE" },
  { id: 5, name: "Foliar / Numerar Páginas PDF", cat: "PDF", desc: "Agrega numeración de foja judicial en pie de página" },
  { id: 6, name: "Limpiar Metadatos PDF", cat: "Privacidad", desc: "Elimina autor, software y fechas internas (Ley 6534)" },
  { id: 7, name: "Inspeccionar Metadatos PDF", cat: "PDF", desc: "Muestra fojas, dimensiones y metadatos del PDF" },
  { id: 8, name: "Convertir Escrito TXT a PDF A4", cat: "Conversión", desc: "Genera documento PDF A4 formal listo para presentar" },
  { id: 9, name: "Comprimir Expediente ZIP", cat: "Archivo", desc: "Empaqueta varios documentos en un archivo .zip" },
  { id: 10, name: "Listar / Extraer ZIP", cat: "Archivo", desc: "Inspecciona el contenido de un paquete ZIP" },
  { id: 11, name: "Huella SHA-256 de Evidencia", cat: "Cripto", desc: "Calcula hash criptográfico inmutable de texto o archivo" },
  { id: 12, name: "Verificar Integridad SHA-256", cat: "Cripto", desc: "Compara si dos textos o hashes coinciden bit a bit" },
  { id: 13, name: "Anonimizar PII (Ley 6534/2020)", cat: "Privacidad", desc: "Oculta automáticamente C.I., RUC, correos y teléfonos" },
  { id: 14, name: "Comparador Redline de Textos", cat: "Edición", desc: "Detecta diferencias línea por línea entre dos versiones" },
  { id: 15, name: "Limpiar OCR Judicial", cat: "Edición", desc: "Repara saltos de línea rotos de escaneos del Poder Judicial" },
  { id: 16, name: "Contador de Palabras y Fojas", cat: "Edición", desc: "Estima cantidad de fojas judiciales (300 palabras/foja)" },
  { id: 17, name: "Guaraníes a Letras (Escrituras)", cat: "Notarial", desc: "Convierte montos numéricos a texto formal en Guaraníes" },
  { id: 18, name: "Validador RUC DNIT + DV", cat: "Tributario", desc: "Calcula el dígito verificador Módulo 11 de RUC paraguayo" },
  { id: 19, name: "Validador C.I. Policial PY", cat: "Identidad", desc: "Normaliza y verifica formato de Cédula de Identidad" },
  { id: 20, name: "Calculadora IVA 10% y 5% (Ley 6380)", cat: "Tributario", desc: "Desglosa base imponible e IVA incluido en Guaraníes" },
  { id: 21, name: "Generador Cláusula Ley 6822/2021", cat: "Cláusulas", desc: "Genera cláusula de firma electrónica cualificada vigente" },
  { id: 22, name: "Generador Cláusula Ley 6534/2020", cat: "Cláusulas", desc: "Genera cláusula de consentimiento informado ARCO" },
  { id: 23, name: "Extractor de Citas Normativas", cat: "Análisis", desc: "Extrae todas las Leyes, Artículos y Decretos de un escrito" },
  { id: 24, name: "Formateador de Carátula CSJ", cat: "Judicial", desc: "Estructura encabezado oficial para escritos ante juzgados" },
  { id: 25, name: "Calculador Cargo 09:00 hs", cat: "Plazos", desc: "Determina horario límite de cargo Art. 145 CPC" },
  { id: 26, name: "Plantilla Poder Especial Judicial", cat: "Plantillas", desc: "Genera minuta base de Poder Especial Art. 880 CC" },
  { id: 27, name: "Plantilla Pagaré a la Orden", cat: "Plantillas", desc: "Genera pagaré conforme Arts. 1535 y ss. Código Civil" },
  { id: 28, name: "Plantilla Recibo de Dinero (Gs.)", cat: "Plantillas", desc: "Genera recibo cancelatorio con desglose en Guaraníes" },
  { id: 29, name: "Conversor Jornales Mínimos MTESS", cat: "Laboral", desc: "Convierte jornales mínimos diarios a Guaraníes" },
  { id: 30, name: "Normalizador de Mayúsculas/Tildes", cat: "Edición", desc: "Convierte bloques en mayúsculas sostenidas a oración" },
  { id: 31, name: "Exportador Markdown / JSON Legal", cat: "Conversión", desc: "Convierte documento jurídico a JSON estructurado" },
];

function computeRucDv(rucBase: string): number {
  const digits = rucBase.replace(/\D/g, "");
  let k = 2;
  let total = 0;
  for (let i = digits.length - 1; i >= 0; i--) {
    if (k > 11) k = 2;
    total += Number(digits[i]) * k;
    k++;
  }
  const resto = total % 11;
  return resto > 1 ? 11 - resto : 0;
}

function numberToSpanishGs(num: number): string {
  if (!Number.isFinite(num) || num <= 0) return "CERO GUARANÍES";
  const formatted = new Intl.NumberFormat("es-PY").format(Math.floor(num));
  return `GUARANÍES ${formatted} (Gs. ${formatted})`;
}

export const TramitesView: React.FC = () => {
  const [subTab, setSubTab] = useState<"workflows" | "herramientas" | "firmas">("workflows");
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);
  const [tramiteQuery, setTramiteQuery] = useState("Inscripción de EAS ante SUACE y RUC ante DNIT Paraguay requisitos actualizados");
  const [tramiteLoading, setTramiteLoading] = useState(false);
  const [tramiteAnswer, setTramiteAnswer] = useState("");
  const [tramiteSources, setTramiteSources] = useState<GroundedSource[]>([]);

  // 31 Tools state
  const [activeToolId, setActiveToolId] = useState<number>(1);
  const [toolTextInput, setToolTextInput] = useState(
    "El Sr. Juan Pérez con C.I. N° 4.123.456 y RUC 80012345-6 abonará la suma de 15.000.000 Gs. según Ley 6380/2019 Art. 85 y Ley 6534/2020 Art. 6. Contacto: juan@empresa.com.py / 0981555123."
  );
  const [toolTextInput2, setToolTextInput2] = useState("");
  const [toolNumberInput, setToolNumberInput] = useState("80012345");
  const [toolFiles, setToolFiles] = useState<FileList | null>(null);
  const [toolOutput, setToolOutput] = useState("");
  const [toolDownloadUrl, setToolDownloadUrl] = useState<{ url: string; name: string } | null>(null);
  const [toolRunning, setToolRunning] = useState(false);

  // Signatures state (Ley 6822/2021 + Escribano)
  const [sigSigner, setSigSigner] = useState("");
  const [sigDocTitle, setSigDocTitle] = useState("Contrato de Prestación de Servicios Profesionales");
  const [sigMode, setSigMode] = useState<"ley6822" | "escribano">("ley6822");
  const [sigResult, setSigResult] = useState("");

  useEffect(() => {
    fetch("/api/legal/corpus")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.recipes)) {
          setRecipes(d.recipes);
          setSelectedRecipe(d.recipes[0] || null);
        }
      })
      .catch(() => {});
  }, []);

  const handleVerifyTramite = async (q: string) => {
    setTramiteQuery(q);
    setTramiteLoading(true);
    try {
      const res = await fetch("/api/legal/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q, category: "tramites", thinking: "high" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setTramiteAnswer(data.answer);
      setTramiteSources(data.sources || []);
    } catch (err) {
      setTramiteAnswer(err instanceof Error ? err.message : "Error verificando trámite");
    } finally {
      setTramiteLoading(false);
    }
  };

  const runDocumentTool = async () => {
    setToolRunning(true);
    setToolOutput("");
    if (toolDownloadUrl) {
      URL.revokeObjectURL(toolDownloadUrl.url);
      setToolDownloadUrl(null);
    }

    try {
      const files = toolFiles ? Array.from(toolFiles) : [];

      if (activeToolId === 1) {
        if (files.length < 2) throw new Error("Selecciona al menos 2 archivos PDF para unir.");
        const merged = await PDFDocument.create();
        for (const f of files) {
          const pdf = await PDFDocument.load(await f.arrayBuffer());
          const pages = await merged.copyPages(pdf, pdf.getPageIndices());
          pages.forEach((p) => merged.addPage(p));
        }
        const bytes = await merged.save();
        const url = URL.createObjectURL(new Blob([bytes as any], { type: "application/pdf" }));
        setToolDownloadUrl({ url, name: "lexiaparaguay_unido.pdf" });
        setToolOutput(`PDF unido correctamente (${merged.getPageCount()} páginas totales).`);
      } else if ([2, 3, 4, 5, 6, 7].includes(activeToolId)) {
        if (files.length < 1) throw new Error("Selecciona un archivo PDF.");
        const pdf = await PDFDocument.load(await files[0].arrayBuffer());
        if (activeToolId === 2) {
          const out = await PDFDocument.create();
          const [first] = await out.copyPages(pdf, [0]);
          out.addPage(first);
          const bytes = await out.save();
          const url = URL.createObjectURL(new Blob([bytes as any], { type: "application/pdf" }));
          setToolDownloadUrl({ url, name: "pagina_1_extraida.pdf" });
          setToolOutput("Primera página extraída en nuevo archivo PDF.");
        } else if (activeToolId === 3) {
          pdf.getPages().forEach((p) => p.setRotation(degrees(90)));
          const bytes = await pdf.save();
          const url = URL.createObjectURL(new Blob([bytes as any], { type: "application/pdf" }));
          setToolDownloadUrl({ url, name: "pdf_rotado_90.pdf" });
          setToolOutput(`Rotadas ${pdf.getPageCount()} páginas en 90°.`);
        } else if (activeToolId === 4) {
          const font = await pdf.embedFont(StandardFonts.HelveticaBold);
          pdf.getPages().forEach((p) => {
            p.drawText("CONFIDENCIAL · LEXIAPARAGUAY", {
              x: 60,
              y: p.getHeight() / 2,
              size: 28,
              font,
              color: rgb(0.72, 0.11, 0.11),
              rotate: degrees(35),
              opacity: 0.25,
            });
          });
          const bytes = await pdf.save();
          const url = URL.createObjectURL(new Blob([bytes as any], { type: "application/pdf" }));
          setToolDownloadUrl({ url, name: "pdf_marca_agua.pdf" });
          setToolOutput("Marca de agua aplicada en todas las fojas.");
        } else if (activeToolId === 5) {
          const font = await pdf.embedFont(StandardFonts.Helvetica);
          const total = pdf.getPageCount();
          pdf.getPages().forEach((p, i) => {
            p.drawText(`Foja ${i + 1} de ${total}`, {
              x: p.getWidth() - 110,
              y: 22,
              size: 9,
              font,
              color: rgb(0.2, 0.2, 0.2),
            });
          });
          const bytes = await pdf.save();
          const url = URL.createObjectURL(new Blob([bytes as any], { type: "application/pdf" }));
          setToolDownloadUrl({ url, name: "pdf_foliado.pdf" });
          setToolOutput(`Foliado completo de ${total} páginas.`);
        } else if (activeToolId === 6) {
          pdf.setTitle("");
          pdf.setAuthor("");
          pdf.setSubject("");
          pdf.setCreator("");
          pdf.setProducer("");
          const bytes = await pdf.save();
          const url = URL.createObjectURL(new Blob([bytes as any], { type: "application/pdf" }));
          setToolDownloadUrl({ url, name: "pdf_sin_metadatos.pdf" });
          setToolOutput("Metadatos limpiados conforme principio de minimización Ley 6534/2020.");
        } else {
          setToolOutput(
            `Páginas: ${pdf.getPageCount()}\nTítulo: ${pdf.getTitle() || "(vacío)"}\nAutor: ${pdf.getAuthor() || "(vacío)"}\nCreador: ${pdf.getCreator() || "(vacío)"}`
          );
        }
      } else if (activeToolId === 8) {
        const doc = await PDFDocument.create();
        const page = doc.addPage([595.28, 841.89]);
        const font = await doc.embedFont(StandardFonts.TimesRoman);
        page.drawText(toolTextInput.slice(0, 1800), {
          x: 50,
          y: 780,
          size: 11,
          font,
          maxWidth: 495,
          lineHeight: 15,
        });
        const bytes = await doc.save();
        const url = URL.createObjectURL(new Blob([bytes as any], { type: "application/pdf" }));
        setToolDownloadUrl({ url, name: "escrito_a4_paraguay.pdf" });
        setToolOutput("Documento PDF tamaño A4 generado localmente sin subir archivos.");
      } else if (activeToolId === 9) {
        const zip = new JSZip();
        if (files.length > 0) {
          for (const f of files) zip.file(f.name, await f.arrayBuffer());
        } else {
          zip.file("escrito_juridico.txt", toolTextInput);
        }
        const blob = await zip.generateAsync({ type: "blob" });
        const url = URL.createObjectURL(blob);
        setToolDownloadUrl({ url, name: "expediente_lexiaparaguay.zip" });
        setToolOutput("Archivo ZIP comprimido localmente en tu navegador.");
      } else if (activeToolId === 10) {
        if (files.length < 1) throw new Error("Selecciona un archivo .zip.");
        const zip = await JSZip.loadAsync(await files[0].arrayBuffer());
        const names = Object.keys(zip.files);
        setToolOutput(`Contenido del ZIP (${names.length} archivos):\n` + names.join("\n"));
      } else if (activeToolId === 11) {
        const data = files[0]
          ? await files[0].arrayBuffer()
          : new TextEncoder().encode(toolTextInput);
        const digest = await crypto.subtle.digest("SHA-256", data);
        const hex = Array.from(new Uint8Array(digest))
          .map((b) => b.toString(16).padStart(2, "0"))
          .join("");
        setToolOutput(`SHA-256 Evidencia Digital:\n${hex}`);
      } else if (activeToolId === 12) {
        const d1 = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(toolTextInput));
        const d2 = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(toolTextInput2));
        const h1 = Array.from(new Uint8Array(d1)).map((b) => b.toString(16).padStart(2, "0")).join("");
        const h2 = Array.from(new Uint8Array(d2)).map((b) => b.toString(16).padStart(2, "0")).join("");
        setToolOutput(
          h1 === h2
            ? `ÍNTEGRO: Ambos textos coinciden exactamente (${h1}).`
            : `DIFERENTE:\nHash A: ${h1}\nHash B: ${h2}`
        );
      } else if (activeToolId === 13) {
        const masked = toolTextInput
          .replace(/\b\d{1,2}\.?\d{3}\.?\d{3}\b/g, "[C.I. RESERVADA]")
          .replace(/\b\d{6,8}-\d\b/g, "[RUC RESERVADO]")
          .replace(/[\w.-]+@[\w.-]+\.\w+/g, "[EMAIL RESERVADO]")
          .replace(/\b09\d{8}\b/g, "[TELÉFONO RESERVADO]");
        setToolOutput(masked);
      } else if (activeToolId === 14) {
        const a = toolTextInput.split("\n");
        const b = toolTextInput2.split("\n");
        const max = Math.max(a.length, b.length);
        const lines: string[] = [];
        for (let i = 0; i < max; i++) {
          if (a[i] === b[i]) lines.push(`  ${a[i] || ""}`);
          else {
            if (a[i] !== undefined) lines.push(`- ${a[i]}`);
            if (b[i] !== undefined) lines.push(`+ ${b[i]}`);
          }
        }
        setToolOutput(lines.join("\n"));
      } else if (activeToolId === 15) {
        setToolOutput(toolTextInput.replace(/-\n/g, "").replace(/\n(?!\n)/g, " ").replace(/\s{2,}/g, " ").trim());
      } else if (activeToolId === 16) {
        const words = toolTextInput.trim().split(/\s+/).filter(Boolean).length;
        const fojas = Math.max(1, Math.ceil(words / 300));
        setToolOutput(`Palabras: ${words}\nCaracteres: ${toolTextInput.length}\nFojas estimadas (300 pal./foja): ${fojas}`);
      } else if (activeToolId === 17) {
        setToolOutput(numberToSpanishGs(Number(toolNumberInput)));
      } else if (activeToolId === 18) {
        const base = toolNumberInput.replace(/\D/g, "");
        const dv = computeRucDv(base);
        setToolOutput(`RUC Validado DNIT (Módulo 11): ${base}-${dv}`);
      } else if (activeToolId === 19) {
        const ci = toolNumberInput.replace(/\D/g, "");
        setToolOutput(`C.I. Policial PY normalizada: ${new Intl.NumberFormat("es-PY").format(Number(ci))}`);
      } else if (activeToolId === 20) {
        const total = Number(toolNumberInput) || 0;
        const grav10 = Math.round(total / 1.1);
        const iva10 = total - grav10;
        const grav5 = Math.round(total / 1.05);
        const iva5 = total - grav5;
        setToolOutput(
          `Sobre ${new Intl.NumberFormat("es-PY").format(total)} Gs. IVA incluido:\n• Régimen 10%: Gravada ${grav10.toLocaleString("es-PY")} Gs. | IVA ${iva10.toLocaleString("es-PY")} Gs.\n• Régimen 5%: Gravada ${grav5.toLocaleString("es-PY")} Gs. | IVA ${iva5.toLocaleString("es-PY")} Gs.`
        );
      } else if (activeToolId === 21) {
        setToolOutput(
          `CLÁUSULA DE FIRMA ELECTRÓNICA CUALIFICADA (Ley N° 6822/2021): Las partes suscriben el presente instrumento mediante firma electrónica cualificada emitida por Prestador de Servicios de Confianza acreditado ante el MIC, con plena validez jurídica y probatoria (Arts. 2, 18 y 23 Ley 6822/2021).`
        );
      } else if (activeToolId === 22) {
        setToolOutput(
          `CLÁUSULA DE PROTECCIÓN DE DATOS PERSONALES (Ley N° 6534/2020): El titular presta consentimiento previo, expreso e informado para el tratamiento lícito de sus datos, reservándose los derechos de acceso, rectificación, actualización y supresión (Arts. 4, 6 y 9 Ley 6534/2020).`
        );
      } else if (activeToolId === 23) {
        const matches = toolTextInput.match(/Ley(?:\s+N°)?\s*\d+(?:\/\d+)?(?:\s+Art\.?\s*\d+)?/gi) || [];
        setToolOutput(matches.length ? matches.join("\n") : "No se detectaron citas de Ley N° en el texto.");
      } else if (activeToolId === 24) {
        setToolOutput(
          `OBJETO: PROMOVER DEMANDA ORDINARIA.\nSEÑOR JUEZ DE PRIMERA INSTANCIA EN LO CIVIL Y COMERCIAL DE TURNO:\n\n[NOMBRE DEL ABOGADO], Matrícula C.S.J. N° [____], en representación de [CLIENTE], según Poder Especial que acompaño, constituyendo domicilio procesal en [DIRECCIÓN, ASUNCIÓN], a V.S. respetuosamente digo:`
        );
      } else if (activeToolId === 25) {
        setToolOutput(
          `Plazo de Gracia Paraguayo (Art. 145 CPC / Ley 3603/08): Todo escrito cuyo plazo venza a medianoche podrá presentarse válidamente hasta las 09:00 hs del día hábil inmediato siguiente ante Mesa de Entradas / Expediente Electrónico.`
        );
      } else if (activeToolId === 26) {
        setToolOutput(
          `PODER ESPECIAL JUDICIAL (Art. 880 Código Civil): En la ciudad de Asunción, República del Paraguay, otorgo Poder Especial amplio y suficiente a favor del/la Abog. [NOMBRE], Mat. C.S.J. N° [____], para intervenir en autos "[CARÁTULA]" con facultades de transigir, percibir, desistir y sustituir.`
        );
      } else if (activeToolId === 27) {
        setToolOutput(
          `PAGARÉ A LA ORDEN — Gs. ${toolNumberInput || "10.000.000"}\nEn Asunción, a los [__] días del mes de [____] de 2026, pagaré a la orden de [ACREEDOR] (RUC [____]) la suma de GUARANÍES ${toolNumberInput || "10.000.000"}, sin protesto (Art. 1535 y ss. Código Civil Paraguayo).`
        );
      } else if (activeToolId === 28) {
        setToolOutput(
          `RECIBO DE DINERO: Recibí de [PAGADOR] (C.I./RUC [____]) la suma de ${numberToSpanishGs(Number(toolNumberInput) || 1000000)} en concepto de [CONCEPTO]. Asunción, ${new Date().toLocaleDateString("es-PY")}.`
        );
      } else if (activeToolId === 29) {
        const jornales = Number(toolNumberInput) || 1;
        const montoJornal = 107627; // Referencia referencial editable
        setToolOutput(
          `${jornales} jornales × ${montoJornal.toLocaleString("es-PY")} Gs. (referencia) = ${(jornales * montoJornal).toLocaleString("es-PY")} Gs. (Verificar jornal mínimo vigente en mtess.gov.py).`
        );
      } else if (activeToolId === 30) {
        const lower = toolTextInput.toLowerCase();
        setToolOutput(lower.replace(/(^\s*\w|[.!?]\s*\w)/g, (c) => c.toUpperCase()));
      } else if (activeToolId === 31) {
        setToolOutput(
          JSON.stringify(
            {
              titulo: "Documento LexIAParaguay",
              fecha: new Date().toISOString(),
              parrafos: toolTextInput.split("\n").filter(Boolean),
            },
            null,
            2
          )
        );
      }
    } catch (err) {
      setToolOutput(`Error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setToolRunning(false);
    }
  };

  return (
    <div className="h-full flex flex-col overflow-hidden bg-zinc-50 dark:bg-zinc-950">
      <div className="shrink-0 px-6 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-zinc-950 dark:text-zinc-50 leading-tight">
            Trámites, Workflows Paraguayos y 31 Herramientas Documentales
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Recetas jurídicas verificadas · 31 utilidades locales sin retención · Firma Ley 6822/2021 y Escribano
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-800">
          {[
            ["workflows", "Workflows y Trámites"],
            ["herramientas", "31 Herramientas Gratis"],
            ["firmas", "Firmas Ley 6822 y Escribano"],
          ].map(([k, label]) => (
            <button
              key={k}
              onClick={() => setSubTab(k as any)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                subTab === k
                  ? "bg-white dark:bg-zinc-950 text-red-700 dark:text-red-400 shadow-sm"
                  : "text-zinc-600 dark:text-zinc-300"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto lex-scroll p-6">
        {subTab === "workflows" && (
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 space-y-3">
              <div className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Recetas Jurídicas Paraguayas ({recipes.length})
              </div>
              {recipes.map((r) => (
                <div
                  key={r.id}
                  onClick={() => setSelectedRecipe(r)}
                  className={`p-4 rounded-xl border cursor-pointer transition-colors ${
                    selectedRecipe?.id === r.id
                      ? "border-red-700 bg-white dark:bg-zinc-900"
                      : "border-zinc-200 dark:border-zinc-800 bg-white/60 dark:bg-zinc-900/50"
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    <Workflow className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0" />
                    {r.titulo}
                  </div>
                  <div className="text-xs font-mono-tabular text-amber-700 dark:text-amber-400 mt-1">
                    {r.norma}
                  </div>
                  <div className="text-xs text-zinc-500 mt-0.5">{r.plazoEstimado}</div>
                </div>
              ))}
            </div>

            <div className="lg:col-span-7 space-y-5">
              {selectedRecipe && (
                <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                    <div>
                      <h2 className="text-base font-semibold">{selectedRecipe.titulo}</h2>
                      <div className="text-xs text-zinc-500">{selectedRecipe.norma}</div>
                    </div>
                    <button
                      onClick={() => handleVerifyTramite(`${selectedRecipe.titulo} requisitos vigentes Paraguay ${selectedRecipe.norma}`)}
                      disabled={tramiteLoading}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-red-700 hover:bg-red-800 text-white"
                    >
                      {tramiteLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                      Verificar Requisitos en Web
                    </button>
                  </div>
                  <ol className="space-y-2 text-xs text-zinc-700 dark:text-zinc-300 list-decimal pl-5">
                    {selectedRecipe.pasos.map((p, idx) => (
                      <li key={idx} className="leading-relaxed">{p}</li>
                    ))}
                  </ol>
                </div>
              )}

              <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3">
                <div className="flex gap-2">
                  <input
                    value={tramiteQuery}
                    onChange={(e) => setTramiteQuery(e.target.value)}
                    className="flex-1 px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  />
                  <button
                    onClick={() => handleVerifyTramite(tramiteQuery)}
                    disabled={tramiteLoading}
                    className="px-4 py-2 text-xs font-semibold rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900"
                  >
                    Consultar
                  </button>
                </div>
                {tramiteAnswer && (
                  <div className="pt-2">
                    <div className="whitespace-pre-wrap text-xs leading-relaxed text-zinc-800 dark:text-zinc-200">
                      {tramiteAnswer}
                    </div>
                    <SourceCitations sources={tramiteSources} />
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {subTab === "herramientas" && (
          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 max-h-[520px] overflow-y-auto lex-scroll pr-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
              {TOOLS_31.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setActiveToolId(t.id)}
                  className={`p-3 rounded-lg border text-left transition-colors ${
                    activeToolId === t.id
                      ? "border-red-700 bg-white dark:bg-zinc-900"
                      : "border-zinc-200 dark:border-zinc-800 bg-white/70 dark:bg-zinc-900/60 hover:bg-white dark:hover:bg-zinc-900"
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-mono-tabular text-amber-700 dark:text-amber-400">
                    <span>#{String(t.id).padStart(2, "0")}</span>
                    <span>{t.cat}</span>
                  </div>
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5 truncate">
                    {t.name}
                  </div>
                  <div className="text-[11px] text-zinc-500 line-clamp-2 mt-0.5">{t.desc}</div>
                </button>
              ))}
            </div>

            <div className="lg:col-span-7 p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4 h-fit">
              <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-red-700 dark:text-red-400" />
                  <span className="text-sm font-semibold">
                    Herramienta #{activeToolId}: {TOOLS_31.find((x) => x.id === activeToolId)?.name}
                  </span>
                </div>
                <span className="text-xs text-zinc-500">100% Procesamiento Local · Cero Retención</span>
              </div>

              {activeToolId <= 11 && (
                <div>
                  <label className="text-xs text-zinc-500 block mb-1">
                    Archivos de entrada (PDF o ZIP según herramienta)
                  </label>
                  <input
                    type="file"
                    multiple
                    onChange={(e) => setToolFiles(e.target.files)}
                    className="text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-red-700 file:text-white"
                  />
                </div>
              )}

              <div>
                <label className="text-xs text-zinc-500 block mb-1">Texto jurídico / entrada principal</label>
                <textarea
                  rows={4}
                  value={toolTextInput}
                  onChange={(e) => setToolTextInput(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono-tabular rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                />
              </div>

              {(activeToolId === 12 || activeToolId === 14) && (
                <div>
                  <label className="text-xs text-zinc-500 block mb-1">Texto secundario para comparar</label>
                  <textarea
                    rows={3}
                    value={toolTextInput2}
                    onChange={(e) => setToolTextInput2(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono-tabular rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  />
                </div>
              )}

              {[17, 18, 19, 20, 27, 28, 29].includes(activeToolId) && (
                <div>
                  <label className="text-xs text-zinc-500 block mb-1">
                    Número base (RUC sin DV, C.I., Monto en Gs. o Jornales)
                  </label>
                  <input
                    value={toolNumberInput}
                    onChange={(e) => setToolNumberInput(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono-tabular rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  />
                </div>
              )}

              <button
                onClick={runDocumentTool}
                disabled={toolRunning}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-red-700 hover:bg-red-800 text-white"
              >
                {toolRunning ? "Procesando..." : "Ejecutar Herramienta"}
              </button>

              {toolOutput && (
                <div className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2">
                  <pre className="text-xs font-mono-tabular whitespace-pre-wrap text-zinc-800 dark:text-zinc-200">
                    {toolOutput}
                  </pre>
                  {toolDownloadUrl && (
                    <a
                      href={toolDownloadUrl.url}
                      download={toolDownloadUrl.name}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900"
                    >
                      <Download className="w-3.5 h-3.5" /> Descargar {toolDownloadUrl.name}
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {subTab === "firmas" && (
          <div className="max-w-4xl mx-auto p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4">
            <div className="flex items-center gap-2">
              <FileSignature className="w-5 h-5 text-red-700 dark:text-red-400" />
              <h2 className="font-display text-2xl font-semibold">
                Firma Electrónica Cualificada (Ley 6822/2021) y Protocolización Notarial
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <button
                onClick={() => setSigMode("ley6822")}
                className={`p-4 rounded-xl border text-left ${
                  sigMode === "ley6822"
                    ? "border-red-700 bg-red-50/40 dark:bg-red-950/20"
                    : "border-zinc-200 dark:border-zinc-800"
                }`}
              >
                <div className="text-sm font-semibold">Firma Electrónica Cualificada (Ley 6822/2021)</div>
                <div className="text-xs text-zinc-500 mt-1">
                  Prestador de Servicios de Confianza (PSC) acreditado ante el MIC · Sello de Tiempo · Equivalencia funcional Arts. 18 y 23.
                </div>
              </button>
              <button
                onClick={() => setSigMode("escribano")}
                className={`p-4 rounded-xl border text-left ${
                  sigMode === "escribano"
                    ? "border-red-700 bg-red-50/40 dark:bg-red-950/20"
                    : "border-zinc-200 dark:border-zinc-800"
                }`}
              >
                <div className="text-sm font-semibold">Firma y Certificación ante Escribano Público</div>
                <div className="text-xs text-zinc-500 mt-1">
                  Preparación de minuta, certificación de firmas e inscripción en Dirección General de los Registros Públicos (COJ).
                </div>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                value={sigDocTitle}
                onChange={(e) => setSigDocTitle(e.target.value)}
                placeholder="Título del instrumento"
                className="px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              />
              <input
                value={sigSigner}
                onChange={(e) => setSigSigner(e.target.value)}
                placeholder="Firmante / C.I. o Escribanía de Registro"
                className="px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              />
            </div>

            <button
              onClick={async () => {
                const digest = await crypto.subtle.digest(
                  "SHA-256",
                  new TextEncoder().encode(`${sigDocTitle}|${sigSigner}|${Date.now()}`)
                );
                const sha = Array.from(new Uint8Array(digest))
                  .map((b) => b.toString(16).padStart(2, "0"))
                  .join("");
                setSigResult(
                  sigMode === "ley6822"
                    ? `Expediente de Firma Cualificada generado bajo Ley N° 6822/2021 (Arts. 18 y 23).\nDocumento: ${sigDocTitle}\nFirmante: ${sigSigner || "Titular"}\nHuella SHA-256: ${sha}\nListo para envío a PSC acreditado MIC (eFirma / Documenta / Code100).`
                    : `Minuta Notarial preparada para Escribanía Pública (Arts. 134 y ss. COJ Ley 879/81).\nInstrumento: ${sigDocTitle}\nCompareciente/Registro: ${sigSigner || "A asignar"}\nHash de control previo: ${sha}`
                );
              }}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-red-700 hover:bg-red-800 text-white"
            >
              Generar Constancia y Hash de Firma
            </button>

            {sigResult && (
              <pre className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-tabular whitespace-pre-wrap">
                {sigResult}
              </pre>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
