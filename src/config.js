// Configuration for NBFC Demand Notice API
// All sensitive values should be set via environment variables
// Fallback values are provided for local development only
module.exports = {
  // Server Configuration
  server: {
    port: process.env.PORT || 5000,
    environment: process.env.NODE_ENV || 'development'
  },

  // NBFC UAT API Configuration
  nbfc: {
    uatUrl: process.env.NBFC_API_URL || process.env.NBFC_UAT_URL || 'https://api.example.com/api/demandnotice/demand-notice',
    apiKey: process.env.NBFC_API_KEY || 'your_api_key_here',
    timeout: parseInt(process.env.NBFC_TIMEOUT) || 30000
  },

  // JWT Configuration
  jwt: {
    secret: process.env.JWT_SECRET || 'your_jwt_secret_key_here',
    expiresIn: process.env.JWT_EXPIRES_IN || '24h'
  },

  // Google Drive Configuration
  googleDrive: {
    credentialsFile: process.env.GOOGLE_OAUTH_CREDENTIALS || './oauth-credentials.json',
    tokenFile: process.env.GOOGLE_OAUTH_TOKEN || './oauth-token.json',
    folderId: process.env.GOOGLE_DRIVE_FOLDER_ID || 'your_folder_id_here',
    scopes: ['https://www.googleapis.com/auth/drive.file']
  },

  // Template IDs - should be configured via environment variables
  templates: {
    DEMAND_NOTICE: parseInt(process.env.TEMPLATE_DEMAND_NOTICE) || 1,
    ASSET_VERIFICATION_NOTICE: parseInt(process.env.TEMPLATE_ASSET_VERIFICATION) || 2,
    PRE_SALE_NOTICE: parseInt(process.env.TEMPLATE_PRE_SALE) || 3,
    LRN: parseInt(process.env.TEMPLATE_LRN) || 4,
    POST_SALE_NOTICE: parseInt(process.env.TEMPLATE_POST_SALE) || 5
  },

  // File Storage Configuration
  files: {
    uploadDir: './uploads',
    pdfStorageDir: './pdf_storage',
    maxFileSize: 30 * 1024 * 1024, // 30MB
    allowedTypes: ['application/pdf']
  },

  // Rate Limiting
  rateLimit: {
    windowMs: 15 * 60 * 1000, // 15 minutes
    maxRequests: 100
  },

  // PDF Processing
  pdf: {
    refNumberPattern: /Ref\.?\s*No\.?\s*:\s*([A-Z0-9\/\-_.]+)/gi,
    splitOutputDir: './split_pdfs'
  },

  // Courier Files Configuration
  courier: {
    courierDir: './courier'
  }
};

