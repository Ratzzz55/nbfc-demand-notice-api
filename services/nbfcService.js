const axios = require('axios');
const config = require('../src/config');

class NBFCService {
  constructor() {
    this.baseURL = config.nbfc.uatUrl;
    this.timeout = config.nbfc.timeout;
    this.authToken = null;
    this.tokenExpiry = null;
  }

  async authenticate() {
    try {
      console.log('Authenticating with NBFC Production API...');

      this.authHeaders = {
        'Content-Type': 'application/json',
        'X-API-Key': config.nbfc.apiKey,
        'User-Agent': process.env.APP_USER_AGENT || 'NBFC-Integration/1.0'
      };

      console.log('NBFC authentication headers prepared');
      return { success: true };

    } catch (error) {
      console.error('NBFC authentication error:', error);
      return { 
        success: false, 
        error: error.message 
      };
    }
  }

  async sendDemandNotice(noticeData) {
    try {
      console.log('Sending demand notice to NBFC Production:', this.baseURL);

      if (!this.authHeaders) {
        await this.authenticate();
      }

      const payload = this.formatNoticePayload(noticeData);

      console.log('Sending payload to NBFC:', JSON.stringify(payload, null, 2));

      const response = await axios.post(this.baseURL, payload, {
        headers: this.authHeaders,
        timeout: this.timeout,
        validateStatus: (status) => {
          return status < 500;
        }
      });

      console.log('NBFC Response Status:', response.status);
      console.log('NBFC Response Data:', response.data);

      if (response.status >= 200 && response.status < 300) {
        return {
          success: true,
          data: response.data,
          status: response.status,
          message: 'Demand notice sent successfully'
        };
      } else {
        return {
          success: false,
          error: `API call failed with status ${response.status}`,
          data: response.data,
          status: response.status
        };
      }

    } catch (error) {
      console.error('NBFC API call error:', error);

      if (error.response) {
        return {
          success: false,
          error: `Server error: ${error.response.status}`,
          data: error.response.data,
          status: error.response.status
        };
      } else if (error.request) {
        return {
          success: false,
          error: 'Network error - could not reach NBFC API',
          details: error.message
        };
      } else {
        return {
          success: false,
          error: 'Request preparation error',
          details: error.message
        };
      }
    }
  }

  formatNoticePayload(noticeData) {
    return {
      templateId: noticeData.templateId || noticeData.template_id,
      noticeId: noticeData.noticeId || Date.now().toString(),
      referenceId: noticeData.referenceId || noticeData.reference_id,
      vendor_name: noticeData.vendor_name || process.env.VENDOR_NAME || "Your Company Name",
      documents: noticeData.documents || [],
      additionalData: {
        date_of_notice: noticeData.additionalData?.date_of_notice || new Date().toLocaleDateString('en-GB'),
        ...noticeData.additionalData
      }
    };
  }

  async testConnection() {
    try {
      console.log('Testing connection to NBFC UAT API...');

      const testPayload = {
        templateId: "255",
        noticeId: "TEST-" + Date.now(),
        referenceId: "TEST-REF-001",
        vendor_name: process.env.VENDOR_NAME || "Your Company Name - Test",
        documents: [
          {
            documentId: "TEST-DOC-001",
            documentUrl: "https://example.com/test-document.pdf",
            documentType: "notice"
          }
        ],
        additionalData: {
          date_of_notice: new Date().toLocaleDateString('en-GB'),
          test_mode: true
        }
      };

      const result = await this.sendDemandNotice(testPayload);
      
      console.log('Connection test result:', result);
      return result;

    } catch (error) {
      console.error('Connection test error:', error);
      return {
        success: false,
        error: 'Connection test failed',
        details: error.message
      };
    }
  }

  async getTemplateInfo(templateId) {
    const templateMap = {
      '224': 'Demand Notice',
      '272': 'Asset Verification Notice',
      '233': 'Pre Sale Notice',
      '255': 'LRN',
      '226': 'Post Sale Notice'
    };

    return {
      templateId: templateId,
      templateName: templateMap[templateId] || 'Unknown Template',
      isValid: templateMap.hasOwnProperty(templateId)
    };
  }

  async validatePayload(noticeData) {
    const errors = [];

    if (!noticeData.templateId) {
      errors.push('templateId is required');
    }

    if (!noticeData.referenceId) {
      errors.push('referenceId is required');
    }

    if (!noticeData.documents || !Array.isArray(noticeData.documents)) {
      errors.push('documents array is required');
    } else if (noticeData.documents.length === 0) {
      errors.push('at least one document is required');
    }

    const templateInfo = await this.getTemplateInfo(noticeData.templateId);
    if (!templateInfo.isValid) {
      errors.push(`Invalid templateId: ${noticeData.templateId}`);
    }

    if (noticeData.documents) {
      noticeData.documents.forEach((doc, index) => {
        if (!doc.documentId) {
          errors.push(`documents[${index}].documentId is required`);
        }
        if (!doc.documentUrl) {
          errors.push(`documents[${index}].documentUrl is required`);
        }
        if (!doc.documentType) {
          errors.push(`documents[${index}].documentType is required`);
        }
      });
    }

    return {
      isValid: errors.length === 0,
      errors: errors
    };
  }

  async retryRequest(noticeData, maxRetries = 3) {
    let lastError;
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      console.log(`Attempt ${attempt} of ${maxRetries} to send notice`);
      
      try {
        const result = await this.sendDemandNotice(noticeData);
        
        if (result.success) {
          console.log(`Successfully sent notice on attempt ${attempt}`);
          return result;
        }
        
        lastError = result;
        
        if (attempt < maxRetries) {
          const delay = Math.pow(2, attempt) * 1000;
          console.log(`Waiting ${delay}ms before retry...`);
          await new Promise(resolve => setTimeout(resolve, delay));
        }
        
      } catch (error) {
        lastError = { success: false, error: error.message };
        
        if (attempt < maxRetries) {
          const delay = Math.pow(2, attempt) * 1000;
          console.log(`Error on attempt ${attempt}, waiting ${delay}ms...`);
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    }
    
    console.log(`All ${maxRetries} attempts failed`);
    return lastError;
  }
}

module.exports = new NBFCService();

