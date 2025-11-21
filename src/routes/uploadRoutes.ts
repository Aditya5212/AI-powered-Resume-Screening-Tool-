import express from 'express';
import { uploadResume, uploadJobDescription } from '../utils/fileUpload.js';
import { processAndStoreDocument, queryDocumentsByThread, deleteDocumentsByThread } from '../services/documentProcessor.js';
import type {
  UploadResumeRequestQuery,
  UploadResumeRequestBody,
  UploadJobDescriptionRequestQuery,
  UploadJobDescriptionRequestBody,
  UploadResponse,
  QueryDocumentsRequest,
  QueryDocumentsResponse,
  DeleteDocumentsRequest,
  DeleteDocumentsResponse,
  ErrorResponse,
} from '../dto/upload.dto.js';

const router = express.Router();

// Error handling middleware for multer
const handleMulterError = (err: any, req: express.Request, res: express.Response<ErrorResponse>, next: express.NextFunction): void => {
  if (err) {
    if (err instanceof Error) {
      res.status(400).json({ message: err.message });
      return;
    }
    res.status(400).json({ message: 'File upload error', error: err.message || err });
    return;
  }
  next();
};

// Upload resume endpoint
router.post('/resume', uploadResume.single('file'), handleMulterError, async (req: express.Request, res: express.Response<UploadResponse | ErrorResponse>) => {
  try {
    if (!req.file) {
      return res.status(400).json({ 
        message: 'No file uploaded',
        hint: 'In Postman: Use Body > form-data (NOT binary), add key "file" as File type'
      } satisfies ErrorResponse);
    }

    // Type-safe request parameters using DTOs
    const requestQuery: UploadResumeRequestQuery = {
      threadId: req.query.threadId ? (req.query.threadId as string) : undefined,
    };
    const requestBody: UploadResumeRequestBody = {
      threadId: req.body.threadId ? (req.body.threadId as string) : undefined,
    };

    // Get threadId from query parameter or request body
    const threadId = requestQuery.threadId || requestBody.threadId;
    if (!threadId) {
      return res.status(400).json({ 
        message: 'threadId is required',
        hint: 'Provide threadId as query parameter (?threadId=xxx) or in request body'
      } satisfies ErrorResponse);
    }

    // File is saved to disk, get the saved path
    const savedFilePath = req.file.path;

    // Process document: extract text, chunk, embed, and store in vector DB
    const processingResult = await processAndStoreDocument(
      savedFilePath,
      req.file.mimetype,
      threadId,
      "resume",
      {
        filename: req.file.originalname,
        savedFilename: req.file.filename,
        size: req.file.size,
      }
    );

    // Respond with success and processing info
    const response: UploadResponse = {
      message: 'Resume uploaded, processed, and stored successfully',
      originalFilename: req.file.originalname,
      savedFilename: req.file.filename,
      savedPath: savedFilePath,
      size: req.file.size,
      mimetype: req.file.mimetype,
      processing: {
        chunksCount: processingResult.chunksCount,
        vectorsStored: processingResult.vectorsStored,
        indexName: processingResult.indexName,
        threadId,
      }
    };
    res.json(response);
  } catch (error) {
    res.status(500).json({ 
      message: 'Error processing file', 
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined
    } satisfies ErrorResponse);
  }
});

