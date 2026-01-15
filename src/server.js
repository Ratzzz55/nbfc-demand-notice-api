// Load environment variables from .env file
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const multer = require('multer');
const rateLimit = require('express-rate-limit');
const { body, validationResult } = require('express-validator');
const fs = require('fs').promises;
const path = require('path');

// Import custom modules
const config = require('./config');
const authService = require('../services/authService');
const pdfService = require('../services/pdfService');
const nbfcService = require('../services/nbfcService');
const callbackService = require('../services/callbackService');
const googleDriveService = require('../services/googleDriveService');

const app = express();

// Trust proxy - needed for rate limiting when behind a proxy
app.set('trust proxy', 1);

// Security middleware
app.use(helmet());
app.use(cors());

// Rate limiting
const limiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.maxRequests,
  message: 'Too many requests from this IP, please try again later.'
});
app.use(limiter);

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Create required directories
async function createDirectories() {
  try {
    await fs.mkdir(config.files.uploadDir, { recursive: true });
    await fs.mkdir(config.files.pdfStorageDir, { recursive: true });
    await fs.mkdir(config.pdf.splitOutputDir, { recursive: true });
    await fs.mkdir(config.courier.courierDir, { recursive: true });
    console.log('Required directories created/verified');
  } catch (error) {
    console.error('Error creating directories:', error);
  }
}

// Multer configuration for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, config.files.uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: config.files.maxFileSize },
  fileFilter: (req, file, cb) => {
    if (config.files.allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are allowed'), false);
    }
  }
});

// Middleware to verify authentication
const authenticateToken = async (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
      return res.status(401).json({ error: 'Access token required' });
    }

    const decoded = await authService.verifyToken(token);
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(403).json({ error: 'Invalid or expired token' });
  }
};

// Routes

// Authentication endpoint
app.post('/api/auth/login', 
  [
    body('username').notEmpty().withMessage('Username is required'),
    body('password').notEmpty().withMessage('Password is required')
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { username, password } = req.body;
      const result = await authService.authenticate(username, password);
      
      if (result.success) {
        res.json({
          success: true,
          token: result.token,
          message: 'Authentication successful'
        });
      } else {
        res.status(401).json({
          success: false,
          message: 'Invalid credentials'
        });
      }
    } catch (error) {
      console.error('Authentication error:', error);
      res.status(500).json({ error: 'Authentication service error' });
    }
  }
);

// Upload and process PDF endpoint
app.post('/api/upload-pdf', 
  authenticateToken,
  upload.single('pdf'),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No PDF file uploaded' });
      }

      const { templateId, referenceId, vendorName } = req.body;
      
      if (!templateId || !referenceId) {
        return res.status(400).json({ 
          error: 'Template ID and Reference ID are required' 
        });
      }

      // Process PDF and split by reference numbers
      const splitResult = await pdfService.splitPdfByReference(req.file.path);
      
      if (!splitResult.success) {
        return res.status(500).json({ 
          error: 'PDF processing failed', 
          details: splitResult.error 
        });
      }

      // Only include the first document in the documents array
      const responseData = {
        templateId: templateId,
        noticeId: Date.now().toString(),
        referenceId: referenceId,
        vendor_name: vendorName || process.env.VENDOR_NAME || "Your Company Name",
        documents: splitResult.documents.length > 0 ? [splitResult.documents[0]] : [],
        additionalData: {
          date_of_notice: new Date().toLocaleDateString('en-GB'),
          total_splits: splitResult.documents.length,
          original_filename: req.file.originalname
        }
      };

      // Clean up uploaded file
      await fs.unlink(req.file.path).catch(() => {});

      res.json({
        success: true,
        data: responseData,
        message: `PDF split into ${splitResult.documents.length} parts successfully`
      });

    } catch (error) {
      console.error('PDF upload/processing error:', error);
      // Clean up uploaded file on error
      if (req.file) {
        await fs.unlink(req.file.path).catch(() => {});
      }
      res.status(500).json({ error: 'PDF processing failed' });
    }
  }
);

