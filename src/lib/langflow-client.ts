import {
  buildLangflowHeaders,
  getLangflowConfig,
  SMARTREAD_DEFAULTS,
} from "./langflow-config";

export interface FlowHealthStatus {
  connected: boolean;
  baseUrl: string;
  flowId: string;
  flowName?: string;
  description?: string;
  lastTestedVersion?: string;
  error?: string;
}

export interface IngestProgressEvent {
  stage: "upload" | "read" | "split" | "ingest" | "done" | "error";
  label: string;
  detail?: string;
}

export interface IngestOptions {
  chunkSize?: number;
  chunkOverlap?: number;
  advancedMode?: boolean;
  collectionName?: string;
}

export interface ChatStreamCallbacks {
  onStatus: (status: string) => void;
  onToken: (chunk: string) => void;
  onFinal: (fullText: string) => void;
  onError: (errorMessage: string) => void;
}

interface LangflowNodeTemplateField {
  value?: unknown;
  file_path?: unknown;
  [key: string]: unknown;
}

interface LangflowNodeData {
  id: string;
  data?: {
    id?: string;
    node?: {
      template?: Record<string, LangflowNodeTemplateField>;
      [key: string]: unknown;
    };
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

interface LangflowGraphData {
  nodes: LangflowNodeData[];
  edges: unknown[];
  viewport?: unknown;
}

function extractMessageTextFromRunResult(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const root = payload as Record<string, unknown>;

  const outputs = root.outputs as Array<Record<string, unknown>> | undefined;
  if (Array.isArray(outputs) && outputs.length > 0) {
    const firstOut = outputs[0]?.outputs as Array<Record<string, unknown>> | undefined;
    if (Array.isArray(firstOut) && firstOut.length > 0) {
      const candidate = firstOut[0];
      const results = candidate?.results as Record<string, unknown> | undefined;
      const msg = results?.message as Record<string, unknown> | undefined;
      if (typeof msg?.text === "string") return msg.text;
      if (typeof msg?.data === "object" && msg.data !== null) {
        const inner = (msg.data as Record<string, unknown>).text;
        if (typeof inner === "string") return inner;
      }
      const artifacts = candidate?.artifacts as Record<string, unknown> | undefined;
      if (typeof artifacts?.message === "string") return artifacts.message;
      const messages = candidate?.messages as Array<Record<string, unknown>> | undefined;
      if (Array.isArray(messages) && typeof messages[0]?.message === "string") {
        return messages[0].message;
      }
    }
  }

  if (typeof root.text === "string") return root.text;
  return "";
}

function extractStreamErrorText(
  payload: Record<string, unknown>,
  data: Record<string, unknown>
): string {
  const candidates = [
    data.error,
    payload.error,
    data.message,
    payload.message,
    data.detail,
    data.text,
  ];
  for (const item of candidates) {
    if (typeof item === "string" && item.trim()) {
      return item.trim();
    }
    if (item && typeof item === "object") {
      const obj = item as Record<string, unknown>;
      for (const key of ["message", "detail", "error", "text"]) {
        if (typeof obj[key] === "string" && (obj[key] as string).trim()) {
          return (obj[key] as string).trim();
        }
      }
      try {
        return JSON.stringify(obj).slice(0, 400);
      } catch {
        // Ignore serialization failure
      }
    }
  }
  return "Terjadi kesalahan pada Agent SmartRead.";
}

async function readErrorBody(res: Response): Promise<string> {
  try {
    const text = await res.text();
    if (!text) return `HTTP ${res.status} ${res.statusText}`;
    try {
      const parsed = JSON.parse(text) as Record<string, unknown>;
      if (typeof parsed.detail === "string") return parsed.detail;
      if (typeof parsed.message === "string") return parsed.message;
    } catch {
      // Plain text error body
    }
    return text.slice(0, 400);
  } catch {
    return `HTTP ${res.status} ${res.statusText}`;
  }
}

export async function checkFlowHealth(): Promise<FlowHealthStatus> {
  const cfg = getLangflowConfig();
  try {
    const res = await fetch(`${cfg.baseUrl}/api/v1/flows/${cfg.flowId}`, {
      method: "GET",
      headers: buildLangflowHeaders(cfg.apiKey),
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });

    if (!res.ok) {
      const apiErr = await readErrorBody(res);
      let serverReachable = false;
      try {
        const healthRes = await fetch(`${cfg.baseUrl}/health`, {
          method: "GET",
          signal: AbortSignal.timeout(3000),
          cache: "no-store",
        });
        serverReachable = healthRes.ok;
      } catch {
        serverReachable = false;
      }

      const hint =
        serverReachable &&
        (res.status === 401 ||
          res.status === 403 ||
          apiErr.toLowerCase().includes("authentication"))
          ? `Server Langflow aktif di ${cfg.baseUrl}, namun membutuhkan LANGFLOW_API_KEY pada .env.local (${apiErr}).`
          : apiErr;

      return {
        connected: false,
        baseUrl: cfg.baseUrl,
        flowId: cfg.flowId,
        error: hint,
      };
    }

    const flow = (await res.json()) as Record<string, unknown>;
    return {
      connected: true,
      baseUrl: cfg.baseUrl,
      flowId: cfg.flowId,
      flowName:
        typeof flow.name === "string" ? flow.name : SMARTREAD_DEFAULTS.flowName,
      description:
        typeof flow.description === "string"
          ? flow.description
          : SMARTREAD_DEFAULTS.tagline,
      lastTestedVersion:
        typeof flow.last_tested_version === "string"
          ? flow.last_tested_version
          : SMARTREAD_DEFAULTS.langflowVersion,
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Tidak dapat menjangkau server Langflow";
    return {
      connected: false,
      baseUrl: cfg.baseUrl,
      flowId: cfg.flowId,
      error: message,
    };
  }
}

async function fetchFlowGraph(): Promise<LangflowGraphData> {
  const cfg = getLangflowConfig();
  const res = await fetch(`${cfg.baseUrl}/api/v1/flows/${cfg.flowId}`, {
    method: "GET",
    headers: buildLangflowHeaders(cfg.apiKey),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Gagal memuat flow Langflow: ${await readErrorBody(res)}`);
  }
  const flow = (await res.json()) as { data?: LangflowGraphData };
  if (!flow.data || !Array.isArray(flow.data.nodes)) {
    throw new Error("Struktur data flow Langflow tidak valid.");
  }
  return flow.data;
}

export async function uploadFileToLangflow(file: File): Promise<string> {
  const cfg = getLangflowConfig();
  const formData = new FormData();
  formData.append("file", file, file.name);

  const res = await fetch(`${cfg.baseUrl}/api/v1/files/upload/${cfg.flowId}`, {
    method: "POST",
    headers: buildLangflowHeaders(cfg.apiKey),
    body: formData,
  });

  if (!res.ok) {
    throw new Error(`Upload ke Langflow gagal: ${await readErrorBody(res)}`);
  }

  const data = (await res.json()) as Record<string, unknown>;
  const filePath =
    (typeof data.file_path === "string" && data.file_path) ||
    (typeof data.path === "string" && data.path) ||
    (typeof data.name === "string" && data.name);

  if (!filePath) {
    throw new Error("Langflow tidak mengembalikan file_path setelah upload.");
  }
  return filePath;
}

function patchIngestionGraph(
  graph: LangflowGraphData,
  filePath: string,
  options: IngestOptions
): LangflowGraphData {
  const cfg = getLangflowConfig();
  const cloned = structuredClone(graph);

  const chunkSize = options.chunkSize ?? SMARTREAD_DEFAULTS.chunkSize;
  const chunkOverlap = options.chunkOverlap ?? SMARTREAD_DEFAULTS.chunkOverlap;
  const advancedMode = options.advancedMode ?? false;
  const collectionName =
    options.collectionName || SMARTREAD_DEFAULTS.astraCollection;

  for (const node of cloned.nodes) {
    const template = node.data?.node?.template;
    if (!template) continue;

    if (node.id === cfg.nodes.file) {
      if (template.path) {
        template.path.file_path = [filePath];
      }
      if (template.advanced_mode) {
        template.advanced_mode.value = advancedMode;
      }
    } else if (node.id === cfg.nodes.splitText) {
      if (template.chunk_size) {
        template.chunk_size.value = chunkSize;
      }
      if (template.chunk_overlap) {
        template.chunk_overlap.value = chunkOverlap;
      }
    } else if (node.id === cfg.nodes.ingestAstra) {
      if (template.collection_name) {
        template.collection_name.value = collectionName;
      }
    }
  }

  return cloned;
}

async function consumeBuildEventStream(
  res: Response,
  onEvent: (event: IngestProgressEvent) => void
): Promise<void> {
  const cfg = getLangflowConfig();
  if (!res.body) {
    throw new Error("Stream build Langflow kosong.");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const processLine = (rawLine: string) => {
    const line = rawLine.trim();
    if (!line) return;
    const jsonStr = line.startsWith("data:") ? line.slice(5).trim() : line;
    if (!jsonStr || jsonStr === "[DONE]") return;

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(jsonStr) as Record<string, unknown>;
    } catch {
      return;
    }

    const eventType = typeof parsed.event === "string" ? parsed.event : "";
    const data = (parsed.data ?? parsed) as Record<string, unknown>;

    if (eventType === "error" || data.error) {
      throw new Error(extractStreamErrorText(parsed, data));
    }

    if (eventType === "end_vertex") {
      const buildData = data.build_data as Record<string, unknown> | undefined;
      const vertexId =
        (typeof buildData?.id === "string" && buildData.id) ||
        (typeof data.id === "string" && data.id) ||
        "";
      const valid = buildData?.valid !== false;

      if (!valid) {
        throw new Error(`Komponen ${vertexId || "ingesti"} gagal divalidasi.`);
      }

      if (vertexId === cfg.nodes.file) {
        onEvent({
          stage: "split",
          label: "Memecah teks menjadi potongan (Split Text)",
          detail: "File berhasil dibaca oleh FileComponent.",
        });
      } else if (vertexId === cfg.nodes.splitText) {
        onEvent({
          stage: "ingest",
          label: "Menghitung embedding & menyimpan ke Astra DB",
          detail: "Chunks siap diindeks ke vector store.",
        });
      } else if (vertexId === cfg.nodes.ingestAstra) {
        onEvent({
          stage: "done",
          label: "Ingesti ke Astra DB selesai",
          detail: "Dokumen siap ditanyakan melalui Asisten Baca Pintar.",
        });
      }
    } else if (eventType === "end") {
      onEvent({
        stage: "done",
        label: "Ingesti ke Astra DB selesai",
        detail: "Pipeline ingesti selesai.",
      });
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      processLine(line);
    }
  }
  if (buffer.trim()) {
    processLine(buffer);
  }
}

export async function runIngestionPipeline(
  file: File,
  options: IngestOptions,
  onEvent: (event: IngestProgressEvent) => void
): Promise<{ filePath: string }> {
  const cfg = getLangflowConfig();

  onEvent({
    stage: "upload",
    label: `Mengunggah ${file.name} ke Langflow...`,
  });
  const filePath = await uploadFileToLangflow(file);

  onEvent({
    stage: "read",
    label: "Membaca dokumen (Read File)...",
    detail: `Path: ${filePath}`,
  });

  const baseGraph = await fetchFlowGraph();
  const patchedGraph = patchIngestionGraph(baseGraph, filePath, options);

  const buildUrl = `${cfg.baseUrl}/api/v1/build/${cfg.flowId}/flow?stop_component_id=${encodeURIComponent(
    cfg.nodes.ingestAstra
  )}`;

  const buildRes = await fetch(buildUrl, {
    method: "POST",
    headers: buildLangflowHeaders(cfg.apiKey, {
      "Content-Type": "application/json",
    }),
    body: JSON.stringify({
      data: patchedGraph,
      stop_component_id: cfg.nodes.ingestAstra,
    }),
  });

  if (!buildRes.ok) {
    throw new Error(`Build ingesti gagal: ${await readErrorBody(buildRes)}`);
  }

  const contentType = buildRes.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const json = (await buildRes.json()) as { job_id?: string };
    if (json.job_id) {
      const eventsRes = await fetch(
        `${cfg.baseUrl}/api/v1/build/${json.job_id}/events`,
        {
          method: "GET",
          headers: buildLangflowHeaders(cfg.apiKey),
        }
      );
      if (!eventsRes.ok) {
        throw new Error(
          `Gagal membaca stream build Langflow: ${await readErrorBody(eventsRes)}`
        );
      }
      await consumeBuildEventStream(eventsRes, onEvent);
      return { filePath };
    }
  }

  await consumeBuildEventStream(buildRes, onEvent);
  return { filePath };
}

export async function streamAgentChat(
  params: { message: string; sessionId: string },
  callbacks: ChatStreamCallbacks
): Promise<void> {
  const cfg = getLangflowConfig();
  const url = `${cfg.baseUrl}/api/v1/run/${cfg.flowId}?stream=true`;

  callbacks.onStatus("Menghubungkan ke Asisten Baca Pintar...");

  const res = await fetch(url, {
    method: "POST",
    headers: buildLangflowHeaders(cfg.apiKey, {
      "Content-Type": "application/json",
      Accept: "text/event-stream, application/x-ndjson, application/json",
    }),
    body: JSON.stringify({
      input_value: params.message,
      input_type: "chat",
      output_type: "chat",
      session_id: params.sessionId,
    }),
  });

  if (!res.ok) {
    callbacks.onError(`Langflow API error: ${await readErrorBody(res)}`);
    return;
  }

  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const json = (await res.json()) as unknown;
    const text = extractMessageTextFromRunResult(json);
    if (text) {
      callbacks.onFinal(text);
    } else {
      callbacks.onError("Langflow tidak mengembalikan teks jawaban.");
    }
    return;
  }

  if (!res.body) {
    callbacks.onError("Stream respons Langflow kosong.");
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let accumulatedTokens = "";
  let lastAddedAiMessage = "";
  let finalEmitted = false;
  let pendingSseEvent = "";

  const handleParsedEvent = (
    eventType: string,
    payload: Record<string, unknown>
  ) => {
    const data =
      typeof payload.data === "object" && payload.data !== null
        ? (payload.data as Record<string, unknown>)
        : payload;

    if (eventType === "error" || payload.error || data.error) {
      const errMsg = extractStreamErrorText(payload, data);
      callbacks.onError(errMsg);
      finalEmitted = true;
      return;
    }

    if (eventType === "token") {
      const chunk =
        (typeof data.chunk === "string" && data.chunk) ||
        (typeof payload.chunk === "string" && payload.chunk) ||
        "";
      if (chunk) {
        accumulatedTokens += chunk;
        callbacks.onToken(chunk);
      }
      return;
    }

    if (eventType === "add_message") {
      const sender = typeof data.sender === "string" ? data.sender : "";
      const contentBlocks = data.content_blocks as
        | Array<Record<string, unknown>>
        | undefined;
      if (Array.isArray(contentBlocks)) {
        for (const block of contentBlocks) {
          const title = typeof block.title === "string" ? block.title : "";
          const contents = block.contents as
            | Array<Record<string, unknown>>
            | undefined;
          if (title.toLowerCase().includes("step") && Array.isArray(contents)) {
            for (const step of contents) {
              const name = typeof step.name === "string" ? step.name : "";
              if (name.includes("search_documents")) {
                callbacks.onStatus("Mencari konteks relevan di Astra DB...");
              }
            }
          }
        }
      }

      if (sender === "Machine" && typeof data.text === "string" && data.text) {
        lastAddedAiMessage = data.text;
      }
      return;
    }

    if (eventType === "end") {
      const resultText = extractMessageTextFromRunResult(data.result ?? data);
      const bestText = resultText || accumulatedTokens || lastAddedAiMessage;
      callbacks.onFinal(bestText);
      finalEmitted = true;
    }
  };

  const processLine = (rawLine: string) => {
    const line = rawLine.trim();
    if (!line) {
      pendingSseEvent = "";
      return;
    }
    if (line.startsWith("event:")) {
      pendingSseEvent = line.slice(6).trim();
      return;
    }
    const jsonText = line.startsWith("data:") ? line.slice(5).trim() : line;
    if (!jsonText || jsonText === "[DONE]") return;

    try {
      const parsed = JSON.parse(jsonText) as Record<string, unknown>;
      const resolvedEvent =
        (typeof parsed.event === "string" && parsed.event) ||
        pendingSseEvent ||
        "";
      handleParsedEvent(resolvedEvent, parsed);
    } catch {
      // Ignore non-JSON keepalive lines
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      processLine(line);
    }
  }

  if (buffer.trim()) {
    processLine(buffer);
  }

  if (!finalEmitted) {
    const fallback = accumulatedTokens || lastAddedAiMessage;
    if (fallback) {
      callbacks.onFinal(fallback);
    } else {
      callbacks.onError("Stream berakhir tanpa jawaban dari Agent.");
    }
  }
}
