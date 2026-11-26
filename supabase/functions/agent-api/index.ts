import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { classifyQueryFailure } from "../_shared/queryFailure.ts";
import {
  AttachmentError,
  type AttachmentKind,
  parseExpiresIn,
  parseMode,
  resolveAttachmentDownload,
} from "../_shared/attachmentDownload.ts";
import { removeStorageObjectShared } from "../_shared/storageRemove.ts";
import { ALLOWED_MIME as UPLOAD_ALLOWED_MIME } from "../_shared/attachmentDownload.ts";

// Neutralise PostgREST filter syntax in free-text search terms.
function sanitizeSearch(v: string): string {
  return String(v).replace(/[,()*%\\:"']/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);
}

// ── PII Masking (Correcção 4) ──
function maskPII(s: string): string {
  return s
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "***@***")
    .replace(/\+?\d[\d\s-]{7,}\d/g, "+***");
}

// ── Input Validation ──
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID_RE.test(v);
}
function requireString(v: unknown, field: string): string {
  if (typeof v !== "string" || v.trim() === "") {
    throw new HttpError(400, `Field '${field}' is required and must be a non-empty string`, "INVALID_INPUT");
  }
  return v.trim();
}

function optionalNullableString(v: unknown, field: string): string | null {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v !== "string") {
    throw new HttpError(400, `Field '${field}' must be a string or null`, "INVALID_INPUT");
  }
  return v.trim() || null;
}

function requireUUID(v: unknown, field: string): string {
  const s = requireString(v, field);
  if (!UUID_RE.test(s)) {
    throw new HttpError(400, `Field '${field}' must be a valid UUID`, "INVALID_INPUT");
  }
  return s;
}

// ── REAL DB enums (mirror of pg_enum) ──
// Auditados via `SELECT unnest(enum_range(NULL::<enum>))` em 2026.
const ENUMS = {
  assistance_status: ["pending","awaiting_quotation","quotation_rejected","in_progress","completed","cancelled","accepted","scheduled"],
  assistance_priority: ["normal","urgent","critical"],
  pendency_status: ["aberto","aguarda_resposta","resposta_recebida","precisa_decisao","escalado","resolvido","cancelado"],
  quotation_status: ["pending","submitted","approved","rejected","expired"],
  assembly_status: ["draft","processing_audio","awaiting_review","approved","archived","failed"],
  insurance_claim_status: ["aberto","em_analise","aguarda_peritagem","peritagem_realizada","aguarda_pagamento","pago","recusado","arquivado"],
} as const;

const INSURANCE_COVERAGE_TYPES = ["multirisco", "partes_comuns", "acidentes_trabalho", "seguro_fracao", "outro"] as const;
const INSURANCE_COVERAGE_ALIASES: Record<string, typeof INSURANCE_COVERAGE_TYPES[number]> = {
  "seguro condomínio": "multirisco",
  "seguro condominio": "multirisco",
  "partes comuns": "partes_comuns",
  "acidentes de trabalho": "acidentes_trabalho",
  "seguro fração": "seguro_fracao",
  "seguro fracao": "seguro_fracao",
  "fração": "seguro_fracao",
  "fracao": "seguro_fracao",
  "frações": "seguro_fracao",
  "fracoes": "seguro_fracao",
};

function normalizeInsuranceCoverageType(value: unknown, required = false): string | undefined {
  if (value === undefined || value === null || value === "") {
    if (required) {
      throw new HttpError(400, "Field 'coverage_type' is required", "MISSING_FIELD", {
        field: "coverage_type",
        allowed_values: INSURANCE_COVERAGE_TYPES,
      });
    }
    return undefined;
  }
  const normalized = String(value).trim().toLowerCase();
  const resolved = INSURANCE_COVERAGE_ALIASES[normalized] ?? normalized;
  if (!(INSURANCE_COVERAGE_TYPES as readonly string[]).includes(resolved)) {
    throw new HttpError(400, `Invalid value for 'coverage_type': '${value}'`, "INVALID_ENUM", {
      field: "coverage_type",
      allowed_values: INSURANCE_COVERAGE_TYPES,
      given: value,
    });
  }
  return resolved;
}

// Virtual aliases (logical groupings → real enum values).
const STATUS_ALIASES: Record<string, Record<string, string[]>> = {
  assistance_status: {
    open: ["pending","awaiting_quotation","accepted","scheduled","in_progress"],
    closed: ["completed","cancelled","quotation_rejected"],
  },
  pendency_status: {
    open: ["aberto","aguarda_resposta","resposta_recebida","precisa_decisao","escalado"],
    closed: ["resolvido","cancelado"],
  },
  insurance_claim_status: {
    open: ["aberto","em_analise","aguarda_peritagem","peritagem_realizada","aguarda_pagamento"],
    closed: ["pago","recusado","arquivado"],
  },
  quotation_status: {
    open: ["pending","submitted"],
    closed: ["approved","rejected","expired"],
  },
  assembly_status: {
    open: ["draft","processing_audio","awaiting_review"],
    closed: ["approved","archived","failed"],
  },
};

/** Resolve a status query param into a list of real enum values.
 *  Returns null when no filter should be applied. Throws 400 on invalid input. */
function resolveStatusFilter(enumName: keyof typeof ENUMS, raw: string | null | undefined): string[] | null {
  if (!raw) return null;
  const v = String(raw).trim().toLowerCase();
  if (!v) return null;
  const valid = ENUMS[enumName] as readonly string[];
  const aliases = STATUS_ALIASES[enumName] ?? {};
  if (aliases[v]) return aliases[v];
  if (valid.includes(v)) return [v];
  throw new HttpError(
    400,
    `Invalid status: ${raw}`,
    "INVALID_STATUS",
    { valid_values: [...valid, ...Object.keys(aliases)] },
  );
}

/** Validate that a value is one of the real DB enum values. Throws 400 INVALID_ENUM otherwise. */
function requireEnum(value: unknown, enumName: keyof typeof ENUMS, field: string): string {
  if (value === undefined || value === null) {
    throw new HttpError(400, `Field '${field}' is required`, "MISSING_FIELD", { field, allowed_values: ENUMS[enumName] });
  }
  const v = String(value);
  const valid = ENUMS[enumName] as readonly string[];
  if (!valid.includes(v)) {
    throw new HttpError(400, `Invalid value for '${field}': '${v}'`, "INVALID_ENUM", { field, allowed_values: valid, given: v });
  }
  return v;
}

/** Optional variant — validates only when value is provided. */
function validateEnumIfPresent(value: unknown, enumName: keyof typeof ENUMS, field: string): void {
  if (value === undefined || value === null || value === "") return;
  const valid = ENUMS[enumName] as readonly string[];
  if (!valid.includes(String(value))) {
    throw new HttpError(400, `Invalid value for '${field}': '${value}'`, "INVALID_ENUM", { field, allowed_values: valid, given: value });
  }
}



class HttpError extends Error {
  public extra?: Record<string, unknown>;
  constructor(public status: number, message: string, public code: string, extra?: Record<string, unknown>) {
    super(message);
    this.extra = extra;
  }
}

/** Map a Postgres / PostgREST error into a structured 400/409 instead of a raw 500. */
function pgErrorToHttp(err: unknown, fallbackMsg: string): never {
  const e = err as { code?: string; message?: string; details?: string; hint?: string; column?: string };
  const code = e?.code || "";
  const msg = e?.message || fallbackMsg;
  if (code === "22P02") {
    throw new HttpError(400, `Invalid value for column (${msg})`, "INVALID_INPUT", { pg_code: code, details: e.details });
  }
  if (code === "23502") {
    // not_null_violation — try to extract column
    const colMatch = /column "([^"]+)"/.exec(msg);
    const col = e.column || (colMatch ? colMatch[1] : undefined);
    throw new HttpError(400, `Missing required field${col ? `: ${col}` : ""}`, "MISSING_FIELD", { column: col, pg_code: code });
  }
  if (code === "23503") {
    throw new HttpError(400, `Foreign key not found (${msg})`, "FK_NOT_FOUND", { pg_code: code, details: e.details });
  }
  if (code === "23505") {
    throw new HttpError(409, `Duplicate value (${msg})`, "DUPLICATE", { pg_code: code, details: e.details });
  }
  if (code === "23514") {
    throw new HttpError(400, `Check constraint failed (${msg})`, "CHECK_FAILED", { pg_code: code, details: e.details });
  }
  // Enum out-of-range from PostgREST often surfaces with message "invalid input value for enum"
  if (/invalid input value for enum/i.test(msg)) {
    throw new HttpError(400, msg, "INVALID_ENUM", { pg_code: code, details: e.details });
  }
  console.error("Unmapped PG error:", maskPII(JSON.stringify({ code, msg, details: e.details })));
  throw new HttpError(500, fallbackMsg, "INTERNAL_ERROR", { pg_code: code, details: e.details });
}

// ── SHA-256 hashing (Blocker 2) ──
async function hashApiKey(token: string): Promise<string> {
  const data = new TextEncoder().encode(token);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// ── Response helpers ──
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-api-key, idempotency-key",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function errorResponse(status: number, error: string, code: string, extra?: Record<string, unknown>): Response {
  return json({ error, code, ...(extra ?? {}) }, status);
}

// ── Supabase client (service role — bypasses RLS) ──
function getSupabase() {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );
}

// ── Auth (Correcção 2 — dual headers) ──
function extractToken(req: Request): string | null {
  // Prefer x-api-key so the Supabase platform "Authorization: Bearer <anon>"
  // header (used for function-to-function routing) does not shadow the real API key.
  return (
    req.headers.get("x-api-key") ??
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
    null
  );
}

function validateToken(token: string | null): void {
  const expected = Deno.env.get("EXTERNAL_API_KEY");
  if (!token || !expected || token !== expected) {
    throw new HttpError(401, "Unauthorized", "UNAUTHORIZED");
  }
}

// ── Rate Limiting (Blocker 2 — Postgres-backed, SHA-256) ──
async function checkRateLimit(supabase: ReturnType<typeof getSupabase>, token: string): Promise<void> {
  const keyHash = await hashApiKey(token);
  const windowStart = new Date(Date.now() - 60_000).toISOString();

  // Insert current request
  await supabase.from("agent_api_rate_limit").insert({ api_key_hash: keyHash });

  // Count requests in window
  const { count } = await supabase
    .from("agent_api_rate_limit")
    .select("*", { count: "exact", head: true })
    .eq("api_key_hash", keyHash)
    .gte("request_at", windowStart);

  if (count !== null && count > 100) {
    throw new HttpError(429, "Rate limit exceeded. Max 100 requests per minute.", "RATE_LIMITED");
  }
}