// Split PDF by "Ref. ID: " pattern endpoint
app.post('/api/split', 
  authenticateToken,
  upload.single('file'),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No PDF file uploaded' });
      }

      const { splitPattern } = req.body;
      
      // Process PDF and split by "Ref. ID: " pattern
      const splitResult = await pdfService.splitPdfByRefIdPattern(req.file.path, splitPattern || 'Ref. ID: ');
      
      if (!splitResult.success) {
        return res.status(500).json({ 
          error: 'PDF splitting failed', 
          details: splitResult.error 
        });
      }

      // Clean up uploaded file
      await fs.unlink(req.file.path).catch(() => {});

      res.json({
        success: true,
        splitFiles: splitResult.splitFiles,
        message: `PDF split into ${splitResult.splitFiles.length} parts successfully`
      });

    } catch (error) {
      console.error('PDF splitting error:', error);
      // Clean up uploaded file on error
      if (req.file) {
        await fs.unlink(req.file.path).catch(() => {});
      }
      res.status(500).json({ 
        error: 'PDF splitting failed',
        details: error.message 
      });
    }
  }
);

// Delete split file endpoint
app.delete('/api/split-files/:referenceId', 
  authenticateToken,
  async (req, res) => {
    try {
      const { referenceId } = req.params;
      
      const deleteResult = await pdfService.deleteSplitFile(referenceId);
      
      if (!deleteResult.success) {
        return res.status(500).json({ 
          error: 'Failed to delete split file', 
          details: deleteResult.error 
        });
      }

      res.json({
        success: true,
        message: `Split file with reference ID ${referenceId} deleted successfully`
      });

    } catch (error) {
      console.error('Delete split file error:', error);
      res.status(500).json({ error: 'Failed to delete split file' });
    }
  }
);

// Get all files endpoint
app.get('/api/files', 
  authenticateToken,
  async (req, res) => {
    try {
      const documents = await pdfService.listDocuments();
      
      res.json({
        success: true,
        files: documents
      });

    } catch (error) {
      console.error('Get files error:', error);
      res.status(500).json({ error: 'Failed to fetch files' });
    }
  }
);

// Delete individual file endpoint
app.delete('/api/files/:documentId', 
  authenticateToken,
  async (req, res) => {
    try {
      const { documentId } = req.params;
      
      const deleteResult = await pdfService.deleteDocument(documentId);
      
      if (!deleteResult.success) {
        return res.status(404).json({ 
          error: 'File not found', 
          details: deleteResult.message 
        });
      }

      res.json({
        success: true,
        message: 'File deleted successfully'
      });

    } catch (error) {
      console.error('Delete file error:', error);
      res.status(500).json({ error: 'Failed to delete file' });
    }
  }
);

// Upload file endpoint (for general file uploads)
app.post('/api/upload', 
  authenticateToken,
  upload.single('file'),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
      }

      // For now, return a mock URL - in production, you'd upload to S3/Google Drive
      const mockUrl = `https://storage.example.com/${req.file.filename}`;
      
      res.json({
        success: true,
        url: mockUrl,
        filename: req.file.filename,
        size: req.file.size
      });

    } catch (error) {
      console.error('File upload error:', error);
      // Clean up uploaded file on error
      if (req.file) {
        await fs.unlink(req.file.path).catch(() => {});
      }
      res.status(500).json({ error: 'File upload failed' });
    }
  }
);

// Upload file from local storage to external storage
app.post('/api/upload-file', 
  authenticateToken,
  [
    body('filename').notEmpty().withMessage('Filename is required'),
    body('filepath').notEmpty().withMessage('Filepath is required')
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { filename, filepath } = req.body;
      
      // Check if file exists
      try {
        await fs.access(filepath);
      } catch (error) {
        return res.status(404).json({ error: 'File not found' });
      }

      // Upload to Google Drive
      const uploadResult = await googleDriveService.uploadFile(filepath, filename);
      
      if (!uploadResult.success) {
        return res.status(500).json({ 
          error: 'Failed to upload file to Google Drive',
          details: uploadResult.error 
        });
      }

      console.log(`File uploaded to Google Drive: ${filename} -> ${uploadResult.webViewLink}`);
      
      res.json({
        success: true,
        url: uploadResult.webViewLink,
        fileId: uploadResult.fileId,
        documentId: uploadResult.fileId.substring(0, 6),
        filename: uploadResult.filename,
        message: uploadResult.message
      });

    } catch (error) {
      console.error('File upload error:', error);
      res.status(500).json({ error: 'File upload failed' });
    }
  }
);

