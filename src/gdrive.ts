// Google Drive API integration helper using Web Crypto API for browser-based Service Account OAuth

// Helper to encode string to Base64URL
function base64url(source: ArrayBuffer | string): string {
  let binaryString = "";
  if (source instanceof ArrayBuffer) {
    const bytes = new Uint8Array(source);
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
      binaryString += String.fromCharCode(bytes[i]);
    }
  } else {
    binaryString = source;
  }
  
  let base64 = window.btoa(binaryString);
  return base64.replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function str2ab(str: string): ArrayBuffer {
  const buf = new ArrayBuffer(str.length);
  const bufView = new Uint8Array(buf);
  for (let i = 0, strLen = str.length; i < strLen; i++) {
    bufView[i] = str.charCodeAt(i);
  }
  return buf;
}

// Get Access Token from Google OAuth2 using JWT
export async function getAccessToken(serviceEmail: string, privateKeyPem: string): Promise<string> {
  try {
    // Clean PEM key format robustly, removing headers, footers, escaped newlines, and non-base64 chars
    let pemContents = privateKeyPem
      .replace(/-----BEGIN[\s\w]+PRIVATE KEY-----/g, "")
      .replace(/-----END[\s\w]+PRIVATE KEY-----/g, "")
      .replace(/\\n/g, "")
      .replace(/\\r/g, "")
      .replace(/[^A-Za-z0-9+/=]/g, "");

    const binaryDerString = window.atob(pemContents);
    const binaryDer = str2ab(binaryDerString);

    // Import the private key to Web Crypto
    const privateKey = await window.crypto.subtle.importKey(
      "pkcs8",
      binaryDer,
      {
        name: "RSASSA-PKCS1-v1_5",
        hash: { name: "SHA-256" },
      },
      false,
      ["sign"]
    );

    // Build JWT Header & Payload
    const header = {
      alg: "RS256",
      typ: "JWT"
    };

    const now = Math.floor(Date.now() / 1000);
    const payload = {
      iss: serviceEmail,
      scope: "https://www.googleapis.com/auth/drive",
      aud: "https://oauth2.googleapis.com/token",
      exp: now + 3600,
      iat: now
    };

    const encoder = new TextEncoder();
    const stringifiedHeader = JSON.stringify(header);
    const stringifiedPayload = JSON.stringify(payload);

    const unsignedToken = base64url(stringifiedHeader) + "." + base64url(stringifiedPayload);
    const unsignedTokenData = encoder.encode(unsignedToken);

    // Sign the JWT
    const signature = await window.crypto.subtle.sign(
      "RSASSA-PKCS1-v1_5",
      privateKey,
      unsignedTokenData
    );

    const jwt = unsignedToken + "." + base64url(signature);

    // Fetch Access Token from Google via local proxy to bypass CORS
    const response = await fetch("/api/get-gdrive-token", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        assertion: jwt
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Google Auth via proxy failed: ${errText}`);
    }

    const data = await response.json();
    if (data.error) {
      throw new Error(data.error_description || data.error || "OAuth failed");
    }
    return data.access_token;
  } catch (error: any) {
    console.error("Error generating Google Access Token:", error);
    throw error;
  }
}

// Create a folder in Google Drive
export async function createDriveFolder(
  folderName: string, 
  parentFolderId: string | undefined, 
  accessToken: string
): Promise<string> {
  const metadata: any = {
    name: folderName,
    mimeType: "application/vnd.google-apps.folder"
  };

  if (parentFolderId) {
    metadata.parents = [parentFolderId];
  }

  const response = await fetch("https://www.googleapis.com/drive/v3/files?supportsAllDrives=true", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(metadata)
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Create folder failed: ${errText}`);
  }

  const data = await response.json();
  return data.id;
}

