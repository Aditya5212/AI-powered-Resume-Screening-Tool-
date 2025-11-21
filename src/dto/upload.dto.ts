/**
 * DTOs (Data Transfer Objects) for upload and document processing endpoints
 */

// Upload Resume Request (query parameters and body)
export interface UploadResumeRequestQuery extends Record<string, string | undefined> {
  threadId?: string | undefined;
}

export interface UploadResumeRequestBody {
  threadId?: string | undefined;
}

// Upload Job Description Request (query parameters and body)
export interface UploadJobDescriptionRequestQuery extends Record<string, string | undefined> {
  threadId?: string | undefined;
}

export interface UploadJobDescriptionRequestBody {
  threadId?: string | undefined;
}

// Document Processing Result
export interface DocumentProcessingResult {
  chunksCount: number;
  vectorsStored: number;
  indexName: string;
  threadId: string;
}

// Upload Response (for both resume and job description)
export interface UploadResponse {
  message: string;
  originalFilename: string;
  savedFilename: string;
  savedPath: string;
  size: number;
  mimetype: string;
  processing: DocumentProcessingResult;
}

// Query Documents Request (query parameters)
export interface QueryDocumentsRequest {
  threadId: string;
  query: string;
  documentType?: "resume" | "job-description";
  topK?: number;
}

// Query Result Item
export interface QueryResultItem {
  id: string;
  score: number;
  metadata: {
    threadId: string;
    documentType: "resume" | "job-description";
    chunkIndex: number;
    chunkText: string;
    originalFilename: string;
    uploadedAt: string;
    [key: string]: any;
  };
  text: string;
}

// Query Documents Response
export interface QueryDocumentsResponse {
  message: string;
  threadId: string;
  query: string;
  documentType: "resume" | "job-description" | "all";
  topK: number;
  resultsCount: number;
  results: QueryResultItem[];
}

// Delete Documents Request (path and query parameters)
export interface DeleteDocumentsRequest {
  threadId: string;
  documentType?: "resume" | "job-description";
}

// Delete Documents Response
export interface DeleteDocumentsResponse {
  message: string;
  threadId: string;
  documentType: "resume" | "job-description" | "all";
}

// Error Response
export interface ErrorResponse {
  message: string;
  error?: string | undefined;
  hint?: string | undefined;
  stack?: string | undefined;
}