// Upload all split PDFs to Google Drive and send notice to NBFC endpoint
app.post('/api/upload-all-and-send', authenticateToken, async (req, res) => {
  try {
    const { templateId, dateOfNotice, includeCourier } = req.body;
    const splitDir = config.pdf.splitOutputDir;
    const files = await fs.readdir(splitDir);
    
    if (!files.length) {
      return res.status(400).json({ success: false, error: 'No files to upload.' });
    }

    // Upload each file and create individual notices
    const notices = [];
    
    for (const filename of files) {
      const filepath = path.join(splitDir, filename);
      const result = await googleDriveService.uploadFile(filepath, filename);
      
      if (!result.success) {
        return res.status(500).json({ 
          success: false, 
          error: `Failed to upload ${filename}: ${result.error}` 
        });
      }

      // Extract reference ID from filename (remove .pdf extension)
      const referenceId = filename.replace('.pdf', '');

      // Base documents array for notice
      const documents = [{
        documentId: Math.random().toString(36).substr(2, 9),
        documentUrl: result.webViewLink,
        documentType: "notice"
      }];

      // If requested, try to attach matching courier file(s) (same referenceId) from courier folders
      if (includeCourier) {
        try {
          const courierFilename = `${referenceId}.pdf`;
          const mainCourierDir = config.courier.courierDir;
          const secondaryCourierDir = path.join(process.cwd(), 'courier 1');
          const possibleCourierDirs = [mainCourierDir, secondaryCourierDir];

          let foundAnyCourier = false;

          // Look in all possible directories and attach all matching courier files
          for (const dir of possibleCourierDirs) {
            const candidatePath = path.join(dir, courierFilename);
            try {
              await fs.access(candidatePath);

              // Upload courier file to Google Drive
              const courierResult = await googleDriveService.uploadFile(candidatePath, courierFilename);

              if (courierResult && courierResult.success) {
                const documentType = dir === secondaryCourierDir ? "courier_receipt_1" : "courier_receipt";

                documents.push({
                  documentId: Math.random().toString(36).substr(2, 9),
                  documentUrl: courierResult.webViewLink,
                  documentType
                });
                foundAnyCourier = true;
              }
            } catch {
              // File not found in this dir, move to next
            }
          }
        } catch (courierErr) {
          // If courier file is missing or any error occurs, continue without failing the main upload
          console.log(`No matching courier file found for referenceId ${referenceId}`);
        }
      }

      // Create notice data for each file
      const noticeData = {
        templateId: templateId,
        noticeId: Date.now().toString() + Math.random().toString(36).substr(2, 5),
        referenceId: referenceId,
        vendor_name: process.env.VENDOR_NAME || "Your Company Name",
        documents,
        additionalData: {
          date_of_notice: dateOfNotice || new Date().toLocaleDateString('en-GB')
        }
      };

      notices.push(noticeData);

      // Send to NBFC endpoint
      const nbfcResult = await nbfcService.sendDemandNotice(noticeData);
      if (!nbfcResult.success) {
        console.error(`Failed to send notice for ${filename}:`, nbfcResult);
      }
    }

    return res.json({ 
      success: true, 
      message: "All files uploaded and notices sent!", 
      notices: notices 
    });

  } catch (err) {
    console.error('Error in upload-all-and-send:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Get all courier files endpoint
app.get('/api/courier-files', 
  authenticateToken,
  async (req, res) => {
    try {
      const courierDir = config.courier.courierDir;
      const files = await fs.readdir(courierDir);
      const pdfFiles = files.filter(file => file.endsWith('.pdf'));
      
      const documents = await Promise.all(
        pdfFiles.map(async (filename) => {
          const filepath = path.join(courierDir, filename);
          const stats = await fs.stat(filepath);
          const documentId = filename.replace('.pdf', '').replace(/[^a-zA-Z0-9]/g, '_');
          
          return {
            documentId: documentId,
            filename: filename,
            filepath: filepath,
            size: stats.size,
            created: stats.birthtime.toISOString(),
            modified: stats.mtime.toISOString()
          };
        })
      );
      
      res.json({
        success: true,
        files: documents
      });

    } catch (error) {
      console.error('Get courier files error:', error);
      res.status(500).json({ error: 'Failed to fetch courier files' });
    }
  }
);

// Upload all courier files to Google Drive and send notice to NBFC endpoint
app.post('/api/upload-all-courier-and-send', authenticateToken, async (req, res) => {
  try {
    const { templateId, dateOfNotice, vendorName } = req.body;
    const courierDir = config.courier.courierDir;
    const files = await fs.readdir(courierDir);
    const pdfFiles = files.filter(file => file.endsWith('.pdf'));
    
    if (!pdfFiles.length) {
      return res.status(400).json({ success: false, error: 'No courier files to upload.' });
    }

    // Upload each file and create individual notices
    const notices = [];
    
    for (const filename of pdfFiles) {
      const filepath = path.join(courierDir, filename);
      const result = await googleDriveService.uploadFile(filepath, filename);
      
      if (!result.success) {
        return res.status(500).json({ 
          success: false, 
          error: `Failed to upload ${filename}: ${result.error}` 
        });
      }

      // Extract reference ID from filename (remove .pdf extension)
      const referenceId = filename.replace('.pdf', '');

      // Create notice data for each file
      const noticeData = {
        templateId: templateId,
        noticeId: `courier-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
        referenceId: referenceId,
        vendor_name: vendorName || process.env.VENDOR_NAME || "Your Company Name",
        documents: [{
          documentId: Math.random().toString(36).substr(2, 9),
          documentUrl: result.webViewLink,
          documentType: "courier_receipt"
        }],
        additionalData: {
          date_of_notice: dateOfNotice || new Date().toLocaleDateString('en-GB')
        }
      };

      notices.push(noticeData);

      // Send to NBFC endpoint
      const nbfcResult = await nbfcService.sendDemandNotice(noticeData);
      if (!nbfcResult.success) {
        console.error(`Failed to send courier notice for ${filename}:`, nbfcResult);
      }
    }

    return res.json({ 
      success: true, 
      message: `All ${pdfFiles.length} courier files uploaded and notices sent!`, 
      notices: notices 
    });

  } catch (err) {
    console.error('Error in upload-all-courier-and-send:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Send notice to NBFC UAT endpoint
app.post('/api/send-notice',
  authenticateToken,
  [
    body('templateId').notEmpty().withMessage('Template ID is required'),
    body('referenceId').notEmpty().withMessage('Reference ID is required'),
    body('documents').isArray().withMessage('Documents array is required')
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const noticeData = req.body;
      
      // Send to NBFC UAT endpoint
      const nbfcResult = await nbfcService.sendDemandNotice(noticeData);
      
      if (nbfcResult.success) {
        // Call callback function if needed
        await callbackService.executeCallback(noticeData, nbfcResult);
        
        res.json({
          success: true,
          data: nbfcResult.data,
          message: 'Notice sent to NBFC successfully'
        });
      } else {
        res.status(500).json({
          success: false,
          error: 'Failed to send notice to NBFC',
          details: nbfcResult.error
        });
      }

    } catch (error) {
      console.error('Send notice error:', error);
      res.status(500).json({ error: 'Failed to send notice' });
    }
  }
);

// Get template information
app.get('/api/templates', authenticateToken, (req, res) => {
  res.json({
    success: true,
    templates: config.templates
  });
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    version: '1.0.0'
  });
});

// Error handling middleware
app.use((error, req, res, next) => {
  console.error('Global error handler:', error);
  
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'File too large' });
    }
  }
  
  res.status(500).json({ error: 'Internal server error' });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// Start server
async function startServer() {
  await createDirectories();
  
  app.listen(config.server.port, () => {
    console.log(`\n🚀 NBFC Demand Notice API Server Started`);
    console.log(`📍 Port: ${config.server.port}`);
    console.log(`🌍 Environment: ${config.server.environment}`);
    console.log(`🔗 NBFC API URL: ${config.nbfc.uatUrl}`);
    console.log(`\n📋 Available Templates:`);
    Object.entries(config.templates).forEach(([name, id]) => {
      console.log(`   ${id} => ${name.replace(/_/g, ' ')}`);
    });
    console.log(`\n✅ Server ready for API integration\n`);
  });
}

startServer().catch(console.error);

