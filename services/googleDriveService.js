const { google } = require('googleapis');
const fs = require('fs').promises;
const path = require('path');
const config = require('../src/config');

class GoogleDriveService {
  constructor() {
    this.drive = null;
    this.folderId = config.googleDrive.folderId;
    this.oauth2Client = null;
  }

  async initialize() {
    try {
      const credentialsPath = config.googleDrive.credentialsFile;
      const tokenPath = config.googleDrive.tokenFile;
      
      let credentials;
      let token;
      
      try {
        credentials = JSON.parse(await fs.readFile(credentialsPath, 'utf8'));
        token = JSON.parse(await fs.readFile(tokenPath, 'utf8'));
      } catch (error) {
        console.error('OAuth2 credentials not found. Please set up OAuth2 authentication.');
        console.error('You need to:');
        console.error('1. Create OAuth2 credentials in Google Cloud Console');
        console.error('2. Download the credentials as oauth-credentials.json');
        console.error('3. Run the OAuth2 setup script');
        throw new Error('OAuth2 credentials not configured');
      }

      this.oauth2Client = new google.auth.OAuth2(
        credentials.installed.client_id,
        credentials.installed.client_secret,
        credentials.installed.redirect_uris[0]
      );

      this.oauth2Client.setCredentials(token);

      this.drive = google.drive({ version: 'v3', auth: this.oauth2Client });
      console.log('✅ Google Drive service initialized with OAuth2');
      
      if (this.folderId) {
        try {
          await this.drive.files.get({
            fileId: this.folderId
          });
          console.log(`✅ Connected to Google Drive folder: ${this.folderId}`);
        } catch (error) {
          console.warn(`⚠️  Warning: Could not access folder ${this.folderId}. Files will be uploaded to root folder.`);
          this.folderId = null;
        }
      } else {
        console.log('📁 Files will be uploaded to Google Drive root folder');
      }
    } catch (error) {
      console.error('Failed to initialize Google Drive service:', error);
      throw error;
    }
  }

  async uploadFile(filePath, filename) {
    try {
      if (!this.drive) {
        await this.initialize();
      }

      console.log(`Uploading file: ${filename} from ${filePath}`);
      if (this.folderId) {
        console.log(`📁 Uploading to folder: ${this.folderId}`);
      }

      const fileBuffer = await fs.readFile(filePath);
      
      const fileMetadata = {
        name: filename,
        parents: this.folderId ? [this.folderId] : undefined
      };

      const { Readable } = require('stream');
      const stream = new Readable();
      stream.push(fileBuffer);
      stream.push(null);

      const response = await this.drive.files.create({
        requestBody: fileMetadata,
        media: {
          mimeType: 'application/pdf',
          body: stream
        },
        fields: 'id, name, webViewLink, webContentLink'
      });

      const uploadedFile = response.data;
      console.log(`File uploaded successfully: ${uploadedFile.name} (ID: ${uploadedFile.id})`);

      try {
        await this.drive.permissions.create({
          fileId: uploadedFile.id,
          requestBody: {
            role: 'reader',
            type: 'anyone'
          }
        });
        console.log(`✅ Made ${uploadedFile.name} accessible to anyone with link`);
      } catch (permissionError) {
        console.warn(`⚠️  Could not set permissions for ${uploadedFile.name}:`, permissionError.message);
      }

      return {
        success: true,
        fileId: uploadedFile.id,
        filename: uploadedFile.name,
        webViewLink: uploadedFile.webViewLink,
        webContentLink: uploadedFile.webContentLink,
        message: 'File uploaded to Google Drive successfully'
      };

    } catch (error) {
      console.error('Google Drive upload error:', error);
      
      let errorMessage = 'Failed to upload file to Google Drive';
      if (error.code === 403) {
        errorMessage = 'Access denied. Please check if the OAuth2 token is valid and has the required permissions.';
      } else if (error.code === 404) {
        errorMessage = 'Folder not found. Please check if the folder ID is correct.';
      }
      
      return {
        success: false,
        error: error.message,
        message: errorMessage
      };
    }
  }

  async getDriveId(folderId) {
    try {
      const response = await this.drive.files.get({
        fileId: folderId,
        fields: 'driveId',
        supportsAllDrives: true
      });
      return response.data.driveId;
    } catch (error) {
      console.warn('Could not get drive ID, proceeding without it');
      return undefined;
    }
  }

  async uploadMultipleFiles(files) {
    try {
      if (!this.drive) {
        await this.initialize();
      }

      const results = [];
      
      for (const file of files) {
        const result = await this.uploadFile(file.filepath, file.filename);
        results.push({
          filename: file.filename,
          ...result
        });
      }

      return {
        success: true,
        results: results,
        message: `Uploaded ${results.filter(r => r.success).length} files to Google Drive`
      };

    } catch (error) {
      console.error('Multiple files upload error:', error);
      return {
        success: false,
        error: error.message,
        message: 'Failed to upload multiple files to Google Drive'
      };
    }
  }

  async deleteFile(fileId) {
    try {
      if (!this.drive) {
        await this.initialize();
      }

      await this.drive.files.delete({
        fileId: fileId
      });

      return {
        success: true,
        message: 'File deleted from Google Drive successfully'
      };

    } catch (error) {
      console.error('Google Drive delete error:', error);
      return {
        success: false,
        error: error.message,
        message: 'Failed to delete file from Google Drive'
      };
    }
  }

  async listFiles() {
    try {
      if (!this.drive) {
        await this.initialize();
      }

      const response = await this.drive.files.list({
        pageSize: 100,
        fields: 'files(id, name, size, createdTime, webViewLink)',
        q: this.folderId ? `'${this.folderId}' in parents` : undefined
      });

      return {
        success: true,
        files: response.data.files || []
      };

    } catch (error) {
      console.error('Google Drive list files error:', error);
      return {
        success: false,
        error: error.message,
        message: 'Failed to list files from Google Drive'
      };
    }
  }
}

module.exports = new GoogleDriveService();

