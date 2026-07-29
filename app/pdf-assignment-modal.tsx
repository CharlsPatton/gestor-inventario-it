"use client";

import { useMemo, useRef, useState } from "react";

export type PdfAsset = {
  id: string; source: string; assignedTo: string; hostName: string; status: string;
  ownership: string; type: string; serial: string; brand: string; model: string;
  specs: string; previousUsers: string; notes: string; value: string;
  createdAt: string; updatedAt: string; qualityFlags: string[];
};

type Result = {
  detectedName: string;
  products: DetectedProduct[];
  usedOcr: boolean;
  pages: number;
};

type DetectedProduct = {
  article: string;
  model: string;
  serial: string;
  asset: PdfAsset | null;
  match: "exact" | "corrected" | "none";
};

export type PdfImportProduct = {
  assetId: string;
  article: string;
  brandOrModel: string;
  serial: string;
};

type PositionedText = { str: string; transform: number[] };

type Progress = { label: string; value: number };

const normalizeSerial = (value: string) => value.toUpperCase().replace(/[^A-Z0-9]/g, "");
const comparableSerial = (value: string) => normalizeSerial(value).replaceAll("O", "0").replace(/[IL]/g, "1").replaceAll("S", "5");
const normalizeWords = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es").replace(/[^a-z\s]/g, " ").replace(/\s+/g, " ").trim();

export function findAsset(text: string, assets: PdfAsset[]) {
  const compactText = normalizeSerial(text);
  const comparableText = comparableSerial(text);
  const valid = assets.filter(asset => normalizeSerial(asset.serial).length >= 5);
  const exact = valid.filter(asset => compactText.includes(normalizeSerial(asset.serial))).sort((a, b) => b.serial.length - a.serial.length);
  if (exact.length === 1) return { asset: exact[0], serial: exact[0].serial, match: "exact" as const };

  const corrected = valid.filter(asset => comparableText.includes(comparableSerial(asset.serial))).sort((a, b) => b.serial.length - a.serial.length);
  if (corrected.length === 1) return { asset: corrected[0], serial: corrected[0].serial, match: "corrected" as const };
  return { asset: null, serial: "", match: "none" as const };
}

