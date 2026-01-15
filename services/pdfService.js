const fs = require('fs').promises;
const path = require('path');
const { PDFDocument } = require('pdf-lib');
const pdfParse = require('pdf-parse');
const { v4: uuidv4 } = require('uuid');
const config = require('../src/config');

class PDFService {
  constructor() {
    this.refNumberPattern = config.pdf.refNumberPattern;
    this.outputDir = config.pdf.splitOutputDir;
  }

  async splitPdfByReference(pdfPath) {
    try {
      console.log('Starting PDF split process for:', pdfPath);

      // Read the PDF file
      const pdfBuffer = await fs.readFile(pdfPath);
      const pdfDoc = await PDFDocument.load(pdfBuffer);
      
      // Extract text from all pages to find reference numbers
      const textContent = await this.extractTextFromPdf(pdfPath);
      const referenceNumbers = this.findReferenceNumbers(textContent);

      if (referenceNumbers.length === 0) {
        return {
          success: false,
          error: 'No reference numbers found in PDF'
        };
      }

      console.log('Found reference numbers:', referenceNumbers);

      // Split PDF based on reference numbers
      const splitDocuments = await this.createSplitDocuments(pdfDoc, referenceNumbers);
      
      // Save split documents and create document objects
      const documents = await this.saveSplitDocuments(splitDocuments);

      return {
        success: true,
        documents: documents,
        referenceNumbers: referenceNumbers.map(ref => ref.number)
      };

    } catch (error) {
      console.error('PDF split error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  async splitPdfByRefIdPattern(pdfPath, splitPattern = 'Ref. ID: ') {
    try {
      console.log('Starting PDF split process for:', pdfPath, 'with pattern:', splitPattern);

      // Read the PDF file
      const pdfBuffer = await fs.readFile(pdfPath);
      const pdfDoc = await PDFDocument.load(pdfBuffer);
      
      // Extract text from all pages to find "Ref. ID: " patterns
      const textContent = await this.extractTextFromPdf(pdfPath);
      const refIds = this.findRefIdsByPattern(textContent, splitPattern);

      if (refIds.length === 0) {
        return {
          success: false,
          error: `No "${splitPattern}" patterns found in PDF`
        };
      }

      console.log('Found Ref IDs:', refIds);

      // Split PDF based on Ref IDs
      const splitDocuments = await this.createSplitDocumentsByRefId(pdfDoc, refIds);
      
      // Save split documents and create document objects
      const splitFiles = await this.saveSplitDocumentsByRefId(splitDocuments);

      return {
        success: true,
        splitFiles: splitFiles,
        refIds: refIds.map(ref => ref.id)
      };

    } catch (error) {
      console.error('PDF split by Ref ID pattern error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  async extractTextFromPdf(pdfPath) {
    try {
      console.log('Extracting text from PDF:', pdfPath);
      const pdfBuffer = await fs.readFile(pdfPath);
      const pages = [];
      let pageNum = 1;
      const options = {
        pagerender: (pageData) => {
          let render_options = {
            normalizeWhitespace: false,
            disableCombineTextItems: false
          };
          return pageData.getTextContent(render_options).then(function(textContent) {
            let lastY, text = '';
            for (let item of textContent.items) {
              if (lastY == item.transform[5] || !lastY) {
                text += item.str;
              } else {
                text += '\n' + item.str;
              }
              lastY = item.transform[5];
            }
            pages.push({
              pageNumber: pageNum++,
              text: text
            });
            return text;
          });
        }
      };
      await pdfParse(pdfBuffer, options);
      console.log('PDF text extraction completed. Pages:', pages.length);
      return { pages };
    } catch (error) {
      console.error('Text extraction error:', error);
      throw new Error('Failed to extract text from PDF: ' + error.message);
    }
  }

  findReferenceNumbers(textContent) {
    const referenceNumbers = [];
    
    textContent.pages.forEach((page, index) => {
      const matches = [...page.text.matchAll(this.refNumberPattern)];
      
      matches.forEach(match => {
        const refNumber = match[1];
        if (refNumber && !referenceNumbers.find(ref => ref.number === refNumber)) {
          referenceNumbers.push({
            number: refNumber,
            pageNumber: page.pageNumber,
            startPage: index + 1
          });
        }
      });
    });

    // Sort by page number
    referenceNumbers.sort((a, b) => a.startPage - b.startPage);

    // Calculate end pages for each reference
    for (let i = 0; i < referenceNumbers.length; i++) {
      if (i < referenceNumbers.length - 1) {
        referenceNumbers[i].endPage = referenceNumbers[i + 1].startPage - 1;
      } else {
        referenceNumbers[i].endPage = textContent.pages.length;
      }
    }

    return referenceNumbers;
  }

  findRefIdsByPattern(textContent, pattern) {
    const refIds = [];
    
    textContent.pages.forEach((page, index) => {
      const patternIndexes = [];
      let startIndex = 0;
      
      while (true) {
        const index = page.text.indexOf(pattern, startIndex);
        if (index === -1) break;
        patternIndexes.push(index);
        startIndex = index + 1;
      }
      
      // Extract Ref IDs that follow the pattern
      patternIndexes.forEach(patternIndex => {
        const afterPattern = page.text.substring(patternIndex + pattern.length);
        const idMatch = afterPattern.match(/^([A-Za-z0-9\/\-_]+)/);
        if (idMatch) {
          const refId = idMatch[1];
          if (!refIds.find(ref => ref.id === refId)) {
            refIds.push({
              id: refId,
              pageNumber: page.pageNumber,
              startPage: index + 1
            });
          }
        }
      });
    });

    // Sort by page number
    refIds.sort((a, b) => a.startPage - b.startPage);

    // Calculate end pages for each Ref ID
    for (let i = 0; i < refIds.length; i++) {
      if (i < refIds.length - 1) {
        refIds[i].endPage = refIds[i + 1].startPage - 1;
      } else {
        refIds[i].endPage = textContent.pages.length;
      }
    }

    return refIds;
  }

  async createSplitDocuments(originalPdf, referenceNumbers) {
    const splitDocuments = [];

    for (const ref of referenceNumbers) {
      try {
        const newPdf = await PDFDocument.create();
        
        const pageIndices = [];
        for (let i = ref.startPage - 1; i < ref.endPage; i++) {
          pageIndices.push(i);
        }

        const copiedPages = await newPdf.copyPages(originalPdf, pageIndices);
        copiedPages.forEach(page => newPdf.addPage(page));

        const pdfBytes = await newPdf.save();

        splitDocuments.push({
          referenceNumber: ref.number,
          pdfBytes: pdfBytes,
          pageCount: copiedPages.length,
          startPage: ref.startPage,
          endPage: ref.endPage
        });

      } catch (error) {
        console.error(`Error creating split document for ${ref.number}:`, error);
      }
    }

    return splitDocuments;
  }

  async createSplitDocumentsByRefId(originalPdf, refIds) {
    const splitDocuments = [];

    for (const ref of refIds) {
      try {
        const newPdf = await PDFDocument.create();
        
        const pageIndices = [];
        for (let i = ref.startPage - 1; i < ref.endPage; i++) {
          pageIndices.push(i);
        }

        const copiedPages = await newPdf.copyPages(originalPdf, pageIndices);
        copiedPages.forEach(page => newPdf.addPage(page));

        const pdfBytes = await newPdf.save();

        splitDocuments.push({
          referenceId: ref.id,
          pdfBytes: pdfBytes,
          pageCount: copiedPages.length,
          startPage: ref.startPage,
          endPage: ref.endPage
        });

      } catch (error) {
        console.error(`Error creating split document for ${ref.id}:`, error);
      }
    }

    return splitDocuments;
  }

  async saveSplitDocuments(splitDocuments) {
    const documents = [];

    for (const doc of splitDocuments) {
      try {
        const safeRefNumber = doc.referenceNumber.replace(/[^a-zA-Z0-9\-_]/g, '_');
        const documentId = uuidv4().substring(0, 8);
        const filename = `${safeRefNumber}_${documentId}.pdf`;
        const filepath = path.join(this.outputDir, filename);

        await fs.writeFile(filepath, doc.pdfBytes);

        const documentObj = {
          documentId: documentId,
          documentUrl: `${this.getBaseUrl()}/documents/${filename}`,
          documentType: "notice",
          referenceNumber: doc.referenceNumber,
          filename: filename,
          filepath: filepath,
          pageCount: doc.pageCount,
          size: doc.pdfBytes.length,
          created: new Date().toISOString()
        };

        documents.push(documentObj);
        console.log(`Saved split document: ${filename}`);

      } catch (error) {
        console.error(`Error saving split document for ${doc.referenceNumber}:`, error);
      }
    }

    return documents;
  }

  async saveSplitDocumentsByRefId(splitDocuments) {
    const splitFiles = [];

    for (const doc of splitDocuments) {
      try {
        const safeRefId = doc.referenceId.replace(/[^a-zA-Z0-9\-_]/g, '_');
        const filename = `${safeRefId}.pdf`;
        const filepath = path.join(this.outputDir, filename);

        await fs.writeFile(filepath, doc.pdfBytes);

        const splitFile = {
          referenceId: doc.referenceId,
          name: filename,
          filepath: filepath,
          pageCount: doc.pageCount,
          size: doc.pdfBytes.length,
          created: new Date().toISOString()
        };

        splitFiles.push(splitFile);
        console.log(`Saved split file: ${filename}`);

      } catch (error) {
        console.error(`Error saving split file for ${doc.referenceId}:`, error);
      }
    }

    return splitFiles;
  }

  getBaseUrl() {
    return `http://localhost:${config.server.port}`;
  }

  async getDocumentContent(documentId) {
    try {
      const documents = await this.listDocuments();
      const document = documents.find(doc => doc.documentId === documentId);
      
      if (!document) {
        throw new Error('Document not found');
      }

      const fileContent = await fs.readFile(document.filepath);
      return {
        content: fileContent,
        contentType: 'application/pdf',
        filename: document.filename
      };

    } catch (error) {
      console.error('Get document content error:', error);
      throw error;
    }
  }

  async listDocuments() {
    try {
      const files = await fs.readdir(this.outputDir);
      const pdfFiles = files.filter(file => file.endsWith('.pdf'));
      
      const documents = await Promise.all(
        pdfFiles.map(async (filename) => {
          const filepath = path.join(this.outputDir, filename);
          const stats = await fs.stat(filepath);
          const documentId = filename.split('_').pop().replace('.pdf', '');
          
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

      return documents;

    } catch (error) {
      console.error('List documents error:', error);
      return [];
    }
  }

  async deleteDocument(documentId) {
    try {
      const documents = await this.listDocuments();
      const document = documents.find(doc => doc.documentId === documentId);
      
      if (!document) {
        return {
          success: false,
          message: 'Document not found'
        };
      }

      await fs.unlink(document.filepath);
      
      return {
        success: true,
        message: 'Document deleted successfully'
      };

    } catch (error) {
      console.error('Delete document error:', error);
      return {
        success: false,
        message: 'Failed to delete document'
      };
    }
  }

  async deleteSplitFile(referenceId) {
    try {
      const documents = await this.listDocuments();
      const document = documents.find(doc => {
        return doc.filename.includes(referenceId.replace(/[^a-zA-Z0-9\-_]/g, '_'));
      });
      
      if (!document) {
        return {
          success: false,
          message: 'Split file not found'
        };
      }

      await fs.unlink(document.filepath);
      
      return {
        success: true,
        message: 'Split file deleted successfully'
      };

    } catch (error) {
      console.error('Delete split file error:', error);
      return {
        success: false,
        message: 'Failed to delete split file'
      };
    }
  }
}

module.exports = new PDFService();

