const fs = require('fs').promises;
const path = require('path');
const config = require('../src/config');

class CallbackService {
  constructor() {
    this.callbackHistory = [];
    this.maxHistorySize = 1000;
  }

  async executeCallback(noticeData, nbfcResponse) {
    try {
      console.log('Executing callback function...');

      const callbackData = {
        timestamp: new Date().toISOString(),
        noticeId: noticeData.noticeId,
        referenceId: noticeData.referenceId,
        templateId: noticeData.templateId,
        status: nbfcResponse.success ? 'SUCCESS' : 'FAILED',
        nbfcResponse: {
          status: nbfcResponse.status,
          message: nbfcResponse.message || nbfcResponse.error,
          data: nbfcResponse.data
        },
        originalNoticeData: noticeData
      };

      await this.logCallback(callbackData);

      if (nbfcResponse.success) {
        await this.onSuccessCallback(callbackData);
      } else {
        await this.onFailureCallback(callbackData);
      }

      this.addToHistory(callbackData);

      console.log('Callback function executed successfully');
      return { success: true, callbackData };

    } catch (error) {
      console.error('Callback execution error:', error);
      return { success: false, error: error.message };
    }
  }

  async onSuccessCallback(callbackData) {
    try {
      console.log(`✅ Success callback for notice ${callbackData.noticeId}`);
      await this.updateNoticeStatus(callbackData.noticeId, 'SENT');
      await this.sendNotification('success', callbackData);
    } catch (error) {
      console.error('Success callback error:', error);
    }
  }

  async onFailureCallback(callbackData) {
    try {
      console.log(`❌ Failure callback for notice ${callbackData.noticeId}`);
      await this.updateNoticeStatus(callbackData.noticeId, 'FAILED');
      await this.sendNotification('failure', callbackData);
    } catch (error) {
      console.error('Failure callback error:', error);
    }
  }

  async updateNoticeStatus(noticeId, status) {
    try {
      const statusFile = path.join(config.files.pdfStorageDir, 'notice_status.json');
      
      let statusData = {};
      try {
        const existing = await fs.readFile(statusFile, 'utf8');
        statusData = JSON.parse(existing);
      } catch {
        // File doesn't exist or is invalid, start fresh
      }

      statusData[noticeId] = {
        status: status,
        updatedAt: new Date().toISOString(),
        noticeId: noticeId
      };

      await fs.writeFile(statusFile, JSON.stringify(statusData, null, 2));
      console.log(`Notice ${noticeId} status updated to ${status}`);

    } catch (error) {
      console.error('Update notice status error:', error);
    }
  }

  async sendNotification(type, callbackData) {
    try {
      console.log(`📧 Sending ${type} notification for notice ${callbackData.noticeId}`);

      const notification = {
        type: type,
        timestamp: new Date().toISOString(),
        noticeId: callbackData.noticeId,
        referenceId: callbackData.referenceId,
        templateId: callbackData.templateId,
        message: type === 'success' 
          ? 'Notice sent successfully to NBFC' 
          : `Notice sending failed: ${callbackData.nbfcResponse.message}`
      };

      const notificationFile = path.join(config.files.pdfStorageDir, 'notifications.json');
      let notifications = [];
      
      try {
        const existing = await fs.readFile(notificationFile, 'utf8');
        notifications = JSON.parse(existing);
      } catch {
        // File doesn't exist, start fresh
      }

      notifications.push(notification);
      
      if (notifications.length > 100) {
        notifications = notifications.slice(-100);
      }

      await fs.writeFile(notificationFile, JSON.stringify(notifications, null, 2));
      console.log(`${type} notification logged`);

    } catch (error) {
      console.error('Send notification error:', error);
    }
  }

  async logCallback(callbackData) {
    try {
      const logFile = path.join(config.files.pdfStorageDir, 'callback_log.json');
      let logs = [];
      
      try {
        const existing = await fs.readFile(logFile, 'utf8');
        logs = JSON.parse(existing);
      } catch {
        // File doesn't exist, start fresh
      }

      logs.push(callbackData);
      
      if (logs.length > 500) {
        logs = logs.slice(-500);
      }

      await fs.writeFile(logFile, JSON.stringify(logs, null, 2));

    } catch (error) {
      console.error('Log callback error:', error);
    }
  }

  addToHistory(callbackData) {
    this.callbackHistory.push(callbackData);
    
    if (this.callbackHistory.length > this.maxHistorySize) {
      this.callbackHistory.shift();
    }
  }

  getCallbackHistory() {
    return this.callbackHistory;
  }

  async getNoticeStatus(noticeId) {
    try {
      const statusFile = path.join(config.files.pdfStorageDir, 'notice_status.json');
      const data = await fs.readFile(statusFile, 'utf8');
      const statusData = JSON.parse(data);
      return statusData[noticeId] || { status: 'UNKNOWN', noticeId };
    } catch (error) {
      return { status: 'UNKNOWN', noticeId };
    }
  }
}

module.exports = new CallbackService();