export function findSerialCandidate(text: string) {
  const flattened = text.replace(/[|_[\]{}]/g, " ");
  const labelled = flattened.match(/(?:n(?:[.º°o]|úmero)?\s*(?:de\s*)?serie|serial|s\s*[\/]\s*n|service\s*tag)\s*[:#\-]?\s*([A-Z0-9][A-Z0-9\-]{4,24})/i);
  return labelled?.[1]?.toUpperCase() || "";
}

export function parseStructuredItems(items: PositionedText[], assets: PdfAsset[]) {
  const cleanItems = items.map(item => ({ text: item.str.trim(), x: item.transform[4] || 0, y: item.transform[5] || 0 })).filter(item => item.text);
  const lines: { y: number; items: { text: string; x: number; y: number }[] }[] = [];
  for (const item of cleanItems.sort((a, b) => b.y - a.y || a.x - b.x)) {
    let line = lines.find(candidate => Math.abs(candidate.y - item.y) <= 6);
    if (!line) { line = { y: item.y, items: [] }; lines.push(line); }
    line.items.push(item);
  }
  for (const line of lines) line.items.sort((a, b) => a.x - b.x);

  let name = "";
  for (const line of lines) {
    const label = line.items.find(item => normalizeWords(item.text).includes("nombre completo"));
    if (!label) continue;
    const value = cleanPerson(line.items.filter(item => item.x > label.x + 20 && item !== label).map(item => item.text).join(" "));
    if (plausiblePerson(value)) { name = value; break; }
  }

  const header = lines.find(line => {
    const value = normalizeWords(line.items.map(item => item.text).join(" "));
    return value.includes("articulo") && value.includes("marca") && value.includes("serie") && value.includes("observaciones");
  });
  if (!header) return { name, products: [] as DetectedProduct[] };

  const headerX = {
    article: header.items.find(item => normalizeWords(item.text).includes("articulo"))?.x,
    model: header.items.find(item => normalizeWords(item.text).includes("marca"))?.x,
    serial: header.items.find(item => normalizeWords(item.text).includes("serie"))?.x,
    observations: header.items.find(item => normalizeWords(item.text).includes("observaciones"))?.x,
  };
  if (Object.values(headerX).some(value => value === undefined)) return { name, products: [] as DetectedProduct[] };
  const columns = [
    { key: "article" as const, x: headerX.article! },
    { key: "model" as const, x: headerX.model! },
    { key: "serial" as const, x: headerX.serial! },
    { key: "observations" as const, x: headerX.observations! },
  ];
  const signatureY = lines.find(line => line.y < header.y && normalizeWords(line.items.map(item => item.text).join(" ")).includes("firma del empleado"))?.y ?? -Infinity;
  const products: DetectedProduct[] = [];
  for (const line of lines.filter(line => line.y < header.y - 3 && line.y > signatureY + 3)) {
    const cells = { article: [] as string[], model: [] as string[], serial: [] as string[], observations: [] as string[] };
    for (const item of line.items) {
      const column = columns.reduce((best, candidate) => Math.abs(candidate.x - item.x) < Math.abs(best.x - item.x) ? candidate : best);
      cells[column.key].push(item.text);
    }
    const article = cleanPerson(cells.article.join(" "));
    const model = cleanPerson(cells.model.join(" "));
    const serial = cells.serial.join("").replace(/\s+/g, "").toUpperCase();
    if (!article && !model && !serial) continue;
    const found = serial ? findAsset(serial, assets) : { asset: null, match: "none" as const };
    products.push({ article, model, serial, asset: found.asset, match: found.match });
  }
  return { name, products };
}

function cleanPerson(value: string) {
  return value.replace(/[|_[\]{}]/g, " ").replace(/\s+/g, " ").replace(/^[\s:;,.\-]+|[\s:;,.\-]+$/g, "").trim();
}

function plausiblePerson(value: string) {
  const words = cleanPerson(value).split(/\s+/).filter(Boolean);
  return words.length >= 2 && words.length <= 6 && !/\d|n[uú]mero|serie|modelo|empresa|firma|fecha|equipo|sala|oficina/i.test(value);
}

export function findPerson(text: string, assets: PdfAsset[]) {
  const lines = text.split(/\r?\n/).map(cleanPerson).filter(Boolean);
  const labels = /^(?:nombre(?:\s+y\s+apellidos)?|emplead[oa]|trabajador(?:a)?|usuario|entregado\s+a|asignado\s+a)\s*[:\-]?\s*(.*)$/i;
  for (let index = 0; index < lines.length; index += 1) {
    const match = lines[index].match(labels);
    if (!match) continue;
    const sameLine = cleanPerson(match[1] || "");
    if (plausiblePerson(sameLine)) return sameLine;
    const nextLine = cleanPerson(lines[index + 1] || "");
    if (plausiblePerson(nextLine)) return nextLine;
  }

  const normalizedDocument = normalizeWords(text);
  const knownPeople = Array.from(new Set(assets.map(asset => cleanPerson(asset.assignedTo)).filter(plausiblePerson))).sort((a, b) => b.length - a.length);
  const known = knownPeople.find(person => normalizedDocument.includes(normalizeWords(person)));
  if (known) return known;
  return "";
}

async function extractPdf(file: File, assets: PdfAsset[], update: (progress: Progress) => void): Promise<Result> {
  const pdfjs = await import("pdfjs-dist/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pageCount = Math.min(pdf.numPages, 5);
  const textParts: string[] = [];
  let structuredName = "";
  const structuredProducts: DetectedProduct[] = [];

  for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
    update({ label: `Leyendo texto · página ${pageNumber} de ${pageCount}`, value: Math.round((pageNumber / pageCount) * 28) });
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    const annotations = await page.getAnnotations({ intent: "display" });
    const annotationItems: PositionedText[] = annotations.flatMap(annotation => {
      const value = annotation.contentsObj?.str || annotation.textContent?.join(" ") || "";
      return value && annotation.rect ? [{ str: value, transform: [0, 0, 0, 0, annotation.rect[0], annotation.rect[1]] }] : [];
    });
    const positionedItems = [...content.items.filter(item => "str" in item) as PositionedText[], ...annotationItems];
    textParts.push(positionedItems.map(item => item.str).join("\n"));
    const structured = parseStructuredItems(positionedItems, assets);
    if (!structuredName && structured.name) structuredName = structured.name;
    structuredProducts.push(...structured.products);
  }

  let text = textParts.join("\n");
  let name = structuredName || findPerson(text, assets);
  let products = structuredProducts;
  let usedOcr = false;

  if (!products.length || !name || text.replace(/\s/g, "").length < 80) {
    usedOcr = true;
    const { createWorker } = await import("tesseract.js");
    const worker = await createWorker("eng", 1, {
      logger: message => {
        if (message.status === "recognizing text") update({ label: `Reconociendo documento escaneado · ${Math.round(message.progress * 100)}%`, value: 35 + Math.round(message.progress * 55) });
      },
    });
    try {
      const ocrParts: string[] = [];
      for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
        const page = await pdf.getPage(pageNumber);
        const viewport = page.getViewport({ scale: 2 });
        const canvas = window.document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) throw new Error("No se pudo preparar la página para OCR.");
        await page.render({ canvas, canvasContext: context, viewport }).promise;
        const response = await worker.recognize(canvas);
        ocrParts.push(response.data.text);
      }
      text = `${text}\n${ocrParts.join("\n")}`;
      if (!name) name = findPerson(text, assets);
      if (!products.length) {
        const serial = findSerialCandidate(text);
        const found = serial ? findAsset(serial, assets) : { asset: null, match: "none" as const };
        if (serial || found.asset) products = [{ article: "Equipo", model: "", serial: serial || found.asset?.serial || "", asset: found.asset, match: found.match }];
      }
    } finally {
      await worker.terminate();
    }
  }

  update({ label: "Comprobando la coincidencia", value: 96 });
  return { detectedName: name, products, usedOcr, pages: pdf.numPages };
}