// ── Route matching ──
function matchRoute(method: string, pathname: string): { handler: string; params: Record<string, string> } | null {
  const routes: Array<{ method: string; pattern: RegExp; handler: string; paramNames: string[] }> = [
    { method: "GET", pattern: /^\/v1\/health$/, handler: "health", paramNames: [] },
    { method: "POST", pattern: /^\/v1\/lookup-building-by-email$/, handler: "lookupBuilding", paramNames: [] },
    { method: "GET", pattern: /^\/v1\/buildings\/([^/]+)\/assistances$/, handler: "listAssistances", paramNames: ["buildingId"] },
    { method: "GET", pattern: /^\/v1\/assistances\/([^/]+)$/, handler: "getAssistance", paramNames: ["assistanceId"] },
    { method: "GET", pattern: /^\/v1\/intervention-types$/, handler: "listInterventionTypes", paramNames: [] },
    { method: "POST", pattern: /^\/v1\/assistances$/, handler: "createAssistance", paramNames: [] },
    { method: "POST", pattern: /^\/v1\/assistances\/([^/]+)\/communications$/, handler: "addCommunication", paramNames: ["assistanceId"] },
    { method: "POST", pattern: /^\/v1\/assistances\/([^/]+)\/email-log$/, handler: "saveEmailDraft", paramNames: ["assistanceId"] },
    { method: "PATCH", pattern: /^\/v1\/email-log\/([^/]+)\/status$/, handler: "updateEmailLogStatus", paramNames: ["emailLogId"] },
    { method: "POST", pattern: /^\/v1\/import-contacts$/, handler: "importContacts", paramNames: [] },
    { method: "GET", pattern: /^\/v1\/knowledge$/, handler: "searchKnowledge", paramNames: [] },
    { method: "GET", pattern: /^\/v1\/knowledge\/([^/]+)$/, handler: "getKnowledgeArticle", paramNames: ["articleId"] },
    { method: "POST", pattern: /^\/v1\/knowledge$/, handler: "createKnowledgeArticle", paramNames: [] },
    { method: "PATCH", pattern: /^\/v1\/knowledge\/([^/]+)$/, handler: "updateKnowledgeArticle", paramNames: ["articleId"] },
    { method: "DELETE", pattern: /^\/v1\/knowledge\/([^/]+)$/, handler: "deleteKnowledgeArticle", paramNames: ["articleId"] },
    // Buildings CRUD
    { method: "GET", pattern: /^\/v1\/buildings$/, handler: "listBuildings", paramNames: [] },
    { method: "GET", pattern: /^\/v1\/buildings\/([^/]+)$/, handler: "getBuilding", paramNames: ["buildingId"] },
    { method: "POST", pattern: /^\/v1\/buildings$/, handler: "createBuilding", paramNames: [] },
    { method: "PATCH", pattern: /^\/v1\/buildings\/([^/]+)$/, handler: "updateBuilding", paramNames: ["buildingId"] },
    { method: "GET", pattern: /^\/v1\/buildings\/([^/]+)\/contacts$/, handler: "listBuildingContacts", paramNames: ["buildingId"] },
    // Assistances extra
    { method: "PATCH", pattern: /^\/v1\/assistances\/([^/]+)$/, handler: "updateAssistance", paramNames: ["assistanceId"] },
    { method: "GET", pattern: /^\/v1\/assistances\/([^/]+)\/communications$/, handler: "listAssistanceCommunications", paramNames: ["assistanceId"] },
    { method: "GET", pattern: /^\/v1\/assistances\/([^/]+)\/photos$/, handler: "listAssistancePhotos", paramNames: ["assistanceId"] },
    { method: "GET", pattern: /^\/v1\/assistances\/([^/]+)\/progress$/, handler: "listAssistanceProgress", paramNames: ["assistanceId"] },
    // Suppliers
    { method: "GET", pattern: /^\/v1\/suppliers$/, handler: "listSuppliers", paramNames: [] },
    { method: "GET", pattern: /^\/v1\/suppliers\/([^/]+)$/, handler: "getSupplier", paramNames: ["supplierId"] },
    { method: "POST", pattern: /^\/v1\/suppliers$/, handler: "createSupplier", paramNames: [] },
    { method: "PATCH", pattern: /^\/v1\/suppliers\/([^/]+)$/, handler: "updateSupplier", paramNames: ["supplierId"] },
    // Assembly items (Actas)
    { method: "GET", pattern: /^\/v1\/assembly-items$/, handler: "listAssemblyItems", paramNames: [] },
    { method: "GET", pattern: /^\/v1\/assembly-items\/([^/]+)$/, handler: "getAssemblyItem", paramNames: ["itemId"] },
    { method: "POST", pattern: /^\/v1\/assembly-items$/, handler: "createAssemblyItem", paramNames: [] },
    { method: "PATCH", pattern: /^\/v1\/assembly-items\/([^/]+)$/, handler: "updateAssemblyItem", paramNames: ["itemId"] },
    { method: "DELETE", pattern: /^\/v1\/assembly-items\/([^/]+)$/, handler: "deleteAssemblyItem", paramNames: ["itemId"] },
    // Quotations
    { method: "GET", pattern: /^\/v1\/quotations$/, handler: "listQuotations", paramNames: [] },
    { method: "GET", pattern: /^\/v1\/quotations\/([^/]+)$/, handler: "getQuotation", paramNames: ["quotationId"] },
    // Follow-ups & Notifications
    { method: "GET", pattern: /^\/v1\/follow-ups$/, handler: "listFollowUps", paramNames: [] },
    { method: "GET", pattern: /^\/v1\/notifications$/, handler: "listNotifications", paramNames: [] },
    // Intervention types CRUD
    { method: "POST", pattern: /^\/v1\/intervention-types$/, handler: "createInterventionType", paramNames: [] },
    { method: "PATCH", pattern: /^\/v1\/intervention-types\/([^/]+)$/, handler: "updateInterventionType", paramNames: ["typeId"] },
    // Photos
    { method: "POST", pattern: /^\/v1\/assistances\/([^/]+)\/photos$/, handler: "uploadAssistancePhoto", paramNames: ["assistanceId"] },
    { method: "DELETE", pattern: /^\/v1\/photos\/([^/]+)$/, handler: "deleteAssistancePhoto", paramNames: ["photoId"] },
    // Quotations write
    { method: "POST", pattern: /^\/v1\/quotations$/, handler: "createQuotation", paramNames: [] },
    { method: "PATCH", pattern: /^\/v1\/quotations\/([^/]+)$/, handler: "updateQuotation", paramNames: ["quotationId"] },
    { method: "DELETE", pattern: /^\/v1\/quotations\/([^/]+)$/, handler: "deleteQuotation", paramNames: ["quotationId"] },
    // Supplier responses
    { method: "POST", pattern: /^\/v1\/assistances\/([^/]+)\/supplier-response$/, handler: "submitSupplierResponse", paramNames: ["assistanceId"] },
    { method: "GET", pattern: /^\/v1\/assistances\/([^/]+)\/supplier-responses$/, handler: "listSupplierResponses", paramNames: ["assistanceId"] },
    // Notifications & Follow-ups write
    { method: "PATCH", pattern: /^\/v1\/notifications\/([^/]+)$/, handler: "updateNotification", paramNames: ["notificationId"] },
    { method: "POST", pattern: /^\/v1\/follow-ups$/, handler: "createFollowUp", paramNames: [] },
    // Activity log
    { method: "GET", pattern: /^\/v1\/activity-log$/, handler: "listActivityLog", paramNames: [] },
    // Building administrators
    { method: "GET", pattern: /^\/v1\/buildings\/([^/]+)\/administrators$/, handler: "listBuildingAdministrators", paramNames: ["buildingId"] },
    { method: "POST", pattern: /^\/v1\/buildings\/([^/]+)\/administrators$/, handler: "createBuildingAdministrator", paramNames: ["buildingId"] },
    { method: "PATCH", pattern: /^\/v1\/building-administrators\/([^/]+)$/, handler: "updateBuildingAdministrator", paramNames: ["adminId"] },
    { method: "DELETE", pattern: /^\/v1\/building-administrators\/([^/]+)$/, handler: "deleteBuildingAdministrator", paramNames: ["adminId"] },
    // Key handovers
    { method: "GET", pattern: /^\/v1\/key-handovers$/, handler: "listKeyHandovers", paramNames: [] },
    { method: "POST", pattern: /^\/v1\/key-handovers$/, handler: "createKeyHandover", paramNames: [] },
    { method: "PATCH", pattern: /^\/v1\/key-handovers\/([^/]+)$/, handler: "updateKeyHandover", paramNames: ["handoverId"] },
    // Building documents
    { method: "GET", pattern: /^\/v1\/buildings\/([^/]+)\/documents$/, handler: "listBuildingDocuments", paramNames: ["buildingId"] },
    { method: "POST", pattern: /^\/v1\/buildings\/([^/]+)\/documents$/, handler: "uploadBuildingDocument", paramNames: ["buildingId"] },
    { method: "DELETE", pattern: /^\/v1\/building-documents\/([^/]+)$/, handler: "deleteBuildingDocument", paramNames: ["docId"] },
    // Insurance claims
    { method: "GET", pattern: /^\/v1\/insurance-claims$/, handler: "listInsuranceClaims", paramNames: [] },
    { method: "GET", pattern: /^\/v1\/insurance-claims\/([^/]+)$/, handler: "getInsuranceClaim", paramNames: ["claimId"] },
    { method: "POST", pattern: /^\/v1\/insurance-claims$/, handler: "createInsuranceClaim", paramNames: [] },
    { method: "PATCH", pattern: /^\/v1\/insurance-claims\/([^/]+)$/, handler: "updateInsuranceClaim", paramNames: ["claimId"] },
    { method: "POST", pattern: /^\/v1\/insurance-claims\/([^/]+)\/notes$/, handler: "addClaimNote", paramNames: ["claimId"] },
    // ── Email Pendencies ──
    { method: "GET", pattern: /^\/v1\/email-pendencies$/, handler: "listEmailPendencies", paramNames: [] },
    { method: "GET", pattern: /^\/v1\/email-pendencies\/([^/]+)$/, handler: "getEmailPendency", paramNames: ["pendencyId"] },
    { method: "POST", pattern: /^\/v1\/email-pendencies$/, handler: "createEmailPendency", paramNames: [] },
    { method: "PATCH", pattern: /^\/v1\/email-pendencies\/([^/]+)$/, handler: "updateEmailPendency", paramNames: ["pendencyId"] },
    { method: "DELETE", pattern: /^\/v1\/email-pendencies\/([^/]+)$/, handler: "deleteEmailPendency", paramNames: ["pendencyId"] },
    { method: "GET", pattern: /^\/v1\/email-pendencies\/([^/]+)\/notes$/, handler: "listEmailPendencyNotes", paramNames: ["pendencyId"] },
    { method: "POST", pattern: /^\/v1\/email-pendencies\/([^/]+)\/notes$/, handler: "addEmailPendencyNote", paramNames: ["pendencyId"] },
    { method: "GET", pattern: /^\/v1\/email-pendencies\/([^/]+)\/attachments$/, handler: "listEmailPendencyAttachments", paramNames: ["pendencyId"] },
    { method: "DELETE", pattern: /^\/v1\/email-pendency-attachments\/([^/]+)$/, handler: "deleteEmailPendencyAttachment", paramNames: ["attachmentId"] },
    { method: "GET", pattern: /^\/v1\/email-pendencies\/([^/]+)\/reminders$/, handler: "listPendencyReminders", paramNames: ["pendencyId"] },
    { method: "POST", pattern: /^\/v1\/email-pendencies\/([^/]+)\/reminders$/, handler: "createPendencyReminder", paramNames: ["pendencyId"] },
    { method: "PATCH", pattern: /^\/v1\/pendency-reminders\/([^/]+)$/, handler: "updatePendencyReminder", paramNames: ["reminderId"] },
    { method: "DELETE", pattern: /^\/v1\/pendency-reminders\/([^/]+)$/, handler: "deletePendencyReminder", paramNames: ["reminderId"] },
    // ── Assistance internal notes (append) ──
    { method: "POST", pattern: /^\/v1\/assistances\/([^/]+)\/internal-notes$/, handler: "addAssistanceInternalNote", paramNames: ["assistanceId"] },
    // ── Assemblies (módulo cheio) ──
    { method: "GET", pattern: /^\/v1\/assemblies$/, handler: "listAssemblies", paramNames: [] },
    { method: "GET", pattern: /^\/v1\/assemblies\/([^/]+)$/, handler: "getAssembly", paramNames: ["assemblyId"] },
    { method: "POST", pattern: /^\/v1\/assemblies$/, handler: "createAssembly", paramNames: [] },
    { method: "PATCH", pattern: /^\/v1\/assemblies\/([^/]+)$/, handler: "updateAssembly", paramNames: ["assemblyId"] },
    { method: "DELETE", pattern: /^\/v1\/assemblies\/([^/]+)$/, handler: "deleteAssembly", paramNames: ["assemblyId"] },
    { method: "GET", pattern: /^\/v1\/assemblies\/([^/]+)\/agenda-items$/, handler: "listAssemblyAgendaItems", paramNames: ["assemblyId"] },
    { method: "POST", pattern: /^\/v1\/assemblies\/([^/]+)\/agenda-items$/, handler: "createAssemblyAgendaItem", paramNames: ["assemblyId"] },
    { method: "PATCH", pattern: /^\/v1\/agenda-items\/([^/]+)$/, handler: "updateAssemblyAgendaItem", paramNames: ["itemId"] },
    { method: "DELETE", pattern: /^\/v1\/agenda-items\/([^/]+)$/, handler: "deleteAssemblyAgendaItem", paramNames: ["itemId"] },
    { method: "GET", pattern: /^\/v1\/assemblies\/([^/]+)\/resolutions$/, handler: "listAssemblyResolutions", paramNames: ["assemblyId"] },
    { method: "POST", pattern: /^\/v1\/assemblies\/([^/]+)\/resolutions$/, handler: "createAssemblyResolution", paramNames: ["assemblyId"] },
    { method: "PATCH", pattern: /^\/v1\/resolutions\/([^/]+)$/, handler: "updateAssemblyResolution", paramNames: ["resolutionId"] },
    { method: "DELETE", pattern: /^\/v1\/resolutions\/([^/]+)$/, handler: "deleteAssemblyResolution", paramNames: ["resolutionId"] },
    { method: "GET", pattern: /^\/v1\/assemblies\/([^/]+)\/action-items$/, handler: "listAssemblyActionItems", paramNames: ["assemblyId"] },
    { method: "POST", pattern: /^\/v1\/assemblies\/([^/]+)\/action-items$/, handler: "createAssemblyActionItem", paramNames: ["assemblyId"] },
    { method: "PATCH", pattern: /^\/v1\/action-items\/([^/]+)$/, handler: "updateAssemblyActionItem", paramNames: ["actionItemId"] },
    { method: "DELETE", pattern: /^\/v1\/action-items\/([^/]+)$/, handler: "deleteAssemblyActionItem", paramNames: ["actionItemId"] },
    { method: "GET", pattern: /^\/v1\/assemblies\/([^/]+)\/attendees$/, handler: "listAssemblyAttendees", paramNames: ["assemblyId"] },
    { method: "POST", pattern: /^\/v1\/assemblies\/([^/]+)\/attendees$/, handler: "addAssemblyAttendee", paramNames: ["assemblyId"] },
    { method: "DELETE", pattern: /^\/v1\/attendees\/([^/]+)$/, handler: "deleteAssemblyAttendee", paramNames: ["attendeeId"] },
    { method: "GET", pattern: /^\/v1\/assemblies\/([^/]+)\/dispatches$/, handler: "listAssemblyDispatches", paramNames: ["assemblyId"] },
    { method: "GET", pattern: /^\/v1\/assemblies\/([^/]+)\/minutes-versions$/, handler: "listAssemblyMinutesVersions", paramNames: ["assemblyId"] },
    // ── Building fractions ──
    { method: "GET", pattern: /^\/v1\/buildings\/([^/]+)\/fractions$/, handler: "listBuildingFractions", paramNames: ["buildingId"] },
    { method: "POST", pattern: /^\/v1\/buildings\/([^/]+)\/fractions$/, handler: "createBuildingFraction", paramNames: ["buildingId"] },
    { method: "PATCH", pattern: /^\/v1\/fractions\/([^/]+)$/, handler: "updateBuildingFraction", paramNames: ["fractionId"] },
    { method: "DELETE", pattern: /^\/v1\/fractions\/([^/]+)$/, handler: "deleteBuildingFraction", paramNames: ["fractionId"] },
    // ── Building inspections ──
    { method: "GET", pattern: /^\/v1\/buildings\/([^/]+)\/inspections$/, handler: "listBuildingInspections", paramNames: ["buildingId"] },
    { method: "POST", pattern: /^\/v1\/buildings\/([^/]+)\/inspections$/, handler: "createBuildingInspection", paramNames: ["buildingId"] },
    { method: "PATCH", pattern: /^\/v1\/inspections\/([^/]+)$/, handler: "updateBuildingInspection", paramNames: ["inspectionId"] },
    { method: "DELETE", pattern: /^\/v1\/inspections\/([^/]+)$/, handler: "deleteBuildingInspection", paramNames: ["inspectionId"] },
    // ── Building insurances ──
    { method: "GET", pattern: /^\/v1\/buildings\/([^/]+)\/insurances$/, handler: "listBuildingInsurances", paramNames: ["buildingId"] },
    { method: "POST", pattern: /^\/v1\/buildings\/([^/]+)\/insurances$/, handler: "createBuildingInsurance", paramNames: ["buildingId"] },
    { method: "PATCH", pattern: /^\/v1\/insurances\/([^/]+)$/, handler: "updateBuildingInsurance", paramNames: ["insuranceId"] },
    { method: "DELETE", pattern: /^\/v1\/insurances\/([^/]+)$/, handler: "deleteBuildingInsurance", paramNames: ["insuranceId"] },
    // ── Inspection categories ──
    { method: "GET", pattern: /^\/v1\/inspection-categories$/, handler: "listInspectionCategories", paramNames: [] },
    { method: "POST", pattern: /^\/v1\/inspection-categories$/, handler: "createInspectionCategory", paramNames: [] },
    { method: "PATCH", pattern: /^\/v1\/inspection-categories\/([^/]+)$/, handler: "updateInspectionCategory", paramNames: ["categoryId"] },
    { method: "DELETE", pattern: /^\/v1\/inspection-categories\/([^/]+)$/, handler: "deleteInspectionCategory", paramNames: ["categoryId"] },
    // ── Insurance claim attachments ──
    { method: "GET", pattern: /^\/v1\/insurance-claims\/([^/]+)\/attachments$/, handler: "listInsuranceClaimAttachments", paramNames: ["claimId"] },
    { method: "DELETE", pattern: /^\/v1\/insurance-claim-attachments\/([^/]+)$/, handler: "deleteInsuranceClaimAttachment", paramNames: ["attachmentId"] },
    // ── Secure attachment downloads (read-only) ──
    { method: "GET", pattern: /^\/v1\/email-pendency-attachments\/([^/]+)\/download$/, handler: "downloadEmailPendencyAttachment", paramNames: ["attachmentId"] },
    { method: "GET", pattern: /^\/v1\/insurance-claim-attachments\/([^/]+)\/download$/, handler: "downloadInsuranceClaimAttachment", paramNames: ["attachmentId"] },
    { method: "GET", pattern: /^\/v1\/building-documents\/([^/]+)\/download$/, handler: "downloadBuildingDocument", paramNames: ["attachmentId"] },
    { method: "GET", pattern: /^\/v1\/assistance-photos\/([^/]+)\/download$/, handler: "downloadAssistancePhoto", paramNames: ["attachmentId"] },
    // ── Insurance fraction status ──
    { method: "GET", pattern: /^\/v1\/insurance-fraction-status$/, handler: "listInsuranceFractionStatus", paramNames: [] },
    { method: "PATCH", pattern: /^\/v1\/insurance-fraction-status\/([^/]+)$/, handler: "updateInsuranceFractionStatus", paramNames: ["statusId"] },
    // ── Condominium contacts (CRUD) ──
    { method: "POST", pattern: /^\/v1\/buildings\/([^/]+)\/contacts$/, handler: "createBuildingContact", paramNames: ["buildingId"] },
    { method: "PATCH", pattern: /^\/v1\/contacts\/([^/]+)$/, handler: "updateBuildingContact", paramNames: ["contactId"] },
    { method: "DELETE", pattern: /^\/v1\/contacts\/([^/]+)$/, handler: "deleteBuildingContact", paramNames: ["contactId"] },
    // ── Deletes em falta (soft/hard) ──
    { method: "DELETE", pattern: /^\/v1\/buildings\/([^/]+)$/, handler: "deleteBuilding", paramNames: ["buildingId"] },
    { method: "DELETE", pattern: /^\/v1\/assistances\/([^/]+)$/, handler: "deleteAssistance", paramNames: ["assistanceId"] },
    { method: "DELETE", pattern: /^\/v1\/insurance-claims\/([^/]+)$/, handler: "deleteInsuranceClaim", paramNames: ["claimId"] },
    { method: "DELETE", pattern: /^\/v1\/suppliers\/([^/]+)$/, handler: "deleteSupplier", paramNames: ["supplierId"] },
    { method: "DELETE", pattern: /^\/v1\/follow-ups\/([^/]+)$/, handler: "deleteFollowUp", paramNames: ["followUpId"] },
    // ── Observabilidade (read-only) ──
    { method: "GET", pattern: /^\/v1\/mcp-health$/, handler: "listMcpHealthChecks", paramNames: [] },
    { method: "GET", pattern: /^\/v1\/email-unsubscribes$/, handler: "listEmailUnsubscribes", paramNames: [] },
    { method: "GET", pattern: /^\/v1\/app-settings$/, handler: "listAppSettings", paramNames: [] },
  ];

  for (const route of routes) {
    if (route.method !== method) continue;
    const match = pathname.match(route.pattern);
    if (match) {
      const params: Record<string, string> = {};
      route.paramNames.forEach((name, i) => { params[name] = match[i + 1]; });
      return { handler: route.handler, params };
    }
  }
  return null;
}

// ── Handlers ──

async function handleHealth(): Promise<Response> {
  return json({ status: "ok", version: "1.0.0", timestamp: new Date().toISOString() });
}