// Rename a file or folder
export async function renameDriveFile(
  fileId: string,
  newName: string,
  accessToken: string
): Promise<void> {
  const response = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?supportsAllDrives=true`, {
    method: "PATCH",
    headers: {
      "Authorization": `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      name: newName
    })
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Rename failed: ${errText}`);
  }
}

// Upload a file to Google Drive (Simple Upload or Multipart)
export async function uploadDriveFile(
  fileName: string,
  fileContent: Blob,
  parentFolderId: string,
  accessToken: string,
  mimeType: string = "application/pdf"
): Promise<{ id: string; webViewLink: string }> {
  // We use Multipart upload to send metadata (parents, name) along with file content
  const metadata = {
    name: fileName,
    parents: [parentFolderId]
  };

  const boundary = "-------314159265358979323846";
  const firstDelimiter = `--${boundary}\r\n`;
  const delimiter = `\r\n--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;

  const reader = new FileReader();
  const fileDataPromise = new Promise<ArrayBuffer>((resolve) => {
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.readAsArrayBuffer(fileContent);
  });

  const fileBytes = await fileDataPromise;

  // Build multipart payload
  const metadataPart = firstDelimiter +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify(metadata);

  const mediaPartHeader = delimiter +
    `Content-Type: ${mimeType}\r\n\r\n`;

  // Combine headers and media bytes
  const textEncoder = new TextEncoder();
  const part1 = textEncoder.encode(metadataPart + mediaPartHeader);
  const part2 = new Uint8Array(fileBytes);
  const part3 = textEncoder.encode(closeDelimiter);

  const bodyBuffer = new Uint8Array(part1.byteLength + part2.byteLength + part3.byteLength);
  bodyBuffer.set(part1, 0);
  bodyBuffer.set(part2, part1.byteLength);
  bodyBuffer.set(part3, part1.byteLength + part2.byteLength);

  const response = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink,name&supportsAllDrives=true", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${accessToken}`,
      "Content-Type": `multipart/related; boundary=${boundary}`
    },
    body: bodyBuffer
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Upload file failed: ${errText}`);
  }

  return await response.json();
}

// Download a file's content as text/string from Google Drive
export async function downloadDriveFile(fileId: string, accessToken: string): Promise<string> {
  const response = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&supportsAllDrives=true`, {
    headers: {
      "Authorization": `Bearer ${accessToken}`
    }
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Download file failed: ${errText}`);
  }

  return await response.text();
}

// Delete a file in Google Drive
export async function deleteDriveFile(fileId: string, accessToken: string): Promise<void> {
  const response = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?supportsAllDrives=true`, {
    method: "DELETE",
    headers: {
      "Authorization": `Bearer ${accessToken}`
    }
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Delete file failed: ${errText}`);
  }
}

// Find a folder by name inside a parent folder
export async function findFolderByName(
  parentFolderId: string,
  name: string,
  accessToken: string
): Promise<string | null> {
  const query = `'${parentFolderId}' in parents and name = '${name}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id)&supportsAllDrives=true&includeItemsFromAllDrives=true`;

  const response = await fetch(url, {
    method: "GET",
    headers: {
      "Authorization": `Bearer ${accessToken}`
    }
  });

  if (!response.ok) {
    return null;
  }

  const data = await response.json();
  if (data.files && data.files.length > 0) {
    return data.files[0].id;
  }
  return null;
}

// Find any file (non-folder) by name inside a parent folder
export async function findFileByName(
  parentFolderId: string,
  name: string,
  accessToken: string
): Promise<string | null> {
  const query = `'${parentFolderId}' in parents and name = '${name}' and mimeType != 'application/vnd.google-apps.folder' and trashed = false`;
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id)&supportsAllDrives=true&includeItemsFromAllDrives=true`;

  const response = await fetch(url, {
    method: "GET",
    headers: {
      "Authorization": `Bearer ${accessToken}`
    }
  });

  if (!response.ok) {
    return null;
  }

  const data = await response.json();
  if (data.files && data.files.length > 0) {
    return data.files[0].id;
  }
  return null;
}

// List files inside a specific folder
export async function listDriveFiles(
  folderId: string, 
  accessToken: string
): Promise<Array<{ id: string; name: string; webViewLink: string }>> {
  const query = `'${folderId}' in parents and trashed = false`;
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id,name,webViewLink)&pageSize=100&supportsAllDrives=true&includeItemsFromAllDrives=true`;

  const response = await fetch(url, {
    method: "GET",
    headers: {
      "Authorization": `Bearer ${accessToken}`
    }
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`List files failed: ${errText}`);
  }

  const data = await response.json();
  return data.files || [];
}

// List all subfolders inside a parent folder
export async function listSubfolders(
  parentFolderId: string,
  accessToken: string
): Promise<Array<{ id: string; name: string }>> {
  const query = `'${parentFolderId}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id,name)&pageSize=100&supportsAllDrives=true&includeItemsFromAllDrives=true`;

  const response = await fetch(url, {
    method: "GET",
    headers: {
      "Authorization": `Bearer ${accessToken}`
    }
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`List subfolders failed: ${errText}`);
  }

  const data = await response.json();
  return data.files || [];
}

// Upload or update metadata JSON file inside a parent folder
export async function uploadOrUpdateMetadata(
  parentFolderId: string,
  metadataObj: any,
  accessToken: string
): Promise<string> {
  const fileName = "contract_metadata.json";
  const fileId = await findFileByName(parentFolderId, fileName, accessToken);
  const contentStr = JSON.stringify(metadataObj, null, 2);
  const contentBlob = new Blob([contentStr], { type: "application/json" });

  if (fileId) {
    // Update existing file content
    const response = await fetch(`https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media&supportsAllDrives=true`, {
      method: "PATCH",
      headers: {
        "Authorization": `Bearer ${accessToken}`,
        "Content-Type": "application/json"
      },
      body: contentStr
    });
    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Update metadata failed: ${errText}`);
    }
    return fileId;
  } else {
    // Create new file
    const result = await uploadDriveFile(fileName, contentBlob, parentFolderId, accessToken, "application/json");
    return result.id;
  }
}

// Exchange OAuth Auth Code for Tokens (Access Token and Refresh Token)
export async function exchangeOauthCode(
  code: string,
  clientId: string,
  clientSecret: string,
  redirectUri: string
): Promise<{ access_token: string; refresh_token?: string }> {
  const response = await fetch("/api/exchange-oauth-code", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      code,
      clientId,
      clientSecret,
      redirectUri
    })
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Exchange code failed: ${errText}`);
  }

  return await response.json();
}

// Refresh Google Drive Access Token using a Refresh Token
export async function refreshAccessToken(
  refreshToken: string,
  clientId: string,
  clientSecret: string
): Promise<string> {
  const response = await fetch("/api/refresh-gdrive-token", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      refreshToken,
      clientId,
      clientSecret
    })
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Refresh token failed: ${errText}`);
  }

  const data = await response.json();
  if (data.error) {
    throw new Error(data.error_description || data.error);
  }
  return data.access_token;
}
