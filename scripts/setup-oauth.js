const { google } = require('googleapis');
const fs = require('fs').promises;
const readline = require('readline');

const SCOPES = ['https://www.googleapis.com/auth/drive.file'];

async function setupOAuth() {
  try {
    console.log('🔧 Google Drive OAuth2 Setup');
    console.log('=============================\n');

    // Check if credentials file exists
    let credentials;
    try {
      const credentialsData = await fs.readFile('./oauth-credentials.json', 'utf8');
      credentials = JSON.parse(credentialsData);
      console.log('✅ Found oauth-credentials.json');
    } catch (error) {
      console.error('❌ oauth-credentials.json not found!');
      console.log('\n📋 To get OAuth2 credentials:');
      console.log('1. Go to https://console.cloud.google.com/');
      console.log('2. Create a new project or select existing one');
      console.log('3. Enable Google Drive API');
      console.log('4. Go to "Credentials" → "Create Credentials" → "OAuth 2.0 Client IDs"');
      console.log('5. Choose "Desktop application"');
      console.log('6. Download the JSON file and rename it to oauth-credentials.json');
      console.log('7. Place it in this directory');
      console.log('\nAfter downloading the credentials file, run this script again.');
      return;
    }

    // Create OAuth2 client
    const oauth2Client = new google.auth.OAuth2(
      credentials.installed.client_id,
      credentials.installed.client_secret,
      credentials.installed.redirect_uris[0]
    );

    // Generate auth URL
    const authUrl = oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: SCOPES,
    });

    console.log('🔗 Authorization URL:');
    console.log(authUrl);
    console.log('\n📝 Instructions:');
    console.log('1. Copy the URL above and open it in your browser');
    console.log('2. Sign in with your Google account');
    console.log('3. Grant the requested permissions');
    console.log('4. Copy the authorization code from the URL');

    // Get authorization code from user
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });

    const authCode = await new Promise((resolve) => {
      rl.question('\n🔑 Enter the authorization code: ', (code) => {
        resolve(code);
      });
    });

    rl.close();

    // Exchange code for tokens
    console.log('\n🔄 Exchanging authorization code for tokens...');
    const { tokens } = await oauth2Client.getToken(authCode);
    
    // Save tokens
    await fs.writeFile('./oauth-token.json', JSON.stringify(tokens, null, 2));
    
    console.log('✅ OAuth2 setup completed successfully!');
    console.log('📁 Token saved to oauth-token.json');
    console.log('\n🚀 You can now restart the server and try uploading files.');

  } catch (error) {
    console.error('❌ OAuth2 setup failed:', error.message);
  }
}

setupOAuth();

