import { z } from "zod";
import { PAYLOAD_LIMITS } from "./constants";

/** Zod schema for supported crisis scenario domain hints. */
export const ScenarioHintSchema = z.enum([
  "AUTO",
  "MEDICAL",
  "DISASTER",
  "CIVIC",
  "CAREGIVING",
]);

export type ScenarioHint = z.infer<typeof ScenarioHintSchema>;

export const MediaMetadataSchema = z.object({
  mimeType: z.string().min(1).max(100),
  fileName: z.string().min(1).max(255),
  sizeBytes: z.number().int().positive().max(PAYLOAD_LIMITS.MAX_UPLOAD_BYTES),
});

export type MediaMetadata = z.infer<typeof MediaMetadataSchema>;

/** Zod schema validating incoming /api/analyze requests. */
export const AnalyzeRequestSchema = z
  .object({
    textInput: z
      .string()
      .trim()
      .max(
        PAYLOAD_LIMITS.MAX_TEXT_INPUT_CHARS,
        "Text input must not exceed 12,000 characters."
      )
      .optional(),
    locationQuery: z
      .string()
      .trim()
      .max(
        PAYLOAD_LIMITS.MAX_LOCATION_QUERY_CHARS,
        "Location query must not exceed 120 characters."
      )
      .optional(),
    includeLiveWeather: z.boolean().optional().default(false),
    scenarioHint: ScenarioHintSchema.optional().default("AUTO"),
    media: MediaMetadataSchema.optional(),
  })
  .superRefine((data, ctx) => {
    const hasText = Boolean(data.textInput && data.textInput.trim().length > 0);
    const hasMedia = Boolean(data.media);

    if (!hasText && !hasMedia) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Provide either textInput or an uploaded audio/image file.",
        path: ["textInput"],
      });
    }
  });

export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;

export const DomainSchema = z.enum([
  "MEDICAL",
  "DISASTER",
  "CIVIC_EMERGENCY",
  "CAREGIVING",
  "GENERAL_CRISIS",
]);

export type CrisisDomain = z.infer<typeof DomainSchema>;

export const SeveritySchema = z.enum(["CRITICAL", "HIGH", "MODERATE", "LOW"]);

export type SeverityLevel = z.infer<typeof SeveritySchema>;

export const ExtractedEntitySchema = z.object({
  category: z.string().min(1).max(80),
  label: z.string().min(1).max(120),
  value: z.string().min(1).max(500),
  critical: z.boolean(),
});

export type ExtractedEntity = z.infer<typeof ExtractedEntitySchema>;

export const ActionChecklistItemSchema = z.object({
  id: z.string().min(1).max(64),
  stepNumber: z.number().int().min(1),
  title: z.string().min(1).max(160),
  instruction: z.string().min(1).max(1000),
  timeframe: z.string().min(1).max(80),
  priority: z.enum(["IMMEDIATE", "URGENT", "STANDARD"]),
  requiresHumanConfirm: z.boolean(),
});

export type ActionChecklistItem = z.infer<typeof ActionChecklistItemSchema>;

export const DispatchFormSchema = z.object({
  formType: z.string().min(1).max(120),
  subjectNameOrGroup: z.string().min(1).max(160),
  location: z.string().min(1).max(200),
  primaryRisk: z.string().min(1).max(300),
  keyObservations: z.array(z.string().min(1).max(300)).max(20),
  requestedResources: z.array(z.string().min(1).max(200)).max(20),
  recommendedHotline: z.string().min(1).max(120),
});

export type DispatchForm = z.infer<typeof DispatchFormSchema>;

export const ClaimCheckSchema = z.object({
  claim: z.string().min(1).max(400),
  verdict: z.enum(["SUPPORTED", "CAUTION", "UNVERIFIED"]),
  note: z.string().min(1).max(500),
});

export type ClaimCheck = z.infer<typeof ClaimCheckSchema>;

export const GroundedSourceSchema = z.object({
  title: z.string().min(1).max(240),
  uri: z.string().url().max(1000),
});

export type GroundedSource = z.infer<typeof GroundedSourceSchema>;

export const VerificationStatusSchema = z.enum([
  "VERIFIED",
  "VERIFIED_WITH_CAUTIONS",
  "NEEDS_HUMAN_REVIEW",
]);

export type VerificationStatus = z.infer<typeof VerificationStatusSchema>;

export const VerificationSchema = z.object({
  status: VerificationStatusSchema,
  confidenceScore: z.number().min(0).max(100),
  verificationSummary: z.string().min(1).max(1200),
  claimChecks: z.array(ClaimCheckSchema).max(20),
  safetyFlags: z.array(z.string().min(1).max(400)).max(20),
  groundedSources: z.array(GroundedSourceSchema).max(15),
  safetyDisclaimer: z.string().min(1).max(600),
});

export type VerificationResult = z.infer<typeof VerificationSchema>;

export const HazardLevelSchema = z.enum(["NORMAL", "ADVISORY", "SEVERE"]);

export type HazardLevel = z.infer<typeof HazardLevelSchema>;

export const LiveContextSchema = z.object({
  locationName: z.string().min(1).max(180),
  temperatureC: z.number(),
  windKph: z.number().min(0),
  weatherSummary: z.string().min(1).max(200),
  hazardLevel: HazardLevelSchema,
  fetchedAt: z.string().datetime(),
});

export type LiveContext = z.infer<typeof LiveContextSchema>;

export const LifeBridgeOutputSchema = z.object({
  incidentId: z.string().min(1).max(64),
  generatedAt: z.string().datetime(),
  domain: DomainSchema,
  severity: SeveritySchema,
  urgencyScore: z.number().min(0).max(100),
  headline: z.string().min(1).max(200),
  executiveSummary: z.string().min(1).max(2000),
  detectedInputs: z.array(z.string().min(1).max(100)).min(1).max(10),
  extractedEntities: z.array(ExtractedEntitySchema).max(40),
  actionChecklist: z.array(ActionChecklistItemSchema).min(1).max(20),
  dispatchForm: DispatchFormSchema,
  verification: VerificationSchema,
  liveContext: LiveContextSchema.nullable().optional(),
});

export type LifeBridgeOutput = z.infer<typeof LifeBridgeOutputSchema>;

export const Stage1DraftSchema = z.object({
  domain: DomainSchema,
  severity: SeveritySchema,
  urgencyScore: z.number().min(0).max(100),
  headline: z.string().min(1).max(200),
  executiveSummary: z.string().min(1).max(2000),
  extractedEntities: z.array(ExtractedEntitySchema).max(40),
  actionChecklist: z.array(ActionChecklistItemSchema).min(1).max(20),
  dispatchForm: DispatchFormSchema,
});

export type Stage1Draft = z.infer<typeof Stage1DraftSchema>;

export const Stage2DraftSchema = z.object({
  status: VerificationStatusSchema,
  confidenceScore: z.number().min(0).max(100),
  verificationSummary: z.string().min(1).max(1200),
  claimChecks: z.array(ClaimCheckSchema).max(20),
  safetyFlags: z.array(z.string().min(1).max(400)).max(20),
  safetyDisclaimer: z.string().min(1).max(600),
});

export type Stage2Draft = z.infer<typeof Stage2DraftSchema>;