export default function PdfAssignmentModal({
  assets,
  onClose,
  onImport,
  onComplete,
}: {
  assets: PdfAsset[];
  onClose: () => void;
  onImport: (person: string, products: PdfImportProduct[]) => Promise<{ assigned: number; created: number } | null>;
  onComplete?: (assigned: number, created: number) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [progress, setProgress] = useState<Progress | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [person, setPerson] = useState("");
  const [serialQueries, setSerialQueries] = useState<string[]>([]);
  const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const processFile = async (file?: File) => {
    if (!file) return;
    setError(""); setResult(null); setSelectedAssetIds([]); setSerialQueries([]);
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) { setError("El archivo debe ser un PDF."); return; }
    if (file.size > 20 * 1024 * 1024) { setError("El PDF supera el límite de 20 MB."); return; }
    setFileName(file.name); setProgress({ label: "Abriendo el documento", value: 5 });
    try {
      const next = await extractPdf(file, assets, setProgress);
      setResult(next);
      setPerson(next.detectedName);
      setSerialQueries(next.products.map(product => product.serial));
      setSelectedAssetIds(next.products.map(product => product.asset?.id || ""));
    } catch (cause) {
      console.error(cause);
      setError("No se ha podido leer el PDF. Prueba con un escaneo más nítido o introduce la asignación manualmente.");
    } finally { setProgress(null); }
  };

  const resolvedProducts = useMemo(() => (result?.products || []).map((product, index) => ({
    ...product,
    asset: product.asset || assets.find(asset => asset.id === selectedAssetIds[index]) || null,
    serial: serialQueries[index]?.trim().toUpperCase() || product.serial,
  })), [assets, result, selectedAssetIds, serialQueries]);
  const importableProducts = resolvedProducts.filter(product => product.asset || normalizeSerial(product.serial).length >= 3);
  const newProducts = importableProducts.filter(product => !product.asset);
  const incompleteProducts = resolvedProducts.filter(product => !product.asset && normalizeSerial(product.serial).length < 3);

  const suggestionsFor = (index: number) => {
    const term = normalizeSerial(serialQueries[index] || "");
    if (term.length < 2 || resolvedProducts[index]?.asset) return [];
    return assets.filter(asset => normalizeSerial(asset.serial).includes(term)).slice(0, 6);
  };

  const changeSerial = (index: number, value: string) => {
    setSerialQueries(current => current.map((entry, position) => position === index ? value : entry));
    const normalized = normalizeSerial(value);
    const exact = assets.filter(asset => normalizeSerial(asset.serial) === normalized);
    setSelectedAssetIds(current => current.map((entry, position) => position === index ? (exact.length === 1 ? exact[0].id : "") : entry));
  };

  const chooseAsset = (index: number, asset: PdfAsset) => {
    setSelectedAssetIds(current => current.map((entry, position) => position === index ? asset.id : entry));
    setSerialQueries(current => current.map((entry, position) => position === index ? asset.serial : entry));
  };

  const resetFile = () => {
    setResult(null);
    setFileName("");
    setError("");
    setSerialQueries([]);
    setSelectedAssetIds([]);
    if (inputRef.current) inputRef.current.value = "";
  };

  const confirm = async () => {
    if (!importableProducts.length || !person.trim()) return;
    setSaving(true);
    setError("");
    try {
      const saved = await onImport(person.trim(), importableProducts.map(product => ({
        assetId: product.asset?.id || "",
        article: product.article,
        brandOrModel: product.model,
        serial: product.asset?.serial || product.serial,
      })));
      if (!saved) throw new Error("No se pudo completar la importación del PDF.");
      onComplete?.(saved.assigned, saved.created);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudieron guardar las asignaciones.");
    } finally {
      setSaving(false);
    }
  };

  const conflicts = importableProducts.filter(product => product.asset?.assignedTo && person && normalizeWords(product.asset.assignedTo) !== normalizeWords(person));
  return <div className="modal-wrap" role="dialog" aria-modal="true" aria-label="Asignar equipo desde PDF">
    <button className="modal-backdrop" aria-label="Cerrar" onClick={onClose}/>
    <section className="modal pdf-modal">
      <div className="modal-head"><div><p className="eyebrow">Asignación automática</p><h2>Asignar desde un PDF</h2><p className="modal-intro">El documento se procesa en este navegador. Nada se modifica hasta que confirmes.</p></div><button type="button" className="close-button" onClick={onClose} aria-label="Cerrar">×</button></div>
      {!result && <button type="button" className={`pdf-dropzone ${progress ? "processing" : ""}`} onClick={() => !progress && inputRef.current?.click()} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); void processFile(event.dataTransfer.files[0]); }} disabled={Boolean(progress)}>
        <span className="pdf-symbol">PDF</span><b>{fileName || "Selecciona o arrastra el documento"}</b><span>{progress ? progress.label : "PDF de entrega o asignación · máximo 20 MB"}</span>
        {progress && <span className="progress-track"><i style={{ width: `${progress.value}%` }}/></span>}
      </button>}
      <input ref={inputRef} className="visually-hidden" type="file" accept="application/pdf,.pdf" onChange={event => void processFile(event.target.files?.[0])}/>
      {error && <div className="pdf-error"><b>{result ? "No se pudo guardar" : "No se pudo analizar"}</b><span>{error}</span>{!result && <button type="button" className="secondary" onClick={() => inputRef.current?.click()}>Elegir otro PDF</button>}</div>}
      {result && <div className="pdf-result">
        <label className="pdf-person">Persona detectada<input value={person} onChange={event => setPerson(event.target.value)} placeholder="Nombre y apellidos"/><small>Revísalo antes de confirmar; puedes corregirlo aquí.</small></label>
        {!person && <div className="warning-box"><span>!</span><div><b>No se detectó el nombre</b><span>Escríbelo manualmente para poder confirmar la asignación.</span></div></div>}
        <div className="detected-products-head"><div><b>Productos detectados</b><span>{result.products.length} {result.products.length === 1 ? "producto" : "productos"} en el documento</span></div><span className={incompleteProducts.length ? "pending" : "complete"}>{importableProducts.length}/{result.products.length} preparados</span></div>
        {!result.products.length && <div className="warning-box"><span>!</span><div><b>No se detectaron productos</b><span>El documento no coincide con la estructura esperada o la tabla está vacía.</span></div></div>}
        <div className="detected-products">{resolvedProducts.map((product, index) => {
          const suggestions = suggestionsFor(index);
          return <section className={`detected-product ${product.asset ? "matched" : "unmatched"}`} key={`${product.serial}-${index}`}><div className="product-source"><span>{product.asset ? "✓" : "!"}</span><div><small>{product.article || "Producto sin tipo"}</small><b>{product.model || "Modelo no indicado"}</b><code>{product.serial || "Sin número de serie"}</code></div></div>
            {product.asset ? <div className="product-match"><span>Equipo #{product.asset.id}</span><b>{[product.asset.brand, product.asset.model].filter(Boolean).join(" ") || product.asset.hostName}</b><small>{product.match === "corrected" ? "Coincidencia corregida" : product.match === "exact" ? "Coincidencia exacta" : "Seleccionado manualmente"}</small></div> : product.serial ? <div className="serial-picker"><label>Número de serie<input value={serialQueries[index] || ""} onChange={event => changeSerial(index, event.target.value)} placeholder="Número de serie" autoComplete="off"/><small>{suggestions.length ? "Selecciona una coincidencia si ya existe" : "Se añadirá al inventario y se asignará al usuario"}</small></label>{suggestions.length > 0 && <div className="serial-suggestions">{suggestions.map(asset => <button type="button" key={asset.id} onClick={() => chooseAsset(index, asset)}><span><b>{asset.serial}</b><small>Equipo #{asset.id}</small></span><span>{[asset.brand, asset.model].filter(Boolean).join(" ") || asset.hostName}</span></button>)}</div>}</div> : <div className="product-no-serial">Falta el número de serie para darlo de alta</div>}
          </section>;
        })}</div>
        {conflicts.length > 0 && <div className="warning-box"><span>!</span><div><b>{conflicts.length === 1 ? "Cambio de usuario" : "Cambios de usuario"}</b><span>Los usuarios actuales se conservarán en el historial anterior.</span></div></div>}
        {newProducts.length > 0 && <div className="pdf-create-box"><span>+</span><div><b>Se añadirán {newProducts.length} {newProducts.length === 1 ? "producto nuevo" : "productos nuevos"}</b><span>Se crearán en el inventario con los datos del PDF y quedarán vinculados a {person || "la persona indicada"}.</span></div></div>}
        {incompleteProducts.length > 0 && <div className="warning-box"><span>!</span><div><b>{incompleteProducts.length} {incompleteProducts.length === 1 ? "producto necesita revisión" : "productos necesitan revisión"}</b><span>Introduce un número de serie válido para poder incluirlos.</span></div></div>}
        <div className="pdf-meta">{result.pages} pág. · {result.usedOcr ? "OCR aplicado al escaneo" : "texto digital extraído"}</div>
        <div className="modal-actions"><button type="button" className="secondary" onClick={resetFile}>Usar otro PDF</button><button type="button" className="primary" disabled={!importableProducts.length || Boolean(incompleteProducts.length) || !person.trim() || saving} onClick={() => void confirm()}>{saving ? "Guardando…" : `Confirmar ${importableProducts.length} ${importableProducts.length === 1 ? "asignación" : "asignaciones"}${newProducts.length ? ` · crear ${newProducts.length}` : ""}`}</button></div>
      </div>}
    </section>
  </div>;
}