// Upload job description endpoint
router.post('/job-description', uploadJobDescription.single('file'), handleMulterError, async (req: express.Request, res: express.Response<UploadResponse | ErrorResponse>) => {
  try {
    if (!req.file) {
      return res.status(400).json({ 
        message: 'No file uploaded',
        hint: 'In Postman: Use Body > form-data (NOT binary), add key "file" as File type'
      } satisfies ErrorResponse);
    }

    // Type-safe request parameters using DTOs
    const requestQuery: UploadJobDescriptionRequestQuery = {
      threadId: req.query.threadId ? (req.query.threadId as string) : undefined,
    };
    const requestBody: UploadJobDescriptionRequestBody = {
      threadId: req.body.threadId ? (req.body.threadId as string) : undefined,
    };

    // Get threadId from query parameter or request body
    const threadId = requestQuery.threadId || requestBody.threadId;
    if (!threadId) {
      return res.status(400).json({ 
        message: 'threadId is required',
        hint: 'Provide threadId as query parameter (?threadId=xxx) or in request body'
      } satisfies ErrorResponse);
    }

    // File is saved to disk, get the saved path
    const savedFilePath = req.file.path;

    // Process document: extract text, chunk, embed, and store in vector DB
    const processingResult = await processAndStoreDocument(
      savedFilePath,
      req.file.mimetype,
      threadId,
      "job-description",
      {
        filename: req.file.originalname,
        savedFilename: req.file.filename,
        size: req.file.size,
      }
    );

    const response: UploadResponse = {
      message: 'Job description uploaded, processed, and stored successfully',
      originalFilename: req.file.originalname,
      savedFilename: req.file.filename,
      savedPath: savedFilePath,
      size: req.file.size,
      mimetype: req.file.mimetype,
      processing: {
        chunksCount: processingResult.chunksCount,
        vectorsStored: processingResult.vectorsStored,
        indexName: processingResult.indexName,
        threadId,
      }
    };
    res.json(response);
  } catch (error) {
    res.status(500).json({ 
      message: 'Error processing file', 
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined
    } satisfies ErrorResponse);
  }
});

// Query documents by thread endpoint
router.get('/query', async (req: express.Request<{}, QueryDocumentsResponse | ErrorResponse, {}, QueryDocumentsRequest>, res: express.Response<QueryDocumentsResponse | ErrorResponse>) => {
  try {
    const threadId = req.query.threadId as string;
    const queryText = req.query.query as string;
    const documentType = req.query.documentType as "resume" | "job-description" | undefined;
    const topKParam = req.query.topK;
    const topK = topKParam ? (typeof topKParam === 'string' ? parseInt(topKParam, 10) : topKParam) : 5;

    if (!threadId) {
      return res.status(400).json({ 
        message: 'threadId is required',
        hint: 'Provide threadId as query parameter (?threadId=xxx)'
      } satisfies ErrorResponse);
    }

    if (!queryText) {
      return res.status(400).json({ 
        message: 'query is required',
        hint: 'Provide query text as query parameter (?query=your search text)'
      } satisfies ErrorResponse);
    }

    const results = await queryDocumentsByThread(threadId, queryText, documentType, topK);

    const response: QueryDocumentsResponse = {
      message: 'Query completed successfully',
      threadId,
      query: queryText,
      documentType: documentType || 'all',
      topK,
      resultsCount: results.length,
      results,
    };
    res.json(response);
  } catch (error) {
    res.status(500).json({ 
      message: 'Error querying documents', 
      error: error instanceof Error ? error.message : String(error)
    } satisfies ErrorResponse);
  }
});

// Delete documents by thread endpoint (cleanup)
router.delete('/thread/:threadId', async (req: express.Request<DeleteDocumentsRequest, DeleteDocumentsResponse | ErrorResponse, {}, { documentType?: "resume" | "job-description" }>, res: express.Response<DeleteDocumentsResponse | ErrorResponse>) => {
  try {
    const threadId = req.params.threadId;
    const documentType = req.query.documentType as "resume" | "job-description" | undefined;

    if (!threadId) {
      return res.status(400).json({ 
        message: 'threadId is required'
      } satisfies ErrorResponse);
    }

    await deleteDocumentsByThread(threadId, documentType);

    const response: DeleteDocumentsResponse = {
      message: 'Documents deleted successfully',
      threadId,
      documentType: documentType || 'all',
    };
    res.json(response);
  } catch (error) {
    res.status(500).json({ 
      message: 'Error deleting documents', 
      error: error instanceof Error ? error.message : String(error)
    } satisfies ErrorResponse);
  }
});

export default router;

