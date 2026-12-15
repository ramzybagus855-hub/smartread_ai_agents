export interface LangflowServerConfig {
  baseUrl: string;
  flowId: string;
  apiKey: string;
  nodes: {
    file: string;
    splitText: string;
    ingestAstra: string;
    chatInput: string;
    agent: string;
    toolAstra: string;
    llm: string;
    chatOutput: string;
  };
}

export const SMARTREAD_DEFAULTS = {
  flowName: "SmartRead RAG",
  tagline: "Conversational Cartography Unlocked.",
  personaName: "Asisten Baca Pintar",
  chunkSize: 1000,
  chunkOverlap: 200,
  astraDatabase: "pj_db",
  astraKeyspace: "default_keyspace",
  astraCollection: "agent_002",
  availableCollections: [
    "agent_002",
    "agent_pembaca",
    "agent_pembacaV2",
    "agent_pembacav2",
  ],
  llmModel: "gemini-3.8-flash",
  llmTemperature: 0.1,
  embeddingModel: "models/gemini-embedding-001",
  memoryWindow: 100,
  topK: 4,
  maxIterations: 15,
  langflowVersion: "1.13.1",
} as const;

export const SMARTREAD_VALID_EXTENSIONS = [
  "csv",
  "json",
  "pdf",
  "txt",
  "md",
  "mdx",
  "yaml",
  "yml",
  "xml",
  "html",
  "htm",
  "docx",
  "py",
  "sh",
  "sql",
  "js",
  "ts",
  "tsx",
  "adoc",
  "asciidoc",
  "asc",
  "bmp",
  "dotx",
  "dotm",
  "docm",
  "jpg",
  "jpeg",
  "png",
  "potx",
  "ppsx",
  "pptm",
  "potm",
  "ppsm",
  "pptx",
  "tiff",
  "xls",
  "xlsx",
  "xhtml",
  "webp",
  "zip",
  "tar",
  "tgz",
  "bz2",
  "gz",
] as const;

export const SMARTREAD_NOT_FOUND_MARKER =
  "Maaf, informasi mengenai hal tersebut tidak tersedia di dalam dokumen yang diunggah";

export function getLangflowConfig(): LangflowServerConfig {
  const rawBaseUrl = process.env.LANGFLOW_BASE_URL || "http://127.0.0.1:7860";
  return {
    baseUrl: rawBaseUrl.replace(/\/+$/, ""),
    flowId:
      process.env.LANGFLOW_FLOW_ID || "039eef77-fb6e-4853-9f12-7307eed419ed",
    apiKey: process.env.LANGFLOW_API_KEY || "",
    nodes: {
      file: process.env.LANGFLOW_FILE_NODE_ID || "File-ZRMQe",
      splitText: process.env.LANGFLOW_SPLIT_NODE_ID || "SplitText-I2ANr",
      ingestAstra:
        process.env.LANGFLOW_INGEST_ASTRA_NODE_ID ||
        "ext:datastax:AstraDBVectorStoreComponent@official-qQxnd",
      chatInput: process.env.LANGFLOW_CHAT_INPUT_NODE_ID || "ChatInput-1MAL0",
      agent: process.env.LANGFLOW_AGENT_NODE_ID || "Agent-Ldo4b",
      toolAstra:
        process.env.LANGFLOW_TOOL_ASTRA_NODE_ID ||
        "ext:datastax:AstraDBVectorStoreComponent@official-ygSRx",
      llm:
        process.env.LANGFLOW_LLM_NODE_ID ||
        "ext:google:GoogleGenerativeAIComponent@official-kNv3G",
      chatOutput: process.env.LANGFLOW_CHAT_OUTPUT_NODE_ID || "ChatOutput-34ruu",
    },
  };
}

export function buildLangflowHeaders(
  apiKey: string,
  extra?: Record<string, string>
): Record<string, string> {
  const headers: Record<string, string> = {
    ...(extra || {}),
  };
  if (apiKey.trim()) {
    headers["x-api-key"] = apiKey.trim();
  }
  return headers;
}