async function handleLookupBuilding(req: Request, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const body = await req.json();
  const emailRaw = requireString(body.email, "email");
  const email = emailRaw.trim().toLowerCase();
  const domain = email.includes("@") ? email.split("@")[1] : "";

  const [adminRes, contactRes] = await Promise.all([
    supabase
      .from("building_administrators")
      .select("building_id, name, email, role, buildings!inner(id, code, name, address)")
      .ilike("email", email),
    supabase
      .from("condominium_contacts")
      .select("building_id, first_name, last_name, fraction, role, email, buildings!inner(id, code, name, address)")
      .ilike("email", email),
  ]);

  if (adminRes.error) console.error("Lookup admin error:", maskPII(JSON.stringify(adminRes.error)));
  if (contactRes.error) console.error("Lookup contact error:", maskPII(JSON.stringify(contactRes.error)));

  type Match = {
    building_id: string;
    building_code: string;
    name: string;
    address: string | null;
    match_type: "administrator" | "contact" | "domain";
    role: string | null;
    contact: Record<string, unknown>;
  };
  const matches: Match[] = [];

  for (const a of (adminRes.data ?? []) as any[]) {
    if (!a?.buildings) continue;
    matches.push({
      building_id: a.buildings.id,
      building_code: a.buildings.code,
      name: a.buildings.name,
      address: a.buildings.address ?? null,
      match_type: "administrator",
      role: a.role ?? null,
      contact: { name: a.name, email: a.email, role: a.role },
    });
  }
  for (const c of (contactRes.data ?? []) as any[]) {
    if (!c?.buildings) continue;
    matches.push({
      building_id: c.buildings.id,
      building_code: c.buildings.code,
      name: c.buildings.name,
      address: c.buildings.address ?? null,
      match_type: "contact",
      role: c.role ?? null,
      contact: { first_name: c.first_name, last_name: c.last_name, fraction: c.fraction, role: c.role, email: c.email },
    });
  }

  if (matches.length === 0 && domain) {
    const pattern = `%@${domain}`;
    const [adminDom, contactDom] = await Promise.all([
      supabase.from("building_administrators")
        .select("building_id, name, email, role, buildings!inner(id, code, name, address)")
        .ilike("email", pattern).limit(20),
      supabase.from("condominium_contacts")
        .select("building_id, first_name, last_name, fraction, role, email, buildings!inner(id, code, name, address)")
        .ilike("email", pattern).limit(20),
    ]);
    for (const a of (adminDom.data ?? []) as any[]) {
      if (!a?.buildings) continue;
      matches.push({
        building_id: a.buildings.id, building_code: a.buildings.code, name: a.buildings.name,
        address: a.buildings.address ?? null, match_type: "domain", role: a.role ?? null,
        contact: { name: a.name, email: a.email, role: a.role, source: "administrator" },
      });
    }
    for (const c of (contactDom.data ?? []) as any[]) {
      if (!c?.buildings) continue;
      matches.push({
        building_id: c.buildings.id, building_code: c.buildings.code, name: c.buildings.name,
        address: c.buildings.address ?? null, match_type: "domain", role: c.role ?? null,
        contact: { first_name: c.first_name, last_name: c.last_name, email: c.email, source: "contact" },
      });
    }
  }

  if (matches.length === 0) {
    return errorResponse(404, "No building found for this email", "NOT_FOUND");
  }

  const seen = new Set<string>();
  const order = { administrator: 0, contact: 1, domain: 2 } as const;
  const unique = matches
    .sort((a, b) => order[a.match_type] - order[b.match_type])
    .filter((m) => {
      const k = `${m.building_id}:${m.match_type}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });

  const primary = unique[0];
  return json({
    found: true,
    email,
    building_id: primary.building_id,
    building_code: primary.building_code,
    name: primary.name,
    address: primary.address,
    match_type: primary.match_type,
    contact: primary.contact,
    matches: unique,
  });
}

async function handleListAssistances(
  url: URL,
  params: Record<string, string>,
  supabase: ReturnType<typeof getSupabase>
): Promise<Response> {
  const buildingId = requireUUID(params.buildingId, "buildingId");
  const statusParam = url.searchParams.get("status");
  const statusValues = resolveStatusFilter("assistance_status", statusParam); // null = no filter
  const limit = Math.min(parseInt(url.searchParams.get("limit") || "20"), 100);
  const offset = Math.max(parseInt(url.searchParams.get("offset") || "0"), 0);

  let query = supabase
    .from("assistances")
    .select("id, assistance_number, title, status, priority, created_at, updated_at, intervention_type_id, assigned_supplier_id, intervention_types(id, name), suppliers(id, name)", { count: "exact" })
    .eq("building_id", buildingId)
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (statusValues) {
    query = statusValues.length === 1 ? query.eq("status", statusValues[0]) : query.in("status", statusValues);
  }

  const { data, error, count } = await query;

  if (error) pgErrorToHttp(error, "Failed to list assistances");

  return json({
    building_id: buildingId,
    total: count ?? data?.length ?? 0,
    limit,
    offset,
    assistances: (data || []).map((a: any) => ({
      id: a.id,
      assistance_number: a.assistance_number,
      title: a.title,
      status: a.status,
      priority: a.priority,
      intervention_type: a.intervention_types ? { id: a.intervention_types.id, name: a.intervention_types.name } : null,
      assigned_supplier: a.suppliers ? { id: a.suppliers.id, name: a.suppliers.name } : null,
      created_at: a.created_at,
      last_update_at: a.updated_at,
    })),
  });
}

async function handleGetAssistance(
  params: Record<string, string>,
  supabase: ReturnType<typeof getSupabase>
): Promise<Response> {
  const id = requireUUID(params.assistanceId, "assistanceId");

  // Correcção 3 — Parallel queries
  const [assistanceRes, commsRes, progressRes, emailsRes] = await Promise.all([
    supabase
      .from("assistances")
      .select("*, buildings(id, code, name, address), suppliers(id, name, email), intervention_types(id, name)")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("communications_log")
      .select("id, message, sender_type, sender_id, message_type, created_at")
      .eq("assistance_id", id)
      .order("created_at", { ascending: true }),
    supabase
      .from("assistance_progress")
      .select("id, progress_type, title, description, created_at")
      .eq("assistance_id", id)
      .order("created_at", { ascending: true }),
    supabase
      .from("email_logs")
      .select("id, subject, recipient_email, ai_draft_status, status, created_at")
      .eq("assistance_id", id)
      .order("created_at", { ascending: true }),
  ]);

  if (assistanceRes.error || !assistanceRes.data) {
    if (!assistanceRes.data) return errorResponse(404, "Assistance not found", "NOT_FOUND");
    console.error("Get assistance error:", maskPII(JSON.stringify(assistanceRes.error)));
    throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  }

  const a = assistanceRes.data;
  return json({
    id: a.id,
    assistance_number: a.assistance_number,
    building: a.buildings,
    title: a.title,
    description: a.description,
    status: a.status,
    priority: a.priority,
    intervention_type: a.intervention_types,
    supplier: a.suppliers,
    source: a.source,
    admin_notes: a.admin_notes,
    supplier_notes: a.supplier_notes,
    created_at: a.created_at,
    updated_at: a.updated_at,
    communications_log: commsRes.data || [],
    progress: progressRes.data || [],
    email_logs: emailsRes.data || [],
  });
}

async function handleListInterventionTypes(supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const { data, error } = await supabase
    .from("intervention_types")
    .select("id, name, category, urgency_level")
    .order("name");

  if (error) {
    console.error("List intervention types error:", maskPII(JSON.stringify(error)));
    throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  }

  return json({ intervention_types: data || [] });
}

async function handleCreateAssistance(
  req: Request,
  supabase: ReturnType<typeof getSupabase>
): Promise<Response> {
  const body = await req.json();
  const buildingId = requireUUID(body.building_id, "building_id");
  const title = requireString(body.title, "title").substring(0, 140);
  const description = requireString(body.description, "description");
  const interventionTypeId = requireUUID(body.intervention_type_id, "intervention_type_id");
  const priority = body.priority || "normal";
  const source = body.source || "email_agent";
  const triggeredBy = body.triggered_by_contact_email || null;

  if (!["normal", "urgent", "critical"].includes(priority)) {
    throw new HttpError(400, "priority must be 'normal', 'urgent', or 'critical'", "INVALID_INPUT");
  }

  // Blocker 3 — Idempotency
  const idempotencyKey = req.headers.get("idempotency-key");
  if (idempotencyKey) {
    const { data: existing } = await supabase
      .from("assistances")
      .select("id, assistance_number")
      .eq("idempotency_key", idempotencyKey)
      .gt("idempotency_key_expires_at", new Date().toISOString())
      .maybeSingle();

    if (existing) {
      return json({ id: existing.id, assistance_number: existing.assistance_number }, 200);
    }
  }

  // Generate assistance number
  const { data: numData } = await supabase.rpc("generate_assistance_number");
  const assistanceNumber = numData || 1;

  const insertData: Record<string, unknown> = {
    title,
    description,
    building_id: buildingId,
    intervention_type_id: interventionTypeId,
    priority,
    source,
    assistance_number: assistanceNumber,
  };

  if (idempotencyKey) {
    insertData.idempotency_key = idempotencyKey;
    insertData.idempotency_key_expires_at = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  }

  if (body.assigned_supplier_id) {
    insertData.assigned_supplier_id = body.assigned_supplier_id;
  }

  const { data, error } = await supabase
    .from("assistances")
    .insert(insertData)
    .select("id, assistance_number")
    .single();

  if (error) {
    console.error("Create assistance error:", maskPII(JSON.stringify(error)));
    // Check for idempotency conflict (race condition)
    if (error.code === "23505" && idempotencyKey) {
      const { data: existing } = await supabase
        .from("assistances")
        .select("id, assistance_number")
        .eq("idempotency_key", idempotencyKey)
        .single();
      if (existing) return json({ id: existing.id, assistance_number: existing.assistance_number }, 200);
    }
    pgErrorToHttp(error, "Failed to create assistance");
  }

  // Log triggered_by for audit
  if (triggeredBy) {
    await supabase.from("activity_log").insert({
      assistance_id: data.id,
      action: "ai_agent_created",
      details: `Assistência criada pelo agente AI`,
      metadata: { source, triggered_by_contact_email: triggeredBy },
    });
  }

  return json({ id: data.id, assistance_number: data.assistance_number }, 201);
}

async function handleAddCommunication(
  req: Request,
  params: Record<string, string>,
  supabase: ReturnType<typeof getSupabase>
): Promise<Response> {
  const assistanceId = params.assistanceId;
  const body = await req.json();
  const message = requireString(body.message, "message");
  const senderType = body.sender_type || "ai_agent";
  const metadata = body.metadata || null;

  const { data, error } = await supabase
    .from("communications_log")
    .insert({
      assistance_id: assistanceId,
      message,
      sender_type: senderType,
      message_type: body.message_type || "general",
    })
    .select("id, created_at")
    .single();

  if (error) {
    console.error("Add communication error:", maskPII(JSON.stringify(error)));
    pgErrorToHttp(error, "Failed to add communication");
  }

  return json({ id: data.id, created_at: data.created_at }, 201);
}

async function handleSaveEmailDraft(
  req: Request,
  params: Record<string, string>,
  supabase: ReturnType<typeof getSupabase>
): Promise<Response> {
  const assistanceId = params.assistanceId;
  const body = await req.json();
  const recipientEmail = requireString(body.recipient_email, "recipient_email");
  const subject = requireString(body.subject, "subject");
  const content = requireString(body.content, "content");

  // v2-C — Idempotency obrigatória
  const idempotencyKey = req.headers.get("idempotency-key");
  if (idempotencyKey) {
    const { data: existing } = await supabase
      .from("email_logs")
      .select("id, ai_draft_status")
      .eq("idempotency_key", idempotencyKey)
      .gt("idempotency_key_expires_at", new Date().toISOString())
      .maybeSingle();

    if (existing) {
      return json({ id: existing.id, ai_draft_status: existing.ai_draft_status }, 200);
    }
  }

  const insertData: Record<string, unknown> = {
    assistance_id: assistanceId,
    recipient_email: recipientEmail,
    subject,
    email_content: content,
    status: "draft",
    ai_draft_status: "pending_review",
    template_used: body.template_used || "ai_agent_v1",
    metadata: {
      source_email_id: body.source_email_id || null,
      classification: body.classification || null,
      recipient_name: body.recipient_name || null,
    },
  };

  if (idempotencyKey) {
    insertData.idempotency_key = idempotencyKey;
    insertData.idempotency_key_expires_at = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  }

  const { data, error } = await supabase
    .from("email_logs")
    .insert(insertData)
    .select("id, ai_draft_status")
    .single();

  if (error) {
    console.error("Save email draft error:", maskPII(JSON.stringify(error)));
    if (error.code === "23505" && idempotencyKey) {
      const { data: existing } = await supabase
        .from("email_logs")
        .select("id, ai_draft_status")
        .eq("idempotency_key", idempotencyKey)
        .single();
      if (existing) return json({ id: existing.id, ai_draft_status: existing.ai_draft_status }, 200);
    }
    pgErrorToHttp(error, "Failed to save email draft");
  }

  return json({ id: data.id, ai_draft_status: data.ai_draft_status }, 201);
}

async function handleUpdateEmailLogStatus(
  req: Request,
  params: Record<string, string>,
  supabase: ReturnType<typeof getSupabase>
): Promise<Response> {
  const emailLogId = params.emailLogId;
  const body = await req.json();
  const newStatus = requireString(body.ai_draft_status, "ai_draft_status");

  if (!["approved", "rejected", "sent", "auto_sent"].includes(newStatus)) {
    throw new HttpError(400, "ai_draft_status must be 'approved', 'rejected', 'sent', or 'auto_sent'", "INVALID_INPUT");
  }

  const updateData: Record<string, unknown> = { ai_draft_status: newStatus };
  if (body.approved_by) {
    updateData.approved_by = body.approved_by;
    updateData.approved_at = new Date().toISOString();
  }

  const { data, error } = await supabase
    .from("email_logs")
    .update(updateData)
    .eq("id", emailLogId)
    .select("id, ai_draft_status")
    .single();

  if (error) {
    console.error("Update email log error:", maskPII(JSON.stringify(error)));
    pgErrorToHttp(error, "Failed to update email log status");
  }

  return json({ id: data.id, ai_draft_status: data.ai_draft_status });
}

async function handleImportContacts(
  req: Request,
  supabase: ReturnType<typeof getSupabase>
): Promise<Response> {
  const body = await req.json();
  const contacts = body.contacts;

  if (!Array.isArray(contacts) || contacts.length === 0) {
    throw new HttpError(400, "contacts must be a non-empty array", "INVALID_INPUT");
  }

  if (contacts.length > 500) {
    throw new HttpError(400, "Maximum 500 contacts per request", "INVALID_INPUT");
  }

  const results = { inserted: 0, updated: 0, errors: [] as Array<{ row: number; error: string }> };

  for (let i = 0; i < contacts.length; i++) {
    const c = contacts[i];
    try {
      const email = requireString(c.email, "email").toLowerCase();

      // Resolve building_id from building_code if provided
      let buildingId = c.building_id;
      if (!buildingId && c.building_code) {
        const { data: building } = await supabase
          .from("buildings")
          .select("id")
          .eq("code", c.building_code)
          .maybeSingle();

        if (!building) {
          results.errors.push({ row: i, error: `building_code not found: ${c.building_code}` });
          continue;
        }
        buildingId = building.id;
      }

      if (!buildingId) {
        results.errors.push({ row: i, error: "building_id or building_code required" });
        continue;
      }

      // Check if contact exists (upsert by email)
      const { data: existing } = await supabase
        .from("condominium_contacts")
        .select("id")
        .ilike("email", email)
        .maybeSingle();

      const contactData = {
        email,
        building_id: buildingId,
        first_name: c.first_name || null,
        last_name: c.last_name || null,
        phone: c.phone || null,
        fraction: c.fraction || null,
        role: c.role || "owner",
        is_primary_contact: c.is_primary_contact !== undefined ? c.is_primary_contact : true,
      };

      if (existing) {
        await supabase.from("condominium_contacts").update(contactData).eq("id", existing.id);
        results.updated++;
      } else {
        await supabase.from("condominium_contacts").insert(contactData);
        results.inserted++;
      }
    } catch (e) {
      results.errors.push({ row: i, error: e instanceof Error ? e.message : "Unknown error" });
    }
  }

  return json(results);
}

// ── Knowledge Base Handlers ──

async function handleSearchKnowledge(
  url: URL,
  supabase: ReturnType<typeof getSupabase>
): Promise<Response> {
  const q = url.searchParams.get("q");
  const category = url.searchParams.get("category");
  const buildingId = url.searchParams.get("building_id");
  const tagsParam = url.searchParams.get("tags");
  const tags = tagsParam?.split(",").filter(Boolean);
  const limit = Math.min(parseInt(url.searchParams.get("limit") || "20"), 50);
  const offset = Math.max(parseInt(url.searchParams.get("offset") || "0"), 0);

  // Use PostgreSQL full-text search function with relevance ranking
  const { data, error } = await supabase.rpc("search_knowledge_articles", {
    search_query: q || null,
    filter_category: category || null,
    filter_building_id: buildingId || null,
    filter_tags: tags?.length ? tags : null,
    result_limit: limit,
    result_offset: offset,
  });

  if (error) {
    console.error("Search knowledge error:", maskPII(JSON.stringify(error)));
    throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  }

  // Strip content from list results for performance
  const articles = (data || []).map(({ content: _c, rank: _r, ...rest }: Record<string, unknown>) => rest);

  return json({ total: articles.length, limit, offset, articles });
}

async function handleGetKnowledgeArticle(
  params: Record<string, string>,
  supabase: ReturnType<typeof getSupabase>
): Promise<Response> {
  const id = requireUUID(params.articleId, "articleId");
  const { data, error } = await supabase
    .from("knowledge_articles")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("Get knowledge article error:", maskPII(JSON.stringify(error)));
    throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  }
  if (!data) return errorResponse(404, "Article not found", "NOT_FOUND");

  return json(data);
}

async function handleCreateKnowledgeArticle(
  req: Request,
  supabase: ReturnType<typeof getSupabase>
): Promise<Response> {
  const body = await req.json();
  const title = requireString(body.title, "title");
  const content = requireString(body.content, "content");
  const category = requireString(body.category, "category");

  const insertData: Record<string, unknown> = {
    title,
    content,
    category,
    subcategory: body.subcategory || null,
    tags: body.tags || [],
    building_id: body.building_id || null,
    is_global: body.is_global ?? false,
    is_published: body.is_published ?? true,
    metadata: body.metadata || {},
  };

  const { data, error } = await supabase
    .from("knowledge_articles")
    .insert(insertData)
    .select("id, title, category, created_at")
    .single();

  if (error) {
    console.error("Create knowledge article error:", maskPII(JSON.stringify(error)));
    pgErrorToHttp(error, "Failed to create article");
  }

  return json(data, 201);
}

async function handleUpdateKnowledgeArticle(
  req: Request,
  params: Record<string, string>,
  supabase: ReturnType<typeof getSupabase>
): Promise<Response> {
  const id = params.articleId;
  const body = await req.json();

  const updateData: Record<string, unknown> = {};
  if (body.title !== undefined) updateData.title = body.title;
  if (body.content !== undefined) updateData.content = body.content;
  if (body.category !== undefined) updateData.category = body.category;
  if (body.subcategory !== undefined) updateData.subcategory = body.subcategory;
  if (body.tags !== undefined) updateData.tags = body.tags;
  if (body.building_id !== undefined) updateData.building_id = body.building_id;
  if (body.is_global !== undefined) updateData.is_global = body.is_global;
  if (body.is_published !== undefined) updateData.is_published = body.is_published;
  if (body.metadata !== undefined) updateData.metadata = body.metadata;

  if (Object.keys(updateData).length === 0) {
    throw new HttpError(400, "No fields to update", "INVALID_INPUT");
  }

  const { data, error } = await supabase
    .from("knowledge_articles")
    .update(updateData)
    .eq("id", id)
    .select("id, title, category, updated_at")
    .single();

  if (error) {
    console.error("Update knowledge article error:", maskPII(JSON.stringify(error)));
    pgErrorToHttp(error, "Failed to update article");
  }

  return json(data);
}

async function handleDeleteKnowledgeArticle(
  params: Record<string, string>,
  supabase: ReturnType<typeof getSupabase>
): Promise<Response> {
  const id = params.articleId;
  const { error } = await supabase
    .from("knowledge_articles")
    .delete()
    .eq("id", id);

  if (error) {
    console.error("Delete knowledge article error:", maskPII(JSON.stringify(error)));
    pgErrorToHttp(error, "Failed to delete article");
  }

  return json({ success: true });
}

// ── Buildings Handlers ──
async function handleListBuildings(url: URL, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const q = url.searchParams.get("q");
  const isActive = url.searchParams.get("is_active");
  const limit = Math.min(parseInt(url.searchParams.get("limit") || "50"), 200);
  const offset = Math.max(parseInt(url.searchParams.get("offset") || "0"), 0);

  let query = supabase.from("buildings").select("*", { count: "exact" }).order("code").range(offset, offset + limit - 1);
  if (q) { const t = sanitizeSearch(q); if (t) query = query.or(`code.ilike.%${t}%,name.ilike.%${t}%,address.ilike.%${t}%`); }
  if (isActive !== null && isActive !== "") query = query.eq("is_active", isActive === "true");

  const { data, error, count } = await query;
  if (error) {
    console.error("List buildings error:", maskPII(JSON.stringify(error)));
    throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  }
  return json({ total: count ?? 0, limit, offset, buildings: data || [] });
}

async function handleGetBuilding(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const id = requireUUID(params.buildingId, "buildingId");
  const { data, error } = await supabase.from("buildings").select("*").eq("id", id).maybeSingle();
  if (error) {
    console.error("Get building error:", maskPII(JSON.stringify(error)));
    throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  }
  if (!data) return errorResponse(404, "Building not found", "NOT_FOUND");
  return json(data);
}

async function handleCreateBuilding(req: Request, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const body = await req.json();
  const code = requireString(body.code, "code");
  const name = requireString(body.name, "name");
  const insertData = {
    code,
    name,
    address: body.address || null,
    nif: body.nif || null,
    cadastral_code: body.cadastral_code || null,
    admin_notes: body.admin_notes || null,
    is_active: body.is_active ?? true,
    elevator_count: body.elevator_count ?? 0,
    elevator_supplier_id: body.elevator_supplier_id || null,
  };
  const { data, error } = await supabase.from("buildings").insert(insertData).select("*").single();
  if (error) {
    console.error("Create building error:", maskPII(JSON.stringify(error)));
    pgErrorToHttp(error, "Failed to create building");
  }
  return json(data, 201);
}

async function handleUpdateBuilding(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const body = await req.json();
  const updateData: Record<string, unknown> = {};
  for (const k of ["code", "name", "address", "nif", "cadastral_code", "admin_notes", "is_active", "elevator_count", "elevator_supplier_id"]) {
    if (body[k] !== undefined) updateData[k] = body[k];
  }
  if (Object.keys(updateData).length === 0) throw new HttpError(400, "No fields to update", "INVALID_INPUT");

  const { data, error } = await supabase.from("buildings").update(updateData).eq("id", params.buildingId).select("*").single();
  if (error) {
    console.error("Update building error:", maskPII(JSON.stringify(error)));
    pgErrorToHttp(error, "Failed to update building");
  }
  return json(data);
}

async function handleListBuildingContacts(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const { data, error } = await supabase
    .from("condominium_contacts")
    .select("id, email, first_name, last_name, phone, role, fraction, is_primary_contact, created_at")
    .eq("building_id", params.buildingId)
    .order("is_primary_contact", { ascending: false });
  if (error) {
    console.error("List contacts error:", maskPII(JSON.stringify(error)));
    throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  }
  return json({ building_id: params.buildingId, contacts: data || [] });
}

// ── Assistances extra handlers ──
async function handleUpdateAssistance(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const body = await req.json();
  requireUUID(params.assistanceId, "assistanceId");
  // Pre-validate enums so we get a clean 400 (with allowed_values) instead of an opaque PG error.
  validateEnumIfPresent(body.status, "assistance_status", "status");
  validateEnumIfPresent(body.priority, "assistance_priority", "priority");
  const allowed = [
    "title", "description", "status", "priority", "assigned_supplier_id", "intervention_type_id",
    "scheduled_date", "scheduled_start_date", "scheduled_end_date", "actual_start_date", "actual_end_date",
    "completed_date", "admin_notes", "supplier_notes", "progress_notes", "estimated_cost", "final_cost",
    "estimated_duration_hours", "requires_quotation", "requires_validation", "expected_completion_date",
    "deadline_response", "response_deadline",
  ];
  const updateData: Record<string, unknown> = {};
  for (const k of allowed) if (body[k] !== undefined) updateData[k] = body[k];
  if (Object.keys(updateData).length === 0) throw new HttpError(400, "No fields to update", "INVALID_INPUT");


  const { data, error } = await supabase.from("assistances").update(updateData).eq("id", params.assistanceId).select("id, status, updated_at").single();
  if (error) {
    console.error("Update assistance error:", maskPII(JSON.stringify(error)));
    pgErrorToHttp(error, "Failed to update assistance");
  }
  return json(data);
}

async function handleListAssistanceCommunications(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const { data, error } = await supabase
    .from("communications_log")
    .select("*")
    .eq("assistance_id", params.assistanceId)
    .order("created_at", { ascending: true });
  if (error) {
    console.error("List comms error:", maskPII(JSON.stringify(error)));
    throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  }
  return json({ assistance_id: params.assistanceId, communications: data || [] });
}

async function handleListAssistancePhotos(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const { data, error } = await supabase
    .from("assistance_photos")
    .select("*")
    .eq("assistance_id", params.assistanceId)
    .order("created_at", { ascending: true });
  if (error) {
    console.error("List photos error:", maskPII(JSON.stringify(error)));
    throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  }
  return json({ assistance_id: params.assistanceId, photos: data || [] });
}

async function handleListAssistanceProgress(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const { data, error } = await supabase
    .from("assistance_progress")
    .select("*")
    .eq("assistance_id", params.assistanceId)
    .order("created_at", { ascending: true });
  if (error) {
    console.error("List progress error:", maskPII(JSON.stringify(error)));
    throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  }
  return json({ assistance_id: params.assistanceId, progress: data || [] });
}

// ── Suppliers handlers ──
async function handleListSuppliers(url: URL, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const q = url.searchParams.get("q");
  const specialization = url.searchParams.get("specialization");
  const isActive = url.searchParams.get("is_active");
  const limit = Math.min(parseInt(url.searchParams.get("limit") || "50"), 200);
  const offset = Math.max(parseInt(url.searchParams.get("offset") || "0"), 0);

  let query = supabase.from("suppliers").select("*", { count: "exact" }).order("name").range(offset, offset + limit - 1);
  if (q) { const t = sanitizeSearch(q); if (t) query = query.or(`name.ilike.%${t}%,email.ilike.%${t}%,specialization.ilike.%${t}%`); }
  if (specialization) query = query.eq("specialization", specialization);
  if (isActive !== null && isActive !== "") query = query.eq("is_active", isActive === "true");

  const { data, error, count } = await query;
  if (error) {
    console.error("List suppliers error:", maskPII(JSON.stringify(error)));
    throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  }
  return json({ total: count ?? 0, limit, offset, suppliers: data || [] });
}

async function handleGetSupplier(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const id = requireUUID(params.supplierId, "supplierId");
  const { data, error } = await supabase.from("suppliers").select("*").eq("id", id).maybeSingle();
  if (error) {
    console.error("Get supplier error:", maskPII(JSON.stringify(error)));
    throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  }
  if (!data) return errorResponse(404, "Supplier not found", "NOT_FOUND");
  return json(data);
}

async function handleCreateSupplier(req: Request, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const body = await req.json();
  const name = requireString(body.name, "name");
  const insertData: Record<string, unknown> = {
    name,
    email: body.email || null,
    phone: body.phone || null,
    address: body.address || null,
    nif: body.nif || null,
    specialization: body.specialization || null,
    admin_notes: body.admin_notes || null,
    is_active: body.is_active ?? true,
  };
  const { data, error } = await supabase.from("suppliers").insert(insertData).select("*").single();
  if (error) {
    console.error("Create supplier error:", maskPII(JSON.stringify(error)));
    pgErrorToHttp(error, "Failed to create supplier");
  }
  return json(data, 201);
}

async function handleUpdateSupplier(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const body = await req.json();
  const updateData: Record<string, unknown> = {};
  for (const k of ["name", "email", "phone", "address", "nif", "specialization", "admin_notes", "is_active", "rating"]) {
    if (body[k] !== undefined) updateData[k] = body[k];
  }
  if (Object.keys(updateData).length === 0) throw new HttpError(400, "No fields to update", "INVALID_INPUT");

  const { data, error } = await supabase.from("suppliers").update(updateData).eq("id", params.supplierId).select("*").single();
  if (error) {
    console.error("Update supplier error:", maskPII(JSON.stringify(error)));
    pgErrorToHttp(error, "Failed to update supplier");
  }
  return json(data);
}

// ── Assembly items (Actas) handlers ──
async function handleListAssemblyItems(url: URL, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const buildingId = url.searchParams.get("building_id");
  const buildingCode = url.searchParams.get("building_code");
  const status = url.searchParams.get("status");
  const category = url.searchParams.get("category");
  const year = url.searchParams.get("year");
  const q = url.searchParams.get("q");
  const limit = Math.min(parseInt(url.searchParams.get("limit") || "50"), 200);
  const offset = Math.max(parseInt(url.searchParams.get("offset") || "0"), 0);

  let query = supabase
    .from("assembly_items")
    .select("*, buildings(id, code, name)", { count: "exact" })
    .order("building_code")
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (buildingId) query = query.eq("building_id", buildingId);
  if (buildingCode) query = query.eq("building_code", parseInt(buildingCode));
  if (status) query = query.eq("status", status);
  if (category) query = query.eq("category", category);
  if (year) query = query.eq("year", parseInt(year));
  if (q) { const t = sanitizeSearch(q); if (t) query = query.or(`description.ilike.%${t}%,status_notes.ilike.%${t}%`); }

  const { data, error, count } = await query;
  if (error) {
    console.error("List assembly items error:", maskPII(JSON.stringify(error)));
    throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  }
  return json({ total: count ?? 0, limit, offset, items: data || [] });
}

async function handleGetAssemblyItem(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const id = requireUUID(params.itemId, "itemId");
  const { data, error } = await supabase
    .from("assembly_items")
    .select("*, buildings(id, code, name)")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    console.error("Get assembly item error:", maskPII(JSON.stringify(error)));
    throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  }
  if (!data) return errorResponse(404, "Assembly item not found", "NOT_FOUND");
  return json(data);
}

async function handleCreateAssemblyItem(req: Request, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const body = await req.json();
  const description = requireString(body.description, "description");
  if (body.building_code === undefined || body.building_code === null) {
    throw new HttpError(400, "building_code is required", "INVALID_INPUT");
  }
  const insertData: Record<string, unknown> = {
    description,
    building_code: parseInt(String(body.building_code)),
    building_id: body.building_id || null,
    building_address: body.building_address || null,
    category: body.category || null,
    status: body.status || "pending",
    status_notes: body.status_notes || null,
    priority: body.priority || "normal",
    year: body.year || new Date().getFullYear(),
    assigned_to: body.assigned_to || null,
    estimated_cost: body.estimated_cost ?? null,
    resolution_date: body.resolution_date || null,
    source_sheet: body.source_sheet || null,
    knowledge_article_id: body.knowledge_article_id || null,
  };
  const { data, error } = await supabase.from("assembly_items").insert(insertData).select("*").single();
  if (error) {
    console.error("Create assembly item error:", maskPII(JSON.stringify(error)));
    pgErrorToHttp(error, "Failed to create assembly item");
  }
  return json(data, 201);
}

async function handleUpdateAssemblyItem(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const body = await req.json();
  const updateData: Record<string, unknown> = {};
  for (const k of [
    "description", "building_id", "building_code", "building_address", "category", "status",
    "status_notes", "priority", "year", "assigned_to", "estimated_cost", "resolution_date",
    "source_sheet", "knowledge_article_id",
  ]) {
    if (body[k] !== undefined) updateData[k] = body[k];
  }
  if (Object.keys(updateData).length === 0) throw new HttpError(400, "No fields to update", "INVALID_INPUT");

  const { data, error } = await supabase.from("assembly_items").update(updateData).eq("id", params.itemId).select("*").single();
  if (error) {
    console.error("Update assembly item error:", maskPII(JSON.stringify(error)));
    pgErrorToHttp(error, "Failed to update assembly item");
  }
  return json(data);
}

async function handleDeleteAssemblyItem(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const { error } = await supabase.from("assembly_items").delete().eq("id", params.itemId);
  if (error) {
    console.error("Delete assembly item error:", maskPII(JSON.stringify(error)));
    pgErrorToHttp(error, "Failed to delete assembly item");
  }
  return json({ success: true });
}

// ── Quotations handlers ──
async function handleListQuotations(url: URL, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const assistanceId = url.searchParams.get("assistance_id");
  const supplierId = url.searchParams.get("supplier_id");
  const status = url.searchParams.get("status");
  const limit = Math.min(parseInt(url.searchParams.get("limit") || "50"), 200);
  const offset = Math.max(parseInt(url.searchParams.get("offset") || "0"), 0);

  let query = supabase
    .from("quotations")
    .select("*, suppliers(id, name), assistances(id, assistance_number, title)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (assistanceId) query = query.eq("assistance_id", assistanceId);
  if (supplierId) query = query.eq("supplier_id", supplierId);
  if (status) {
    const vals = resolveStatusFilter("quotation_status", status)!;
    query = vals.length === 1 ? query.eq("status", vals[0]) : query.in("status", vals);
  }

  const { data, error, count } = await query;
  if (error) pgErrorToHttp(error, "Failed to list quotations");
  return json({ total: count ?? 0, limit, offset, quotations: data || [] });
}

async function handleGetQuotation(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const id = requireUUID(params.quotationId, "quotationId");
  const { data, error } = await supabase
    .from("quotations")
    .select("*, suppliers(id, name, email), assistances(id, assistance_number, title)")
    .eq("id", id)
    .maybeSingle();
  if (error) pgErrorToHttp(error, "Failed to get quotation");
  if (!data) return errorResponse(404, "Quotation not found", "NOT_FOUND");
  return json(data);
}

// ── Follow-ups & Notifications ──
async function handleListFollowUps(url: URL, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const assistanceId = url.searchParams.get("assistance_id");
  const supplierId = url.searchParams.get("supplier_id");
  const status = url.searchParams.get("status");
  const limit = Math.min(parseInt(url.searchParams.get("limit") || "50"), 200);
  const offset = Math.max(parseInt(url.searchParams.get("offset") || "0"), 0);

  let query = supabase
    .from("follow_up_schedules")
    .select("*", { count: "exact" })
    .order("scheduled_for", { ascending: true })
    .range(offset, offset + limit - 1);

  if (assistanceId) query = query.eq("assistance_id", assistanceId);
  if (supplierId) query = query.eq("supplier_id", supplierId);
  if (status) query = query.eq("status", String(status).toLowerCase());

  const { data, error, count } = await query;
  if (error) pgErrorToHttp(error, "Failed to list follow-ups");
  return json({ total: count ?? 0, limit, offset, follow_ups: data || [] });
}

async function handleListNotifications(url: URL, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const assistanceId = url.searchParams.get("assistance_id");
  const supplierId = url.searchParams.get("supplier_id");
  const status = url.searchParams.get("status");
  const limit = Math.min(parseInt(url.searchParams.get("limit") || "50"), 200);
  const offset = Math.max(parseInt(url.searchParams.get("offset") || "0"), 0);

  let query = supabase
    .from("notifications")
    .select("*", { count: "exact" })
    .order("scheduled_for", { ascending: false })
    .range(offset, offset + limit - 1);

  if (assistanceId) query = query.eq("assistance_id", assistanceId);
  if (supplierId) query = query.eq("supplier_id", supplierId);
  if (status) query = query.eq("status", status);

  const { data, error, count } = await query;
  if (error) {
    console.error("List notifications error:", maskPII(JSON.stringify(error)));
    throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  }
  return json({ total: count ?? 0, limit, offset, notifications: data || [] });
}

// ── Intervention types CRUD ──
async function handleCreateInterventionType(req: Request, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const body = await req.json();
  const name = requireString(body.name, "name");
  const urgencyLevel = body.urgency_level || "normal";
  if (!["normal", "urgent", "critical"].includes(urgencyLevel)) {
    throw new HttpError(400, "urgency_level must be 'normal', 'urgent', or 'critical'", "INVALID_INPUT");
  }
  const { data, error } = await supabase.from("intervention_types").insert({
    name,
    category: body.category || null,
    description: body.description || null,
    urgency_level: urgencyLevel,
  }).select("*").single();
  if (error) {
    console.error("Create intervention type error:", maskPII(JSON.stringify(error)));
    pgErrorToHttp(error, "Failed to create intervention type");
  }
  return json(data, 201);
}

async function handleUpdateInterventionType(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const body = await req.json();
  const updateData: Record<string, unknown> = {};
  for (const k of ["name", "category", "description", "urgency_level"]) {
    if (body[k] !== undefined) updateData[k] = body[k];
  }
  if (Object.keys(updateData).length === 0) throw new HttpError(400, "No fields to update", "INVALID_INPUT");

  const { data, error } = await supabase.from("intervention_types").update(updateData).eq("id", params.typeId).select("*").single();
  if (error) {
    console.error("Update intervention type error:", maskPII(JSON.stringify(error)));
    pgErrorToHttp(error, "Failed to update intervention type");
  }
  return json(data);
}


// ── Photos handlers ──
async function handleUploadAssistancePhoto(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const assistanceId = requireUUID(params.assistanceId, "assistanceId");
  const body = await req.json();
  const photoType = requireString(body.photo_type, "photo_type");
  if (!["before", "during", "after", "other"].includes(photoType)) {
    throw new HttpError(400, "photo_type must be 'before', 'during', 'after', or 'other'", "INVALID_INPUT");
  }
  const file = body.file;
  if (!file || typeof file !== "object" || !file.data || !file.name) {
    throw new HttpError(400, "file is required (object with name + data base64)", "INVALID_INPUT");
  }

  // Idempotency
  const idempotencyKey = req.headers.get("idempotency-key");
  if (idempotencyKey) {
    const { data: existing } = await supabase
      .from("activity_log")
      .select("id, metadata")
      .eq("action", "photo_uploaded_via_api")
      .eq("assistance_id", assistanceId)
      .filter("metadata->>idempotency_key", "eq", idempotencyKey)
      .maybeSingle();
    if (existing && existing.metadata && (existing.metadata as any).photo_id) {
      const { data: ph } = await supabase.from("assistance_photos").select("*").eq("id", (existing.metadata as any).photo_id).maybeSingle();
      if (ph) return json(ph, 200);
    }
  }

  // Decode base64
  const base64Data = String(file.data).split(",")[1] || String(file.data);
  let fileData: Uint8Array;
  try {
    fileData = Uint8Array.from(atob(base64Data), (c) => c.charCodeAt(0));
  } catch {
    throw new HttpError(400, "file.data must be valid base64", "INVALID_INPUT");
  }
  if (fileData.length > 10 * 1024 * 1024) {
    throw new HttpError(400, "file too large (max 10MB)", "INVALID_INPUT");
  }

  const timestamp = new Date().toISOString().replace(/[:.-]/g, "");
  const ext = String(file.name).split(".").pop() || "jpg";
  const fileName = `${assistanceId}/${photoType}_${timestamp}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from("assistance-photos")
    .upload(fileName, fileData, { contentType: file.type || "image/jpeg", upsert: false });

  if (uploadError) {
    console.error("Photo upload error:", maskPII(JSON.stringify(uploadError)));
    pgErrorToHttp(uploadError, "Failed to upload photo");
  }

  const { data: photoRecord, error: dbError } = await supabase
    .from("assistance_photos")
    .insert({
      assistance_id: assistanceId,
      photo_type: photoType,
      file_url: fileName,
      caption: body.caption || null,
    })
    .select("*")
    .single();

  if (dbError) {
    await supabase.storage.from("assistance-photos").remove([fileName]);
    console.error("Photo DB error:", maskPII(JSON.stringify(dbError)));
    pgErrorToHttp(dbError, "Failed to save photo");
  }

  await supabase.from("activity_log").insert({
    assistance_id: assistanceId,
    action: "photo_uploaded_via_api",
    details: `Foto ${photoType} carregada via API`,
    metadata: { photo_id: photoRecord.id, file_name: file.name, idempotency_key: idempotencyKey || null },
  });

  return json(photoRecord, 201);
}

async function handleDeleteAssistancePhoto(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const photoId = requireUUID(params.photoId, "photoId");
  const { data: photo, error: fetchErr } = await supabase
    .from("assistance_photos")
    .select("id, file_url, assistance_id")
    .eq("id", photoId)
    .maybeSingle();
  if (fetchErr) {
    console.error("Photo fetch error:", maskPII(JSON.stringify(fetchErr)));
    throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  }
  if (!photo) return errorResponse(404, "Photo not found", "NOT_FOUND");

  await supabase.storage.from("assistance-photos").remove([photo.file_url]);
  const { error } = await supabase.from("assistance_photos").delete().eq("id", photoId);
  if (error) {
    console.error("Photo delete error:", maskPII(JSON.stringify(error)));
    pgErrorToHttp(error, "Failed to delete photo");
  }
  return json({ success: true });
}

// ── Quotations write handlers ──
async function handleCreateQuotation(req: Request, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const body = await req.json();
  const assistanceId = requireUUID(body.assistance_id, "assistance_id");
  const supplierId = requireUUID(body.supplier_id, "supplier_id");
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount < 0) {
    throw new HttpError(400, "amount must be a non-negative number", "INVALID_INPUT");
  }

  const idempotencyKey = req.headers.get("idempotency-key");
  if (idempotencyKey) {
    // Best-effort: use notes JSON not available; rely on combination assistance+supplier+amount
    const { data: existing } = await supabase
      .from("quotations")
      .select("id, status, amount")
      .eq("assistance_id", assistanceId)
      .eq("supplier_id", supplierId)
      .eq("amount", amount)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (existing) return json(existing, 200);
  }

  const insertData: Record<string, unknown> = {
    assistance_id: assistanceId,
    supplier_id: supplierId,
    amount,
    description: body.description || null,
    notes: body.notes || null,
    validity_days: body.validity_days ?? 30,
    status: body.status || "submitted",
    is_requested: body.is_requested ?? true,
    submitted_at: new Date().toISOString(),
  };

  const { data, error } = await supabase.from("quotations").insert(insertData).select("*").single();
  if (error) {
    console.error("Create quotation error:", maskPII(JSON.stringify(error)));
    pgErrorToHttp(error, "Failed to create quotation");
  }
  return json(data, 201);
}

async function handleUpdateQuotation(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const quotationId = requireUUID(params.quotationId, "quotationId");
  const body = await req.json();
  const updateData: Record<string, unknown> = {};
  for (const k of ["amount", "description", "notes", "validity_days", "status", "is_requested"]) {
    if (body[k] !== undefined) updateData[k] = body[k];
  }
  if (body.status === "approved") {
    updateData.approved_at = new Date().toISOString();
    if (body.approved_by) updateData.approved_by = body.approved_by;
  }
  if (Object.keys(updateData).length === 0) throw new HttpError(400, "No fields to update", "INVALID_INPUT");

  if (updateData.status && !["pending", "submitted", "approved", "rejected", "expired"].includes(updateData.status as string)) {
    throw new HttpError(400, "invalid status", "INVALID_INPUT");
  }

  const { data, error } = await supabase.from("quotations").update(updateData).eq("id", quotationId).select("*").single();
  if (error) {
    console.error("Update quotation error:", maskPII(JSON.stringify(error)));
    pgErrorToHttp(error, "Failed to update quotation");
  }
  return json(data);
}

async function handleDeleteQuotation(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const quotationId = requireUUID(params.quotationId, "quotationId");
  const { error } = await supabase.from("quotations").delete().eq("id", quotationId);
  if (error) {
    console.error("Delete quotation error:", maskPII(JSON.stringify(error)));
    pgErrorToHttp(error, "Failed to delete quotation");
  }
  return json({ success: true });
}

// ── Supplier responses handlers ──
async function handleSubmitSupplierResponse(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const assistanceId = requireUUID(params.assistanceId, "assistanceId");
  const body = await req.json();
  const supplierId = requireUUID(body.supplier_id, "supplier_id");
  const responseType = requireString(body.response_type, "response_type");
  if (!["accepted", "declined", "needs_info"].includes(responseType)) {
    throw new HttpError(400, "response_type must be 'accepted', 'declined', or 'needs_info'", "INVALID_INPUT");
  }

  const insertData: Record<string, unknown> = {
    assistance_id: assistanceId,
    supplier_id: supplierId,
    response_type: responseType,
    response_date: new Date().toISOString(),
    decline_reason: body.decline_reason || null,
    notes: body.notes || null,
    response_comments: body.response_comments || null,
    estimated_completion_date: body.estimated_completion_date || null,
    estimated_duration_hours: body.estimated_duration_hours ?? null,
    scheduled_start_date: body.scheduled_start_date || null,
    scheduled_end_date: body.scheduled_end_date || null,
  };

  const { data, error } = await supabase.from("supplier_responses").insert(insertData).select("*").single();
  if (error) {
    console.error("Submit supplier response error:", maskPII(JSON.stringify(error)));
    pgErrorToHttp(error, "Failed to submit response");
  }

  // Reflect in assistance status when applicable
  if (responseType === "accepted") {
    const update: Record<string, unknown> = { status: "accepted" };
    if (body.scheduled_start_date) {
      update.scheduled_start_date = body.scheduled_start_date;
      update.status = "scheduled";
    }
    if (body.scheduled_end_date) update.scheduled_end_date = body.scheduled_end_date;
    await supabase.from("assistances").update(update).eq("id", assistanceId);
  } else if (responseType === "declined") {
    await supabase.from("activity_log").insert({
      assistance_id: assistanceId,
      supplier_id: supplierId,
      action: "supplier_declined_via_api",
      details: body.decline_reason || "Fornecedor recusou via API",
    });
  }

  return json(data, 201);
}

async function handleListSupplierResponses(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const assistanceId = requireUUID(params.assistanceId, "assistanceId");
  const { data, error } = await supabase
    .from("supplier_responses")
    .select("*, suppliers(id, name)")
    .eq("assistance_id", assistanceId)
    .order("created_at", { ascending: false });
  if (error) {
    console.error("List supplier responses error:", maskPII(JSON.stringify(error)));
    throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  }
  return json({ assistance_id: assistanceId, responses: data || [] });
}

// ── Notifications & Follow-ups write ──
async function handleUpdateNotification(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const notificationId = requireUUID(params.notificationId, "notificationId");
  const body = await req.json();
  const updateData: Record<string, unknown> = {};
  for (const k of ["status", "scheduled_for", "sent_at", "metadata", "priority"]) {
    if (body[k] !== undefined) updateData[k] = body[k];
  }
  if (Object.keys(updateData).length === 0) throw new HttpError(400, "No fields to update", "INVALID_INPUT");

  const { data, error } = await supabase.from("notifications").update(updateData).eq("id", notificationId).select("*").single();
  if (error) {
    console.error("Update notification error:", maskPII(JSON.stringify(error)));
    pgErrorToHttp(error, "Failed to update notification");
  }
  return json(data);
}

async function handleCreateFollowUp(req: Request, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const body = await req.json();
  const assistanceId = requireUUID(body.assistance_id, "assistance_id");
  const followUpType = requireString(body.follow_up_type, "follow_up_type");
  const scheduledFor = requireString(body.scheduled_for, "scheduled_for");

  const idempotencyKey = req.headers.get("idempotency-key");
  if (idempotencyKey) {
    const { data: existing } = await supabase
      .from("follow_up_schedules")
      .select("id, status")
      .eq("assistance_id", assistanceId)
      .eq("follow_up_type", followUpType)
      .eq("scheduled_for", scheduledFor)
      .maybeSingle();
    if (existing) return json(existing, 200);
  }

  const insertData: Record<string, unknown> = {
    assistance_id: assistanceId,
    follow_up_type: followUpType,
    scheduled_for: scheduledFor,
    priority: body.priority || "normal",
    supplier_id: body.supplier_id || null,
    max_attempts: body.max_attempts ?? 3,
    metadata: body.metadata || null,
    status: body.status || "pending",
    next_attempt_at: body.next_attempt_at || scheduledFor,
  };

  const { data, error } = await supabase.from("follow_up_schedules").insert(insertData).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to create follow-up");
  return json(data, 201);
}

// ── Activity log read ──
async function handleListActivityLog(url: URL, supabase: ReturnType<typeof getSupabase>): Promise<Response> {
  const assistanceId = url.searchParams.get("assistance_id");
  const supplierId = url.searchParams.get("supplier_id");
  const userId = url.searchParams.get("user_id");
  const action = url.searchParams.get("action");
  const limit = Math.min(parseInt(url.searchParams.get("limit") || "50"), 200);
  const offset = Math.max(parseInt(url.searchParams.get("offset") || "0"), 0);

  let query = supabase
    .from("activity_log")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (assistanceId) query = query.eq("assistance_id", assistanceId);
  if (supplierId) query = query.eq("supplier_id", supplierId);
  if (userId) query = query.eq("user_id", userId);
  if (action) query = query.eq("action", action);

  const { data, error, count } = await query;
  if (error) {
    console.error("List activity log error:", maskPII(JSON.stringify(error)));
    throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  }
  return json({ total: count ?? 0, limit, offset, entries: data || [] });
}

// ═══════ Building Administrators ═══════
async function handleListBuildingAdministrators(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const { data, error } = await supabase
    .from("building_administrators").select("*").eq("building_id", params.buildingId)
    .order("display_order", { ascending: true }).order("created_at", { ascending: true });
  if (error) throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  return json({ building_id: params.buildingId, administrators: data || [] });
}
async function handleCreateBuildingAdministrator(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const name = requireString(body.name, "name");
  const { count } = await supabase.from("building_administrators").select("*", { count: "exact", head: true }).eq("building_id", params.buildingId);
  if ((count ?? 0) >= 5) throw new HttpError(400, "Máximo 5 administradores por edifício", "LIMIT_REACHED");
  const insertData = {
    building_id: params.buildingId, name,
    email: body.email || null, phone: body.phone || null, floor: body.floor || null,
    role: body.role || null, notes: body.notes || null,
    is_primary: body.is_primary ?? false, display_order: body.display_order ?? 0,
  };
  const { data, error } = await supabase.from("building_administrators").insert(insertData).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to create administrator");
  return json(data, 201);
}
async function handleUpdateBuildingAdministrator(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const updateData: Record<string, unknown> = {};
  for (const k of ["name", "email", "phone", "floor", "role", "notes", "is_primary", "display_order"]) {
    if (body[k] !== undefined) updateData[k] = body[k];
  }
  if (!Object.keys(updateData).length) throw new HttpError(400, "No fields to update", "INVALID_INPUT");
  const { data, error } = await supabase.from("building_administrators").update(updateData).eq("id", params.adminId).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to update");
  return json(data);
}
async function handleDeleteBuildingAdministrator(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const { error } = await supabase.from("building_administrators").delete().eq("id", params.adminId);
  if (error) pgErrorToHttp(error, "Failed to delete");
  return json({ deleted: true });
}

// ═══════ Key Handovers ═══════
async function handleListKeyHandovers(url: URL, supabase: ReturnType<typeof getSupabase>) {
  const buildingId = url.searchParams.get("building_id");
  const status = url.searchParams.get("status");
  const limit = Math.min(parseInt(url.searchParams.get("limit") || "50"), 200);
  const offset = Math.max(parseInt(url.searchParams.get("offset") || "0"), 0);
  let q = supabase.from("key_handovers").select("*, buildings:building_id(id,code,name)", { count: "exact" })
    .order("picked_up_at", { ascending: false }).range(offset, offset + limit - 1);
  if (buildingId) q = q.eq("building_id", buildingId);
  if (status === "open") q = q.is("returned_at", null);
  if (status === "returned") q = q.not("returned_at", "is", null);
  const { data, error, count } = await q;
  if (error) throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  return json({ total: count ?? 0, limit, offset, handovers: data || [] });
}
async function handleCreateKeyHandover(req: Request, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const building_id = requireUUID(body.building_id, "building_id");
  const picked_up_by_name = requireString(body.picked_up_by_name, "picked_up_by_name");
  const insertData = {
    building_id, picked_up_by_name,
    picked_up_by_phone: body.picked_up_by_phone || null,
    picked_up_at: body.picked_up_at || new Date().toISOString(),
    purpose: body.purpose || null, notes: body.notes || null,
    assistance_id: body.assistance_id || null, supplier_id: body.supplier_id || null,
  };
  const { data, error } = await supabase.from("key_handovers").insert(insertData).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to create");
  return json(data, 201);
}
async function handleUpdateKeyHandover(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const updateData: Record<string, unknown> = {};
  for (const k of ["picked_up_by_name","picked_up_by_phone","picked_up_at","returned_by_name","returned_at","purpose","notes","assistance_id","supplier_id"]) {
    if (body[k] !== undefined) updateData[k] = body[k];
  }
  if (!Object.keys(updateData).length) throw new HttpError(400, "No fields to update", "INVALID_INPUT");
  const { data, error } = await supabase.from("key_handovers").update(updateData).eq("id", params.handoverId).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to update");
  return json(data);
}

// ═══════ Building Documents ═══════
async function handleListBuildingDocuments(url: URL, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const category = url.searchParams.get("category");
  let q = supabase.from("building_documents").select("*").eq("building_id", params.buildingId).order("created_at", { ascending: false });
  if (category) q = q.eq("category", category);
  const { data, error } = await q;
  if (error) throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  return json({ building_id: params.buildingId, documents: data || [] });
}
async function handleUploadBuildingDocument(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const fileName = requireString(body.file_name, "file_name");
  const fileBase64 = requireString(body.file_base64, "file_base64");
  const category = String(body.category || "outros");
  if (!/^[a-z0-9_-]{1,40}$/i.test(category)) throw new HttpError(400, "Invalid category", "INVALID_INPUT");
  requireUUID(params.buildingId, "buildingId");
  const mimeType = String(body.mime_type || "application/pdf").toLowerCase();
  if (!UPLOAD_ALLOWED_MIME.has(mimeType)) throw new HttpError(400, "File type not allowed", "INVALID_INPUT");
  const bytes = Uint8Array.from(atob(fileBase64), (c) => c.charCodeAt(0));
  if (bytes.length > 50 * 1024 * 1024) throw new HttpError(400, "Max 50MB", "TOO_LARGE");
  const safe = fileName.replace(/[^\w.\-]+/g, "_");
  const path = `${params.buildingId}/${category}/${Date.now()}_${safe}`;
  const { error: upErr } = await supabase.storage.from("building-documents").upload(path, bytes, { contentType: mimeType, upsert: false });
  if (upErr) throw new HttpError(500, "Upload failed", "INTERNAL_ERROR");
  const { data, error } = await supabase.from("building_documents").insert({
    building_id: params.buildingId, category,
    title: body.title || fileName, description: body.description || null,
    file_path: path, file_name: fileName, file_size: bytes.length,
    mime_type: mimeType, document_date: body.document_date || null,
  }).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to save metadata");
  return json(data, 201);
}
async function handleDeleteBuildingDocument(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const { data: doc } = await supabase.from("building_documents").select("file_path").eq("id", params.docId).maybeSingle();
  if (doc?.file_path) await supabase.storage.from("building-documents").remove([doc.file_path]);
  const { error } = await supabase.from("building_documents").delete().eq("id", params.docId);
  if (error) pgErrorToHttp(error, "Failed to delete");
  return json({ deleted: true });
}

// ═══════ Insurance Claims ═══════
async function handleListInsuranceClaims(url: URL, supabase: ReturnType<typeof getSupabase>) {
  const buildingId = url.searchParams.get("building_id");
  const status = url.searchParams.get("status");
  const limit = Math.min(parseInt(url.searchParams.get("limit") || "50"), 200);
  const offset = Math.max(parseInt(url.searchParams.get("offset") || "0"), 0);
  let q = supabase.from("insurance_claims").select("*, buildings:building_id(id,code,name)", { count: "exact" })
    .order("created_at", { ascending: false }).range(offset, offset + limit - 1);
  if (buildingId) q = q.eq("building_id", buildingId);
  if (status) {
    const vals = resolveStatusFilter("insurance_claim_status", status)!;
    q = vals.length === 1 ? q.eq("status", vals[0]) : q.in("status", vals);
  }
  const { data, error, count } = await q;
  if (error) pgErrorToHttp(error, "Failed to list insurance claims");
  return json({ total: count ?? 0, limit, offset, claims: data || [] });
}
async function handleGetInsuranceClaim(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const id = requireUUID(params.claimId, "claimId");
  const { data, error } = await supabase.from("insurance_claims")
    .select("*, buildings:building_id(id,code,name), insurance:insurance_id(*), notes:insurance_claim_notes(*), attachments:insurance_claim_attachments(*)")
    .eq("id", id).maybeSingle();
  if (error) pgErrorToHttp(error, "Failed to get insurance claim");
  if (!data) return errorResponse(404, "Insurance claim not found", "NOT_FOUND");
  return json(data);
}
async function handleCreateInsuranceClaim(req: Request, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const building_id = requireUUID(body.building_id, "building_id");
  const description = requireString(body.description, "description");
  const status = body.status ? resolveStatusFilter("insurance_claim_status", body.status)![0] : "aberto";
  const insertData = {
    building_id, description,
    assistance_id: body.assistance_id || null, insurance_id: body.insurance_id || null,
    occurrence_date: body.occurrence_date || null, reported_date: body.reported_date || null,
    damage_location: body.damage_location || null, insurer_claim_ref: body.insurer_claim_ref || null,
    insurer_contact: body.insurer_contact || null, status,
    estimated_amount: body.estimated_amount ?? null, final_amount: body.final_amount ?? null,
    notes: body.notes || null,
  };
  const { data, error } = await supabase.from("insurance_claims").insert(insertData).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to create insurance claim");
  return json(data, 201);
}
async function handleUpdateInsuranceClaim(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const updateData: Record<string, unknown> = {};
  for (const k of ["description","assistance_id","insurance_id","occurrence_date","reported_date","damage_location","insurer_claim_ref","insurer_contact","status","estimated_amount","final_amount","notes"]) {
    if (body[k] !== undefined) updateData[k] = body[k];
  }
  if (!Object.keys(updateData).length) throw new HttpError(400, "No fields to update", "INVALID_INPUT");
  const { data, error } = await supabase.from("insurance_claims").update(updateData).eq("id", params.claimId).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to update");
  return json(data);
}
async function handleAddClaimNote(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const note = requireString(body.body, "body");
  const { data, error } = await supabase.from("insurance_claim_notes").insert({ claim_id: params.claimId, body: note }).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to add note");
  return json(data, 201);
}

// ═══════════════════════════════════════════════════════════════════════
// Email Pendencies (notes + attachments + reminders)
// ═══════════════════════════════════════════════════════════════════════
async function handleListEmailPendencies(url: URL, supabase: ReturnType<typeof getSupabase>) {
  const limit = Math.min(parseInt(url.searchParams.get("limit") || "50"), 200);
  const offset = Math.max(parseInt(url.searchParams.get("offset") || "0"), 0);
  const statusRaw = url.searchParams.get("status")?.trim().toLowerCase() || null;
  const priority = url.searchParams.get("priority");
  const buildingId = url.searchParams.get("building_id");
  const assignedTo = url.searchParams.get("assigned_to");
  const supplierId = url.searchParams.get("supplier_id");
  const assistanceId = url.searchParams.get("assistance_id");
  const search = url.searchParams.get("q");

  const PEND_STATUSES = ["aberto","aguarda_resposta","resposta_recebida","precisa_decisao","escalado","resolvido","cancelado"];
  const PEND_OPEN = ["aberto","aguarda_resposta","resposta_recebida","precisa_decisao","escalado"];
  const PEND_CLOSED = ["resolvido","cancelado"];

  let q = supabase.from("email_pendencies")
    .select("*, buildings:building_id(id,code,name), assistance:assistance_id(id,assistance_number,title), supplier:supplier_id(id,name)", { count: "exact" })
    .order("last_activity_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (statusRaw) {
    if (statusRaw === "open") q = q.in("status", PEND_OPEN);
    else if (statusRaw === "closed") q = q.in("status", PEND_CLOSED);
    else if (PEND_STATUSES.includes(statusRaw)) q = q.eq("status", statusRaw);
    else return errorResponse(400, `Invalid status: ${statusRaw}`, "INVALID_STATUS", { valid_values: [...PEND_STATUSES, "open", "closed"] });
  }
  if (priority) q = q.eq("priority", priority);
  if (buildingId) q = q.eq("building_id", buildingId);
  if (assignedTo) q = q.eq("assigned_to", assignedTo);
  if (supplierId) q = q.eq("supplier_id", supplierId);
  if (assistanceId) q = q.eq("assistance_id", assistanceId);
  if (search) { const t = sanitizeSearch(search); if (t) q = q.or(`title.ilike.%${t}%,description.ilike.%${t}%,subject.ilike.%${t}%`); }

  const { data, error, count } = await q;
  if (error) {
    console.error("List pendencies error:", maskPII(JSON.stringify(error)));
    const message = error.message || "Query failed";
    const failure = classifyQueryFailure(message);
    return errorResponse(failure.httpStatus, message, failure.code, { details: message });
  }
  return json({ total: count ?? 0, limit, offset, pendencies: data || [] });
}

async function handleGetEmailPendency(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const id = requireUUID(params.pendencyId, "pendencyId");
  const [pendRes, notesRes, attRes, remRes] = await Promise.all([
    supabase.from("email_pendencies")
      .select("*, buildings:building_id(id,code,name), assistance:assistance_id(id,assistance_number,title,status), supplier:supplier_id(id,name,email)")
      .eq("id", id).maybeSingle(),
    supabase.from("email_pendency_notes").select("*").eq("pendency_id", id).order("created_at", { ascending: true }),
    supabase.from("email_pendency_attachments").select("*").eq("pendency_id", id).order("created_at", { ascending: true }),
    supabase.from("pendency_reminders").select("*").eq("pendency_id", id).order("scheduled_for", { ascending: true }),
  ]);
  if (pendRes.error) pgErrorToHttp(pendRes.error, "Failed to get pendency");
  if (!pendRes.data) return errorResponse(404, "Pendency not found", "NOT_FOUND");
  return json({ ...pendRes.data, notes: notesRes.data || [], attachments: attRes.data || [], reminders: remRes.data || [] });
}

async function handleCreateEmailPendency(req: Request, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const title = requireString(body.title, "title");
  const building_id = requireUUID(body.building_id, "building_id");
  // status: aceitamos enum real + alias "open"/"closed"; default = "aberto" (valor real).
  const status = body.status ? resolveStatusFilter("pendency_status", body.status)![0] : "aberto";
  const insertData: Record<string, unknown> = {
    title, building_id,
    description: body.description || null,
    subject: body.subject || null,
    email_sent_at: body.email_sent_at || null,
    assistance_id: body.assistance_id || null,
    supplier_id: body.supplier_id || null,
    status,
    priority: body.priority || "normal",
    assigned_to: body.assigned_to || null,
    due_date: body.due_date || null,
  };
  const { data, error } = await supabase.from("email_pendencies").insert(insertData).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to create pendency");
  return json(data, 201);
}

async function handleUpdateEmailPendency(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const allowed = ["title","description","subject","email_sent_at","building_id","assistance_id","supplier_id","status","priority","assigned_to","due_date"];
  const updateData: Record<string, unknown> = {};
  for (const k of allowed) if (body[k] !== undefined) updateData[k] = body[k];
  if (!Object.keys(updateData).length) throw new HttpError(400, "No fields to update", "INVALID_INPUT");
  updateData.last_activity_at = new Date().toISOString();
  const { data, error } = await supabase.from("email_pendencies").update(updateData).eq("id", params.pendencyId).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to update");
  return json(data);
}

async function handleDeleteEmailPendency(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const { error } = await supabase.from("email_pendencies").delete().eq("id", params.pendencyId);
  if (error) pgErrorToHttp(error, "Failed to delete");
  return json({ deleted: true });
}

async function handleListEmailPendencyNotes(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const { data, error } = await supabase.from("email_pendency_notes").select("*").eq("pendency_id", params.pendencyId).order("created_at", { ascending: true });
  if (error) throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  return json({ pendency_id: params.pendencyId, notes: data || [] });
}

async function handleAddEmailPendencyNote(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const noteBody = requireString(body.body, "body");
  const insertData = {
    pendency_id: params.pendencyId,
    body: noteBody,
    note_type: body.note_type || "internal",
    author_id: body.author_id || null,
    metadata: body.metadata || null,
  };
  const { data, error } = await supabase.from("email_pendency_notes").insert(insertData).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to add note");
  await supabase.from("email_pendencies").update({ last_activity_at: new Date().toISOString() }).eq("id", params.pendencyId);
  return json(data, 201);
}

async function handleListEmailPendencyAttachments(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const { data, error } = await supabase.from("email_pendency_attachments").select("*").eq("pendency_id", params.pendencyId).order("created_at", { ascending: true });
  if (error) throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  return json({ pendency_id: params.pendencyId, attachments: data || [] });
}

async function handleDeleteEmailPendencyAttachment(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const attachmentId = requireUUID(params.attachmentId, "attachmentId");
  const { data: att } = await supabase.from("email_pendency_attachments").select("file_path").eq("id", attachmentId).maybeSingle();
  if (!att) return errorResponse(404, "Attachment not found", "NOT_FOUND");
  // Storage first; "already gone" is treated as success (idempotent).
  if (att.file_path) await removeStorageObject(supabase, "email-pendencies", att.file_path);
  const { error } = await supabase.from("email_pendency_attachments").delete().eq("id", attachmentId);
  if (error) pgErrorToHttp(error, "Failed to delete");
  return json({ deleted: true });
}

async function handleListPendencyReminders(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const { data, error } = await supabase.from("pendency_reminders").select("*").eq("pendency_id", params.pendencyId).order("scheduled_for", { ascending: true });
  if (error) throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  return json({ pendency_id: params.pendencyId, reminders: data || [] });
}

async function handleCreatePendencyReminder(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const insertData = {
    pendency_id: params.pendencyId,
    reminder_type: body.reminder_type || "manual",
    scheduled_for: requireString(body.scheduled_for, "scheduled_for"),
    status: body.status || "pending",
    max_attempts: body.max_attempts ?? 3,
  };
  const { data, error } = await supabase.from("pendency_reminders").insert(insertData).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to create reminder");
  return json(data, 201);
}

async function handleUpdatePendencyReminder(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const updateData: Record<string, unknown> = {};
  for (const k of ["reminder_type","scheduled_for","status","attempt_count","max_attempts"]) if (body[k] !== undefined) updateData[k] = body[k];
  if (!Object.keys(updateData).length) throw new HttpError(400, "No fields to update", "INVALID_INPUT");
  const { data, error } = await supabase.from("pendency_reminders").update(updateData).eq("id", params.reminderId).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to update");
  return json(data);
}

async function handleDeletePendencyReminder(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const { error } = await supabase.from("pendency_reminders").delete().eq("id", params.reminderId);
  if (error) pgErrorToHttp(error, "Failed to delete");
  return json({ deleted: true });
}

// ═══════════════════════════════════════════════════════════════════════
// Assistance internal notes (append-safe)
// ═══════════════════════════════════════════════════════════════════════
async function handleAddAssistanceInternalNote(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const note = requireString(body.note, "note");
  const author = body.author ? String(body.author).slice(0, 80) : "agent";
  const { data: row, error: fetchErr } = await supabase.from("assistances").select("admin_notes").eq("id", params.assistanceId).maybeSingle();
  if (fetchErr || !row) throw new HttpError(404, "Assistance not found", "NOT_FOUND");
  const prefix = row.admin_notes ? row.admin_notes + "\n\n" : "";
  const stamp = `--- ${new Date().toISOString()} (${author}) ---`;
  const merged = `${prefix}${stamp}\n${note}`;
  const { data, error } = await supabase.from("assistances").update({ admin_notes: merged }).eq("id", params.assistanceId).select("id, admin_notes, updated_at").single();
  if (error) pgErrorToHttp(error, "Failed to add internal note");
  return json(data, 201);
}

// ═══════════════════════════════════════════════════════════════════════
// Assemblies (full module)
// ═══════════════════════════════════════════════════════════════════════
async function handleListAssemblies(url: URL, supabase: ReturnType<typeof getSupabase>) {
  const limit = Math.min(parseInt(url.searchParams.get("limit") || "50"), 200);
  const offset = Math.max(parseInt(url.searchParams.get("offset") || "0"), 0);
  const buildingId = url.searchParams.get("building_id");
  const status = url.searchParams.get("status");
  let q = supabase.from("assemblies").select("*, buildings:building_id(id,code,name)", { count: "exact" })
    .order("meeting_date", { ascending: false }).range(offset, offset + limit - 1);
  if (buildingId) q = q.eq("building_id", buildingId);
  if (status) {
    const vals = resolveStatusFilter("assembly_status", status)!;
    q = vals.length === 1 ? q.eq("status", vals[0]) : q.in("status", vals);
  }
  const { data, error, count } = await q;
  if (error) pgErrorToHttp(error, "Failed to list assemblies");
  return json({ total: count ?? 0, limit, offset, assemblies: data || [] });
}

async function handleGetAssembly(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const id = requireUUID(params.assemblyId, "assemblyId");
  const [hdr, agenda, resolutions, actions, attendees] = await Promise.all([
    supabase.from("assemblies").select("*, buildings:building_id(id,code,name)").eq("id", id).maybeSingle(),
    supabase.from("assembly_agenda_items").select("*").eq("assembly_id", id).order("item_number", { ascending: true }),
    supabase.from("assembly_resolutions").select("*").eq("assembly_id", id).order("created_at", { ascending: true }),
    supabase.from("assembly_action_items").select("*").eq("assembly_id", id).order("due_date", { ascending: true }),
    supabase.from("assembly_attendees").select("*").eq("assembly_id", id).order("owner_name", { ascending: true }),
  ]);
  if (hdr.error) pgErrorToHttp(hdr.error, "Failed to get assembly");
  if (!hdr.data) return errorResponse(404, "Assembly not found", "NOT_FOUND");
  return json({ ...hdr.data, agenda_items: agenda.data || [], resolutions: resolutions.data || [], action_items: actions.data || [], attendees: attendees.data || [] });
}

async function handleCreateAssembly(req: Request, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const building_id = requireUUID(body.building_id, "building_id");
  const meeting_date = requireString(body.meeting_date, "meeting_date");
  const insertData: Record<string, unknown> = {
    building_id, meeting_date,
    assembly_type: body.assembly_type || "ordinary",
    start_time: body.start_time || null,
    end_time: body.end_time || null,
    location: body.location || null,
    call_type: body.call_type || null,
    chairperson_name: body.chairperson_name || null,
    secretary_name: body.secretary_name || null,
    status: body.status || "draft",
    created_by: body.created_by || "00000000-0000-0000-0000-000000000000",
  };
  const { data, error } = await supabase.from("assemblies").insert(insertData).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to create assembly");
  return json(data, 201);
}

async function handleUpdateAssembly(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const updateData: Record<string, unknown> = {};
  for (const k of ["assembly_type","meeting_date","start_time","end_time","location","call_type","chairperson_name","secretary_name","status","approved_by","approved_at"]) {
    if (body[k] !== undefined) updateData[k] = body[k];
  }
  if (!Object.keys(updateData).length) throw new HttpError(400, "No fields to update", "INVALID_INPUT");
  const { data, error } = await supabase.from("assemblies").update(updateData).eq("id", params.assemblyId).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to update");
  return json(data);
}

async function handleDeleteAssembly(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const { error } = await supabase.from("assemblies").delete().eq("id", params.assemblyId);
  if (error) pgErrorToHttp(error, "Failed to delete");
  return json({ deleted: true });
}

async function handleListAssemblyAgendaItems(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const { data, error } = await supabase.from("assembly_agenda_items").select("*").eq("assembly_id", params.assemblyId).order("item_number", { ascending: true });
  if (error) throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  return json({ assembly_id: params.assemblyId, items: data || [] });
}

async function handleCreateAssemblyAgendaItem(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const insertData = {
    assembly_id: params.assemblyId,
    item_number: body.item_number ?? 1,
    title: requireString(body.title, "title"),
    description: body.description || null,
    source: body.source || "manual",
  };
  const { data, error } = await supabase.from("assembly_agenda_items").insert(insertData).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to create");
  return json(data, 201);
}

async function handleUpdateAssemblyAgendaItem(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const updateData: Record<string, unknown> = {};
  for (const k of ["item_number","title","description","source"]) if (body[k] !== undefined) updateData[k] = body[k];
  if (!Object.keys(updateData).length) throw new HttpError(400, "No fields to update", "INVALID_INPUT");
  const { data, error } = await supabase.from("assembly_agenda_items").update(updateData).eq("id", params.itemId).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to update");
  return json(data);
}

async function handleDeleteAssemblyAgendaItem(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const { error } = await supabase.from("assembly_agenda_items").delete().eq("id", params.itemId);
  if (error) pgErrorToHttp(error, "Failed to delete");
  return json({ deleted: true });
}

async function handleListAssemblyResolutions(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const { data, error } = await supabase.from("assembly_resolutions").select("*").eq("assembly_id", params.assemblyId).order("created_at", { ascending: true });
  if (error) throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  return json({ assembly_id: params.assemblyId, resolutions: data || [] });
}

async function handleCreateAssemblyResolution(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const insertData: Record<string, unknown> = {
    assembly_id: params.assemblyId,
    agenda_item_id: body.agenda_item_id || null,
    resolution_title: requireString(body.resolution_title, "resolution_title"),
    resolution_text: requireString(body.resolution_text, "resolution_text"),
    vote_for_permillage: body.vote_for_permillage ?? null,
    vote_against_permillage: body.vote_against_permillage ?? null,
    vote_abstention_permillage: body.vote_abstention_permillage ?? null,
    approved: body.approved ?? false,
    financial_amount: body.financial_amount ?? null,
    due_date: body.due_date || null,
    vendor_name: body.vendor_name || null,
    requires_followup: body.requires_followup ?? false,
  };
  const { data, error } = await supabase.from("assembly_resolutions").insert(insertData).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to create");
  return json(data, 201);
}

async function handleUpdateAssemblyResolution(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const updateData: Record<string, unknown> = {};
  for (const k of ["agenda_item_id","resolution_title","resolution_text","vote_for_permillage","vote_against_permillage","vote_abstention_permillage","approved","financial_amount","due_date","vendor_name","requires_followup"]) {
    if (body[k] !== undefined) updateData[k] = body[k];
  }
  if (!Object.keys(updateData).length) throw new HttpError(400, "No fields to update", "INVALID_INPUT");
  const { data, error } = await supabase.from("assembly_resolutions").update(updateData).eq("id", params.resolutionId).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to update");
  return json(data);
}

async function handleDeleteAssemblyResolution(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const { error } = await supabase.from("assembly_resolutions").delete().eq("id", params.resolutionId);
  if (error) pgErrorToHttp(error, "Failed to delete");
  return json({ deleted: true });
}

async function handleListAssemblyActionItems(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const { data, error } = await supabase.from("assembly_action_items").select("*").eq("assembly_id", params.assemblyId).order("due_date", { ascending: true });
  if (error) throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  return json({ assembly_id: params.assemblyId, action_items: data || [] });
}

async function handleCreateAssemblyActionItem(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  // Need building_id; fetch from assembly if not provided
  let buildingId = body.building_id;
  if (!buildingId) {
    const { data: a } = await supabase.from("assemblies").select("building_id").eq("id", params.assemblyId).maybeSingle();
    buildingId = a?.building_id;
  }
  if (!buildingId) throw new HttpError(400, "building_id required (assembly has no building)", "INVALID_INPUT");
  const insertData: Record<string, unknown> = {
    assembly_id: params.assemblyId,
    building_id: buildingId,
    resolution_id: body.resolution_id || null,
    title: requireString(body.title, "title"),
    description: body.description || null,
    assigned_to: body.assigned_to || null,
    due_date: body.due_date || null,
    priority: body.priority || "normal",
    status: body.status || "pending",
    source: body.source || "manual",
  };
  const { data, error } = await supabase.from("assembly_action_items").insert(insertData).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to create");
  return json(data, 201);
}

async function handleUpdateAssemblyActionItem(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const updateData: Record<string, unknown> = {};
  for (const k of ["title","description","assigned_to","due_date","priority","status","resolution_id"]) if (body[k] !== undefined) updateData[k] = body[k];
  if (!Object.keys(updateData).length) throw new HttpError(400, "No fields to update", "INVALID_INPUT");
  const { data, error } = await supabase.from("assembly_action_items").update(updateData).eq("id", params.actionItemId).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to update");
  return json(data);
}

async function handleDeleteAssemblyActionItem(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const { error } = await supabase.from("assembly_action_items").delete().eq("id", params.actionItemId);
  if (error) pgErrorToHttp(error, "Failed to delete");
  return json({ deleted: true });
}

async function handleListAssemblyAttendees(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const { data, error } = await supabase.from("assembly_attendees").select("*").eq("assembly_id", params.assemblyId).order("owner_name", { ascending: true });
  if (error) throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  return json({ assembly_id: params.assemblyId, attendees: data || [] });
}

async function handleAddAssemblyAttendee(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const insertData = {
    assembly_id: params.assemblyId,
    owner_name: requireString(body.owner_name, "owner_name"),
    fraction_label: body.fraction_label || null,
    permillage: body.permillage ?? null,
    attendance_type: body.attendance_type || "present",
    representative_name: body.representative_name || null,
    validated_manually: body.validated_manually ?? false,
    notes: body.notes || null,
  };
  const { data, error } = await supabase.from("assembly_attendees").insert(insertData).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to add attendee");
  return json(data, 201);
}

async function handleDeleteAssemblyAttendee(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const { error } = await supabase.from("assembly_attendees").delete().eq("id", params.attendeeId);
  if (error) pgErrorToHttp(error, "Failed to delete");
  return json({ deleted: true });
}

async function handleListAssemblyDispatches(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const { data, error } = await supabase.from("assembly_dispatches").select("*").eq("assembly_id", params.assemblyId).order("created_at", { ascending: false });
  if (error) throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  return json({ assembly_id: params.assemblyId, dispatches: data || [] });
}

async function handleListAssemblyMinutesVersions(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const { data, error } = await supabase.from("assembly_minutes_versions")
    .select("id, assembly_id, version_number, status, change_summary, validation_warnings, missing_fields, created_by, created_at")
    .eq("assembly_id", params.assemblyId).order("version_number", { ascending: false });
  if (error) throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  return json({ assembly_id: params.assemblyId, versions: data || [] });
}

// ═══════════════════════════════════════════════════════════════════════
// Building fractions, inspections, insurances, inspection categories
// ═══════════════════════════════════════════════════════════════════════
async function handleListBuildingFractions(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const { data, error } = await supabase.from("building_fractions").select("*").eq("building_id", params.buildingId).order("display_order", { ascending: true });
  if (error) throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  return json({ building_id: params.buildingId, fractions: data || [] });
}
async function handleCreateBuildingFraction(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const insertData = {
    building_id: params.buildingId,
    label: requireString(body.label, "label"),
    permillage: body.permillage ?? null,
    notes: body.notes || null,
    display_order: body.display_order ?? 0,
  };
  const { data, error } = await supabase.from("building_fractions").insert(insertData).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to create");
  return json(data, 201);
}
async function handleUpdateBuildingFraction(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const updateData: Record<string, unknown> = {};
  for (const k of ["label","permillage","notes","display_order"]) if (body[k] !== undefined) updateData[k] = body[k];
  if (!Object.keys(updateData).length) throw new HttpError(400, "No fields to update", "INVALID_INPUT");
  const { data, error } = await supabase.from("building_fractions").update(updateData).eq("id", params.fractionId).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to update");
  return json(data);
}
async function handleDeleteBuildingFraction(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const { error } = await supabase.from("building_fractions").delete().eq("id", params.fractionId);
  if (error) pgErrorToHttp(error, "Failed to delete");
  return json({ deleted: true });
}

async function handleListBuildingInspections(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const { data, error } = await supabase.from("building_inspections")
    .select("*, category:category_id(id,key,label,validity_years)")
    .eq("building_id", params.buildingId).order("next_due_date", { ascending: true });
  if (error) throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  return json({ building_id: params.buildingId, inspections: data || [] });
}
async function handleCreateBuildingInspection(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const insertData = {
    building_id: params.buildingId,
    category_id: requireUUID(body.category_id, "category_id"),
    inspection_date: optionalNullableString(body.inspection_date, "inspection_date"),
    result: requireString(body.result, "result"),
    next_due_date: optionalNullableString(body.next_due_date, "next_due_date"),
    company_name: body.company_name || null,
    company_contact: body.company_contact || null,
    certificate_url: body.certificate_url || null,
    notes: body.notes || null,
  };
  const { data, error } = await supabase.from("building_inspections").insert(insertData).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to create");
  return json(data, 201);
}
async function handleUpdateBuildingInspection(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const updateData: Record<string, unknown> = {};
  for (const k of ["category_id","inspection_date","result","next_due_date","company_name","company_contact","certificate_url","notes"]) if (body[k] !== undefined) updateData[k] = body[k];
  if (!Object.keys(updateData).length) throw new HttpError(400, "No fields to update", "INVALID_INPUT");
  const { data, error } = await supabase.from("building_inspections").update(updateData).eq("id", params.inspectionId).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to update");
  return json(data);
}
async function handleDeleteBuildingInspection(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const { error } = await supabase.from("building_inspections").delete().eq("id", params.inspectionId);
  if (error) pgErrorToHttp(error, "Failed to delete");
  return json({ deleted: true });
}

async function handleListBuildingInsurances(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const { data, error } = await supabase.from("building_insurances").select("*").eq("building_id", params.buildingId).order("renewal_date", { ascending: true });
  if (error) throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  return json({ building_id: params.buildingId, insurances: data || [] });
}
async function handleCreateBuildingInsurance(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const building_id = requireUUID(params.buildingId, "buildingId");
  const insertData: Record<string, unknown> = {
    building_id,
    // coverage_type tem default 'multirisco' na BD → não é obrigatório.
    coverage_type: normalizeInsuranceCoverageType(body.coverage_type),
    policy_number: body.policy_number || null,
    insurer: body.insurer || null,
    broker: body.broker || null,
    contact: body.contact || null,
    fractions_included: body.fractions_included || null,
    observations: body.observations || null,
    renewal_date: body.renewal_date || null,
    notes: body.notes || null,
    policy_path: body.policy_path || null,
  };
  // remove undefined para deixar o default da BD atuar
  Object.keys(insertData).forEach((k) => insertData[k] === undefined && delete insertData[k]);
  const { data, error } = await supabase.from("building_insurances").insert(insertData).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to create building insurance");
  return json(data, 201);
}
async function handleUpdateBuildingInsurance(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const updateData: Record<string, unknown> = {};
  for (const k of ["coverage_type","policy_number","insurer","broker","contact","fractions_included","observations","renewal_date","notes","policy_path"]) if (body[k] !== undefined) updateData[k] = body[k];
  if (body.coverage_type !== undefined) updateData.coverage_type = normalizeInsuranceCoverageType(body.coverage_type, true);
  if (!Object.keys(updateData).length) throw new HttpError(400, "No fields to update", "INVALID_INPUT");
  const { data, error } = await supabase.from("building_insurances").update(updateData).eq("id", params.insuranceId).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to update");
  return json(data);
}
async function handleDeleteBuildingInsurance(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const { error } = await supabase.from("building_insurances").delete().eq("id", params.insuranceId);
  if (error) pgErrorToHttp(error, "Failed to delete");
  return json({ deleted: true });
}

async function handleListInspectionCategories(url: URL, supabase: ReturnType<typeof getSupabase>) {
  const onlyActive = url.searchParams.get("active") === "true";
  let q = supabase.from("inspection_categories").select("*").order("display_order", { ascending: true });
  if (onlyActive) q = q.eq("is_active", true);
  const { data, error } = await q;
  if (error) throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  return json({ categories: data || [] });
}
async function handleCreateInspectionCategory(req: Request, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const insertData = {
    key: requireString(body.key, "key"),
    label: requireString(body.label, "label"),
    description: body.description || null,
    validity_years: body.validity_years ?? 1,
    alert_days: body.alert_days || [30, 60, 90],
    legal_reference: body.legal_reference || null,
    color: body.color || "blue",
    icon: body.icon || "ShieldCheck",
    is_active: body.is_active ?? true,
    display_order: body.display_order ?? 0,
  };
  const { data, error } = await supabase.from("inspection_categories").insert(insertData).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to create");
  return json(data, 201);
}
async function handleUpdateInspectionCategory(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const updateData: Record<string, unknown> = {};
  for (const k of ["key","label","description","validity_years","alert_days","legal_reference","color","icon","is_active","display_order"]) if (body[k] !== undefined) updateData[k] = body[k];
  if (!Object.keys(updateData).length) throw new HttpError(400, "No fields to update", "INVALID_INPUT");
  const { data, error } = await supabase.from("inspection_categories").update(updateData).eq("id", params.categoryId).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to update");
  return json(data);
}
async function handleDeleteInspectionCategory(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const { error } = await supabase.from("inspection_categories").delete().eq("id", params.categoryId);
  if (error) pgErrorToHttp(error, "Failed to delete");
  return json({ deleted: true });
}

// ═══════════════════════════════════════════════════════════════════════
// Insurance claim attachments + fraction status
// ═══════════════════════════════════════════════════════════════════════
async function handleListInsuranceClaimAttachments(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const { data, error } = await supabase.from("insurance_claim_attachments").select("*").eq("claim_id", params.claimId).order("created_at", { ascending: true });
  if (error) throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  return json({ claim_id: params.claimId, attachments: data || [] });
}
async function handleDeleteInsuranceClaimAttachment(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const attachmentId = requireUUID(params.attachmentId, "attachmentId");
  const { data: att } = await supabase.from("insurance_claim_attachments").select("file_path").eq("id", attachmentId).maybeSingle();
  if (!att) return errorResponse(404, "Attachment not found", "NOT_FOUND");
  if (att.file_path) await removeStorageObject(supabase, "building-documents", att.file_path);
  const { error } = await supabase.from("insurance_claim_attachments").delete().eq("id", attachmentId);
  if (error) pgErrorToHttp(error, "Failed to delete");
  return json({ deleted: true });
}

/** Remove a storage object. Missing object = success (idempotent).
 *  Any other storage failure aborts, so the DB row is never orphaned. */
async function removeStorageObject(supabase: ReturnType<typeof getSupabase>, bucket: string, path: string) {
  try {
    await removeStorageObjectShared(supabase as unknown as Parameters<typeof removeStorageObjectShared>[0], bucket, path);
  } catch (e) {
    console.error("Storage remove failed:", maskPII(String((e as Error).message ?? "")));
    throw new HttpError(503, "Temporary failure removing stored file", "UPSTREAM_ERROR");
  }
}

// ═══════ Secure attachment downloads (read-only) ═══════
async function handleAttachmentDownload(
  kind: AttachmentKind,
  url: URL,
  params: Record<string, string>,
  supabase: ReturnType<typeof getSupabase>,
): Promise<Response> {
  const attachmentId = requireUUID(params.attachmentId, "attachment_id");
  try {
    const mode = parseMode(url.searchParams.get("mode"));
    const expiresIn = parseExpiresIn(url.searchParams.get("expires_in"));
    const result = await resolveAttachmentDownload(supabase, kind, attachmentId, { mode, expiresIn });

    // Access log — best effort, never blocks the download, never stores URL/content.
    supabase.from("activity_log").insert({
      assistance_id: kind === "assistance_photo" ? result.parent_id : null,
      action: "attachment_downloaded",
      details: `Download de anexo (${kind}) via API`,
      metadata: {
        attachment_id: result.attachment_id,
        kind,
        parent_type: result.parent_type,
        parent_id: result.parent_id,
        building_id: result.building_id,
        requested_mode: result.requested_mode,
        effective_mode: result.effective_mode,
        fallback_reason: result.fallback_reason ?? null,
        size: result.size,
      },
    }).then(({ error }: { error: unknown }) => {
      if (error) console.warn("attachment activity_log failed");
    });

    return json(result);
  } catch (e) {
    if (e instanceof AttachmentError) {
      throw new HttpError(e.status, e.message, e.code, e.extra);
    }
    const msg = e instanceof Error ? e.message : String(e);
    const cls = classifyQueryFailure(msg);
    console.error("Attachment download error:", maskPII(msg));
    throw new HttpError(cls.httpStatus, "Temporary failure serving attachment", cls.code);
  }
}

async function handleListInsuranceFractionStatus(url: URL, supabase: ReturnType<typeof getSupabase>) {
  const insuranceId = url.searchParams.get("insurance_id");
  const fractionId = url.searchParams.get("fraction_id");
  let q = supabase.from("insurance_fraction_status").select("*");
  if (insuranceId) q = q.eq("insurance_id", insuranceId);
  if (fractionId) q = q.eq("fraction_id", fractionId);
  const { data, error } = await q;
  if (error) throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  return json({ statuses: data || [] });
}
async function handleUpdateInsuranceFractionStatus(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const updateData: Record<string, unknown> = {};
  for (const k of ["status","notes"]) if (body[k] !== undefined) updateData[k] = body[k];
  if (!Object.keys(updateData).length) throw new HttpError(400, "No fields to update", "INVALID_INPUT");
  const { data, error } = await supabase.from("insurance_fraction_status").update(updateData).eq("id", params.statusId).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to update");
  return json(data);
}

// ═══════════════════════════════════════════════════════════════════════
// Condominium contacts (CRUD — list já existe)
// ═══════════════════════════════════════════════════════════════════════
async function handleCreateBuildingContact(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const insertData = {
    building_id: params.buildingId,
    email: requireString(body.email, "email").toLowerCase(),
    first_name: body.first_name || null,
    last_name: body.last_name || null,
    phone: body.phone || null,
    fraction: body.fraction || null,
    role: body.role || null,
    is_primary_contact: body.is_primary_contact ?? false,
  };
  const { data, error } = await supabase.from("condominium_contacts").insert(insertData).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to create contact");
  return json(data, 201);
}
async function handleUpdateBuildingContact(req: Request, params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const body = await req.json();
  const updateData: Record<string, unknown> = {};
  for (const k of ["email","first_name","last_name","phone","fraction","role","is_primary_contact"]) if (body[k] !== undefined) updateData[k] = body[k];
  if (!Object.keys(updateData).length) throw new HttpError(400, "No fields to update", "INVALID_INPUT");
  const { data, error } = await supabase.from("condominium_contacts").update(updateData).eq("id", params.contactId).select("*").single();
  if (error) pgErrorToHttp(error, "Failed to update");
  return json(data);
}
async function handleDeleteBuildingContact(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const { error } = await supabase.from("condominium_contacts").delete().eq("id", params.contactId);
  if (error) pgErrorToHttp(error, "Failed to delete");
  return json({ deleted: true });
}

// ═══════════════════════════════════════════════════════════════════════
// Observability: mcp_health_checks, email_unsubscribes, app_settings
// ═══════════════════════════════════════════════════════════════════════
async function handleListMcpHealthChecks(url: URL, supabase: ReturnType<typeof getSupabase>) {
  const limit = Math.min(parseInt(url.searchParams.get("limit") || "100"), 500);
  const offset = Math.max(parseInt(url.searchParams.get("offset") || "0"), 0);
  const status = url.searchParams.get("status");
  const toolName = url.searchParams.get("tool_name");
  let q = supabase.from("mcp_health_checks").select("*", { count: "exact" }).order("checked_at", { ascending: false }).range(offset, offset + limit - 1);
  if (status) q = q.eq("status", status);
  if (toolName) q = q.eq("tool_name", toolName);
  const { data, error, count } = await q;
  if (error) throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  return json({ total: count ?? 0, limit, offset, checks: data || [] });
}
async function handleListEmailUnsubscribes(url: URL, supabase: ReturnType<typeof getSupabase>) {
  const limit = Math.min(parseInt(url.searchParams.get("limit") || "100"), 500);
  const offset = Math.max(parseInt(url.searchParams.get("offset") || "0"), 0);
  const { data, error, count } = await supabase.from("email_unsubscribes")
    .select("id, email, source, unsubscribed_at, created_at", { count: "exact" })
    .order("unsubscribed_at", { ascending: false }).range(offset, offset + limit - 1);
  if (error) throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  return json({ total: count ?? 0, limit, offset, unsubscribes: data || [] });
}
async function handleListAppSettings(url: URL, supabase: ReturnType<typeof getSupabase>) {
  const category = url.searchParams.get("category");
  let q = supabase.from("app_settings").select("id, key, value, category, description, updated_at").order("category").order("key");
  if (category) q = q.eq("category", category);
  const { data, error } = await q;
  if (error) throw new HttpError(500, "Internal error", "INTERNAL_ERROR");
  return json({ settings: data || [] });
}

// ═══════════════════════════════════════════════════════════════════════
// Deletes em falta (soft/hard) — Auditoria
// ═══════════════════════════════════════════════════════════════════════
async function handleDeleteBuilding(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const id = requireUUID(params.buildingId, "buildingId");
  // soft-delete: marcamos is_active = false (preserva FKs)
  const { data, error } = await supabase.from("buildings").update({ is_active: false }).eq("id", id).select("id, is_active").maybeSingle();
  if (error) pgErrorToHttp(error, "Failed to delete building");
  if (!data) return errorResponse(404, "Building not found", "NOT_FOUND");
  return json({ deleted: true, soft: true, id: data.id, is_active: data.is_active });
}

async function handleDeleteAssistance(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const id = requireUUID(params.assistanceId, "assistanceId");
  const { data, error } = await supabase.from("assistances").delete().eq("id", id).select("id").maybeSingle();
  if (error) pgErrorToHttp(error, "Failed to delete assistance");
  if (!data) return errorResponse(404, "Assistance not found", "NOT_FOUND");
  return json({ deleted: true, id: data.id });
}

async function handleDeleteInsuranceClaim(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const id = requireUUID(params.claimId, "claimId");
  const { data, error } = await supabase.from("insurance_claims").delete().eq("id", id).select("id").maybeSingle();
  if (error) pgErrorToHttp(error, "Failed to delete insurance claim");
  if (!data) return errorResponse(404, "Insurance claim not found", "NOT_FOUND");
  return json({ deleted: true, id: data.id });
}

async function handleDeleteSupplier(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const id = requireUUID(params.supplierId, "supplierId");
  // soft-delete via is_active para preservar histórico de assistências
  const { data, error } = await supabase.from("suppliers").update({ is_active: false }).eq("id", id).select("id, is_active").maybeSingle();
  if (error) pgErrorToHttp(error, "Failed to delete supplier");
  if (!data) return errorResponse(404, "Supplier not found", "NOT_FOUND");
  return json({ deleted: true, soft: true, id: data.id, is_active: data.is_active });
}

async function handleDeleteFollowUp(params: Record<string, string>, supabase: ReturnType<typeof getSupabase>) {
  const id = requireUUID(params.followUpId, "followUpId");
  const { data, error } = await supabase.from("follow_up_schedules").delete().eq("id", id).select("id").maybeSingle();
  if (error) pgErrorToHttp(error, "Failed to delete follow-up");
  if (!data) return errorResponse(404, "Follow-up not found", "NOT_FOUND");
  return json({ deleted: true, id: data.id });
}


// ── Main handler ──
Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    // Strip function name prefix from pathname
    const pathname = url.pathname.replace(/^\/agent-api/, "");

    const route = matchRoute(req.method, pathname);
    if (!route) {
      return errorResponse(404, "Not found", "NOT_FOUND");
    }

    // Health endpoint has no auth
    if (route.handler === "health") {
      return await handleHealth();
    }

    // Auth
    const token = extractToken(req);
    validateToken(token);

    // Rate limit
    const supabase = getSupabase();
    await checkRateLimit(supabase, token!);

    // Route to handler
    switch (route.handler) {
      case "lookupBuilding":
        return await handleLookupBuilding(req, supabase);
      case "listAssistances":
        return await handleListAssistances(url, route.params, supabase);
      case "getAssistance":
        return await handleGetAssistance(route.params, supabase);
      case "listInterventionTypes":
        return await handleListInterventionTypes(supabase);
      case "createAssistance":
        return await handleCreateAssistance(req, supabase);
      case "addCommunication":
        return await handleAddCommunication(req, route.params, supabase);
      case "saveEmailDraft":
        return await handleSaveEmailDraft(req, route.params, supabase);
      case "updateEmailLogStatus":
        return await handleUpdateEmailLogStatus(req, route.params, supabase);
      case "importContacts":
        return await handleImportContacts(req, supabase);
      case "searchKnowledge":
        return await handleSearchKnowledge(url, supabase);
      case "getKnowledgeArticle":
        return await handleGetKnowledgeArticle(route.params, supabase);
      case "createKnowledgeArticle":
        return await handleCreateKnowledgeArticle(req, supabase);
      case "updateKnowledgeArticle":
        return await handleUpdateKnowledgeArticle(req, route.params, supabase);
      case "deleteKnowledgeArticle":
        return await handleDeleteKnowledgeArticle(route.params, supabase);
      // Buildings
      case "listBuildings":
        return await handleListBuildings(url, supabase);
      case "getBuilding":
        return await handleGetBuilding(route.params, supabase);
      case "createBuilding":
        return await handleCreateBuilding(req, supabase);
      case "updateBuilding":
        return await handleUpdateBuilding(req, route.params, supabase);
      case "listBuildingContacts":
        return await handleListBuildingContacts(route.params, supabase);
      // Assistances extra
      case "updateAssistance":
        return await handleUpdateAssistance(req, route.params, supabase);
      case "listAssistanceCommunications":
        return await handleListAssistanceCommunications(route.params, supabase);
      case "listAssistancePhotos":
        return await handleListAssistancePhotos(route.params, supabase);
      case "listAssistanceProgress":
        return await handleListAssistanceProgress(route.params, supabase);
      // Suppliers
      case "listSuppliers":
        return await handleListSuppliers(url, supabase);
      case "getSupplier":
        return await handleGetSupplier(route.params, supabase);
      case "createSupplier":
        return await handleCreateSupplier(req, supabase);
      case "updateSupplier":
        return await handleUpdateSupplier(req, route.params, supabase);
      // Assembly items
      case "listAssemblyItems":
        return await handleListAssemblyItems(url, supabase);
      case "getAssemblyItem":
        return await handleGetAssemblyItem(route.params, supabase);
      case "createAssemblyItem":
        return await handleCreateAssemblyItem(req, supabase);
      case "updateAssemblyItem":
        return await handleUpdateAssemblyItem(req, route.params, supabase);
      case "deleteAssemblyItem":
        return await handleDeleteAssemblyItem(route.params, supabase);
      // Quotations
      case "listQuotations":
        return await handleListQuotations(url, supabase);
      case "getQuotation":
        return await handleGetQuotation(route.params, supabase);
      // Follow-ups & Notifications
      case "listFollowUps":
        return await handleListFollowUps(url, supabase);
      case "listNotifications":
        return await handleListNotifications(url, supabase);
      // Intervention types CRUD
      case "createInterventionType":
        return await handleCreateInterventionType(req, supabase);
      case "updateInterventionType":
        return await handleUpdateInterventionType(req, route.params, supabase);
      // Photos
      case "uploadAssistancePhoto":
        return await handleUploadAssistancePhoto(req, route.params, supabase);
      case "deleteAssistancePhoto":
        return await handleDeleteAssistancePhoto(route.params, supabase);
      // Quotations write
      case "createQuotation":
        return await handleCreateQuotation(req, supabase);
      case "updateQuotation":
        return await handleUpdateQuotation(req, route.params, supabase);
      case "deleteQuotation":
        return await handleDeleteQuotation(route.params, supabase);
      // Supplier responses
      case "submitSupplierResponse":
        return await handleSubmitSupplierResponse(req, route.params, supabase);
      case "listSupplierResponses":
        return await handleListSupplierResponses(route.params, supabase);
      // Notifications & Follow-ups write
      case "updateNotification":
        return await handleUpdateNotification(req, route.params, supabase);
      case "createFollowUp":
        return await handleCreateFollowUp(req, supabase);
      // Activity log
      case "listActivityLog":
        return await handleListActivityLog(url, supabase);
      // Building administrators
      case "listBuildingAdministrators":
        return await handleListBuildingAdministrators(route.params, supabase);
      case "createBuildingAdministrator":
        return await handleCreateBuildingAdministrator(req, route.params, supabase);
      case "updateBuildingAdministrator":
        return await handleUpdateBuildingAdministrator(req, route.params, supabase);
      case "deleteBuildingAdministrator":
        return await handleDeleteBuildingAdministrator(route.params, supabase);
      // Key handovers
      case "listKeyHandovers":
        return await handleListKeyHandovers(url, supabase);
      case "createKeyHandover":
        return await handleCreateKeyHandover(req, supabase);
      case "updateKeyHandover":
        return await handleUpdateKeyHandover(req, route.params, supabase);
      // Building documents
      case "listBuildingDocuments":
        return await handleListBuildingDocuments(url, route.params, supabase);
      case "uploadBuildingDocument":
        return await handleUploadBuildingDocument(req, route.params, supabase);
      case "deleteBuildingDocument":
        return await handleDeleteBuildingDocument(route.params, supabase);
      // Insurance claims
      case "listInsuranceClaims":
        return await handleListInsuranceClaims(url, supabase);
      case "getInsuranceClaim":
        return await handleGetInsuranceClaim(route.params, supabase);
      case "createInsuranceClaim":
        return await handleCreateInsuranceClaim(req, supabase);
      case "updateInsuranceClaim":
        return await handleUpdateInsuranceClaim(req, route.params, supabase);
      case "addClaimNote":
        return await handleAddClaimNote(req, route.params, supabase);
      // Email Pendencies
      case "listEmailPendencies": return await handleListEmailPendencies(url, supabase);
      case "getEmailPendency": return await handleGetEmailPendency(route.params, supabase);
      case "createEmailPendency": return await handleCreateEmailPendency(req, supabase);
      case "updateEmailPendency": return await handleUpdateEmailPendency(req, route.params, supabase);
      case "deleteEmailPendency": return await handleDeleteEmailPendency(route.params, supabase);
      case "listEmailPendencyNotes": return await handleListEmailPendencyNotes(route.params, supabase);
      case "addEmailPendencyNote": return await handleAddEmailPendencyNote(req, route.params, supabase);
      case "listEmailPendencyAttachments": return await handleListEmailPendencyAttachments(route.params, supabase);
      case "deleteEmailPendencyAttachment": return await handleDeleteEmailPendencyAttachment(route.params, supabase);
      case "listPendencyReminders": return await handleListPendencyReminders(route.params, supabase);
      case "createPendencyReminder": return await handleCreatePendencyReminder(req, route.params, supabase);
      case "updatePendencyReminder": return await handleUpdatePendencyReminder(req, route.params, supabase);
      case "deletePendencyReminder": return await handleDeletePendencyReminder(route.params, supabase);
      // Assistance internal notes
      case "addAssistanceInternalNote": return await handleAddAssistanceInternalNote(req, route.params, supabase);
      // Assemblies
      case "listAssemblies": return await handleListAssemblies(url, supabase);
      case "getAssembly": return await handleGetAssembly(route.params, supabase);
      case "createAssembly": return await handleCreateAssembly(req, supabase);
      case "updateAssembly": return await handleUpdateAssembly(req, route.params, supabase);
      case "deleteAssembly": return await handleDeleteAssembly(route.params, supabase);
      case "listAssemblyAgendaItems": return await handleListAssemblyAgendaItems(route.params, supabase);
      case "createAssemblyAgendaItem": return await handleCreateAssemblyAgendaItem(req, route.params, supabase);
      case "updateAssemblyAgendaItem": return await handleUpdateAssemblyAgendaItem(req, route.params, supabase);
      case "deleteAssemblyAgendaItem": return await handleDeleteAssemblyAgendaItem(route.params, supabase);
      case "listAssemblyResolutions": return await handleListAssemblyResolutions(route.params, supabase);
      case "createAssemblyResolution": return await handleCreateAssemblyResolution(req, route.params, supabase);
      case "updateAssemblyResolution": return await handleUpdateAssemblyResolution(req, route.params, supabase);
      case "deleteAssemblyResolution": return await handleDeleteAssemblyResolution(route.params, supabase);
      case "listAssemblyActionItems": return await handleListAssemblyActionItems(route.params, supabase);
      case "createAssemblyActionItem": return await handleCreateAssemblyActionItem(req, route.params, supabase);
      case "updateAssemblyActionItem": return await handleUpdateAssemblyActionItem(req, route.params, supabase);
      case "deleteAssemblyActionItem": return await handleDeleteAssemblyActionItem(route.params, supabase);
      case "listAssemblyAttendees": return await handleListAssemblyAttendees(route.params, supabase);
      case "addAssemblyAttendee": return await handleAddAssemblyAttendee(req, route.params, supabase);
      case "deleteAssemblyAttendee": return await handleDeleteAssemblyAttendee(route.params, supabase);
      case "listAssemblyDispatches": return await handleListAssemblyDispatches(route.params, supabase);
      case "listAssemblyMinutesVersions": return await handleListAssemblyMinutesVersions(route.params, supabase);
      // Building fractions/inspections/insurances/categories
      case "listBuildingFractions": return await handleListBuildingFractions(route.params, supabase);
      case "createBuildingFraction": return await handleCreateBuildingFraction(req, route.params, supabase);
      case "updateBuildingFraction": return await handleUpdateBuildingFraction(req, route.params, supabase);
      case "deleteBuildingFraction": return await handleDeleteBuildingFraction(route.params, supabase);
      case "listBuildingInspections": return await handleListBuildingInspections(route.params, supabase);
      case "createBuildingInspection": return await handleCreateBuildingInspection(req, route.params, supabase);
      case "updateBuildingInspection": return await handleUpdateBuildingInspection(req, route.params, supabase);
      case "deleteBuildingInspection": return await handleDeleteBuildingInspection(route.params, supabase);
      case "listBuildingInsurances": return await handleListBuildingInsurances(route.params, supabase);
      case "createBuildingInsurance": return await handleCreateBuildingInsurance(req, route.params, supabase);
      case "updateBuildingInsurance": return await handleUpdateBuildingInsurance(req, route.params, supabase);
      case "deleteBuildingInsurance": return await handleDeleteBuildingInsurance(route.params, supabase);
      case "listInspectionCategories": return await handleListInspectionCategories(url, supabase);
      case "createInspectionCategory": return await handleCreateInspectionCategory(req, supabase);
      case "updateInspectionCategory": return await handleUpdateInspectionCategory(req, route.params, supabase);
      case "deleteInspectionCategory": return await handleDeleteInspectionCategory(route.params, supabase);
      // Insurance attachments + fraction status
      case "listInsuranceClaimAttachments": return await handleListInsuranceClaimAttachments(route.params, supabase);
      case "deleteInsuranceClaimAttachment": return await handleDeleteInsuranceClaimAttachment(route.params, supabase);
      case "listInsuranceFractionStatus": return await handleListInsuranceFractionStatus(url, supabase);
      case "updateInsuranceFractionStatus": return await handleUpdateInsuranceFractionStatus(req, route.params, supabase);
      // Condominium contacts CRUD
      case "createBuildingContact": return await handleCreateBuildingContact(req, route.params, supabase);
      case "updateBuildingContact": return await handleUpdateBuildingContact(req, route.params, supabase);
      case "deleteBuildingContact": return await handleDeleteBuildingContact(route.params, supabase);
      // Observability
      case "listMcpHealthChecks": return await handleListMcpHealthChecks(url, supabase);
      case "listEmailUnsubscribes": return await handleListEmailUnsubscribes(url, supabase);
      case "listAppSettings": return await handleListAppSettings(url, supabase);
      // Deletes em falta
      case "deleteBuilding": return await handleDeleteBuilding(route.params, supabase);
      case "deleteAssistance": return await handleDeleteAssistance(route.params, supabase);
      case "deleteInsuranceClaim": return await handleDeleteInsuranceClaim(route.params, supabase);
      case "deleteSupplier": return await handleDeleteSupplier(route.params, supabase);
      case "deleteFollowUp": return await handleDeleteFollowUp(route.params, supabase);
      // Secure attachment downloads (read-only)
      case "downloadEmailPendencyAttachment": return await handleAttachmentDownload("email_pendency_attachment", url, route.params, supabase);
      case "downloadInsuranceClaimAttachment": return await handleAttachmentDownload("insurance_claim_attachment", url, route.params, supabase);
      case "downloadBuildingDocument": return await handleAttachmentDownload("building_document", url, route.params, supabase);
      case "downloadAssistancePhoto": return await handleAttachmentDownload("assistance_photo", url, route.params, supabase);
      default:
        return errorResponse(404, "Not found", "NOT_FOUND");
    }
  } catch (e) {
    if (e instanceof HttpError) {
      return errorResponse(e.status, e.message, e.code, e.extra);
    }
    console.error("Unhandled error:", maskPII(e instanceof Error ? e.message : String(e)));
    return errorResponse(500, "Internal server error", "INTERNAL_ERROR");
  }
});
