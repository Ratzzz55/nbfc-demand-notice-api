# NBFC Demand Notice Management System

<div align="center">

![Node.js](https://img.shields.io/badge/Node.js-18+-green.svg)
![Express](https://img.shields.io/badge/Express-4.18-blue.svg)
![React](https://img.shields.io/badge/React-18-blue.svg)
![License](https://img.shields.io/badge/License-ISC-yellow.svg)

A comprehensive full-stack application for managing NBFC (Non-Banking Financial Company) demand notices with PDF processing, Google Drive integration, and automated notice delivery.

</div>

## 📋 Table of Contents

- [Features](#-features)
- [Tech Stack](#-tech-stack)
- [Architecture](#-architecture)
- [Installation](#-installation)
- [Configuration](#-configuration)
- [Usage](#-usage)
- [API Documentation](#-api-documentation)
- [Project Structure](#-project-structure)
- [Security](#-security)
- [Contributing](#-contributing)
- [License](#-license)

## ✨ Features

### Core Functionality
- 📄 **PDF Processing**: Intelligent PDF splitting by reference numbers or custom patterns
- ☁️ **Google Drive Integration**: Seamless file upload and management via Google Drive API
- 🔐 **JWT Authentication**: Secure token-based authentication system
- 🔌 **NBFC API Integration**: Automated demand notice delivery to NBFC endpoints
- 📦 **File Management**: Complete CRUD operations for documents and files
- 🚚 **Courier Management**: Handle courier receipts and attachments

### User Interface
- 🎨 **Modern React UI**: Built with Material-UI for a professional look
- 📱 **Responsive Design**: Works seamlessly on desktop and mobile devices
- 🔄 **Real-time Updates**: Live status updates and notifications
- 📊 **File Preview**: View and manage uploaded documents

### Security & Performance
- 🛡️ **Security Middleware**: Helmet, CORS, and rate limiting
- ⚡ **Optimized Performance**: Efficient PDF processing and file handling
- 🔒 **Environment Variables**: Secure credential management
- 📝 **Input Validation**: Comprehensive request validation

## 🛠 Tech Stack

### Backend
- **Runtime**: Node.js 14+
- **Framework**: Express.js 4.18
- **Authentication**: JWT (jsonwebtoken)
- **File Processing**: pdf-lib, pdf-parse
- **Cloud Storage**: Google Drive API (googleapis)
- **Security**: Helmet, CORS, express-rate-limit
- **Validation**: express-validator

### Frontend
- **Framework**: React 18
- **UI Library**: Material-UI (MUI) 5
- **HTTP Client**: Axios
- **Build Tool**: Create React App

## 🏗 Architecture

```
┌─────────────────┐
│   React Client  │
│   (Port 3000)   │
└────────┬────────┘
         │ HTTP/REST
         │
┌────────▼────────┐
│  Express API    │
│  (Port 5000)    │
└────────┬────────┘
         │
    ┌────┴────┐
    │         │
┌───▼───┐ ┌──▼──────┐
│Google │ │  NBFC   │
│Drive  │ │   API   │
└───────┘ └─────────┘
```

## 📦 Installation

### Prerequisites
- Node.js (v14 or higher)
- npm or yarn
- Google Cloud Project with Drive API enabled
- NBFC API credentials (if applicable)

### Step 1: Clone the Repository
```bash
git clone <repository-url>
cd <project-directory>
```

### Step 2: Install Dependencies

**Backend:**
```bash
npm install
```

**Frontend:**
```bash
cd frontend
npm install
cd ..
```

### Step 3: Environment Configuration

1. Copy the example environment file:
```bash
cp .env.example .env
```

2. Edit `.env` and configure your credentials:
```env
# Server Configuration
PORT=5000
NODE_ENV=development

# NBFC API Configuration
NBFC_API_URL=https://api.example.com/api/demandnotice/demand-notice
NBFC_API_KEY=your_api_key_here

# JWT Configuration
JWT_SECRET=your_strong_secret_key_here

# Google Drive Configuration
GOOGLE_DRIVE_FOLDER_ID=your_folder_id_here
```

### Step 4: Google OAuth Setup

1. Create a Google Cloud Project
2. Enable Google Drive API
3. Create OAuth 2.0 credentials (Desktop application)
4. Download credentials as `oauth-credentials.json`
5. Run the setup script:
```bash
node scripts/setup-oauth.js
```

### Step 5: Start the Application

**Start Backend:**
```bash
npm start
```

**Start Frontend** (in a new terminal):
```bash
cd frontend
npm start
```

The application will be available at:
- Frontend: http://localhost:3000
- Backend API: http://localhost:5000

## ⚙️ Configuration

### Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `PORT` | Server port | No (default: 5000) |
| `NODE_ENV` | Environment mode | No (default: development) |
| `NBFC_API_URL` | NBFC API endpoint | Yes |
| `NBFC_API_KEY` | NBFC API key | Yes |
| `JWT_SECRET` | JWT signing secret | Yes |
| `GOOGLE_DRIVE_FOLDER_ID` | Google Drive folder ID | Yes |
| `VENDOR_NAME` | Default vendor name | No |

See `.env.example` for complete configuration options.

## 🚀 Usage

### Authentication
1. Navigate to the login page
2. Use default credentials:
   - Username: `nbfc_user` / Password: `nbfc_password123`
   - Username: `admin` / Password: `admin123`

### PDF Splitting
1. Go to "Split a File" from the main menu
2. Upload a PDF file
3. The system will automatically detect and split by "Ref. ID:" patterns
4. Review and manage split files

### File Management
1. Access "Manage Files" from the main menu
2. View all uploaded files
3. Upload files to Google Drive
4. Send notices to NBFC API

### Courier Files
1. Place courier PDF files in the `courier/` directory
2. Use the courier file manager to upload and send notices

## 📚 API Documentation

### Authentication Endpoints

#### `POST /api/auth/login`
Authenticate user and receive JWT token.

**Request:**
```json
{
  "username": "nbfc_user",
  "password": "nbfc_password123"
}
```

**Response:**
```json
{
  "success": true,
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "message": "Authentication successful"
}
```

### File Operations

#### `GET /api/files`
List all files (requires authentication)

#### `POST /api/upload`
Upload a file (requires authentication)

#### `POST /api/upload-file`
Upload file from local storage to Google Drive (requires authentication)

#### `DELETE /api/files/:documentId`
Delete a file (requires authentication)

### PDF Operations

#### `POST /api/split`
Split PDF by reference pattern (requires authentication)

**Request:**
- `file`: PDF file (multipart/form-data)
- `splitPattern`: Pattern to split by (optional, default: "Ref. ID: ")

#### `POST /api/upload-pdf`
Upload and process PDF (requires authentication)

### Notice Operations

#### `POST /api/send-notice`
Send notice to NBFC (requires authentication)

**Request:**
```json
{
  "templateId": "255",
  "noticeId": "NOTICE-001",
  "referenceId": "REF-001",
  "vendor_name": "Your Company",
  "documents": [
    {
      "documentId": "DOC001",
      "documentUrl": "https://drive.google.com/...",
      "documentType": "notice"
    }
  ]
}
```

#### `POST /api/upload-all-and-send`
Upload all split PDFs and send notices (requires authentication)

#### `GET /api/templates`
Get available template IDs (requires authentication)

### Health Check

#### `GET /api/health`
Server health status (no authentication required)

## 📁 Project Structure

```
.
├── src/
│   ├── server.js              # Main Express server
│   └── config.js               # Application configuration
├── services/                   # Business logic services
│   ├── authService.js         # Authentication service
│   ├── nbfcService.js         # NBFC API integration
│   ├── pdfService.js          # PDF processing
│   ├── googleDriveService.js  # Google Drive operations
│   └── callbackService.js     # Callback handling
├── scripts/                    # Utility scripts
│   └── setup-oauth.js         # OAuth setup script
├── frontend/                   # React frontend application
│   ├── public/                # Static assets
│   └── src/
│       ├── App.js             # Main App component
│       └── components/        # React components
│           ├── Login.js
│           ├── MainMenu.js
│           ├── FileManager.js
│           ├── SplitFile.js
│           └── ...
├── docs/                       # Documentation
├── examples/                   # Example files
│   ├── notices.json.example
│   └── postman-collection.json
├── .env.example               # Environment variables template
├── .gitignore                 # Git ignore rules
├── package.json               # Backend dependencies
└── README.md                  # This file
```

## 🔒 Security

### Best Practices
- ✅ Never commit `.env` files or credentials
- ✅ Use strong JWT secrets in production
- ✅ Rotate API keys regularly
- ✅ Implement proper error handling
- ✅ Validate all user inputs
- ✅ Use HTTPS in production
- ✅ Keep dependencies updated

### Protected Files
The following files are excluded from version control:
- `.env` - Environment variables
- `oauth-credentials.json` - Google OAuth credentials
- `oauth-token.json` - OAuth tokens
- `uploads/` - Uploaded files
- `pdf_storage/` - PDF storage
- `split_pdfs/` - Split PDF files

## 🤝 Contributing

Contributions are welcome! Please follow these steps:

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the ISC License.

## 👤 Author

Your Name

---

<div align="center">

**Built with ❤️ using Node.js, Express, and React**

[Report Bug](https://github.com/yourusername/repo/issues) · [Request Feature](https://github.com/yourusername/repo/issues)

</div>

